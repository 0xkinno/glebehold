//! A second contract that relies on Glebehold: a donor sets money aside for a
//! body, and only whoever is that body's treasurer today can draw it. The money
//! goes to the body's account, never to the person.
#![no_std]
use soroban_sdk::{contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env, Symbol};

mod test;

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Error {
    NoSuchGrant = 1,
    BadAmount = 2,
    TooSoon = 3,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Grant {
    pub donor: Address,
    pub coin: Address,
    pub body: Address,
    pub office: Symbol,
    pub left: i128,
    /// After this time the donor may take back what was never drawn.
    pub until: u64,
}

#[contracttype]
pub enum Key {
    Count,
    Grant(u32),
}

#[contractevent(topics = ["given"])]
pub struct Given {
    #[topic]
    pub grant: u32,
    pub body: Address,
    pub office: Symbol,
    pub amount: i128,
}

#[contractevent(topics = ["returned"])]
pub struct Returned {
    #[topic]
    pub grant: u32,
    pub amount: i128,
}

#[contractevent(topics = ["drawn"])]
pub struct Drawn {
    #[topic]
    pub grant: u32,
    pub by: Address,
    pub amount: i128,
}

#[contract]
pub struct GrantDesk;

#[contractimpl]
impl GrantDesk {
    pub fn give(
        env: Env,
        donor: Address,
        coin: Address,
        body: Address,
        office: Symbol,
        amount: i128,
        until: u64,
    ) -> Result<u32, Error> {
        donor.require_auth();
        if amount <= 0 {
            return Err(Error::BadAmount);
        }
        let id: u32 = env.storage().instance().get(&Key::Count).unwrap_or(0) + 1;
        env.storage().instance().set(&Key::Count, &id);
        put(
            &env,
            id,
            &Grant {
                donor: donor.clone(),
                coin: coin.clone(),
                body: body.clone(),
                office: office.clone(),
                left: amount,
                until,
            },
        );
        token::Client::new(&env, &coin).transfer(&donor, env.current_contract_address(), &amount);
        Given { grant: id, body, office, amount }.publish(&env);
        Ok(id)
    }

    /// Signed by whoever holds the office at this moment.
    pub fn draw(env: Env, id: u32, amount: i128) -> Result<(), Error> {
        let mut g = get(&env, id)?;
        let by = office_gate::require_office(&env, &g.body, &g.office);
        if amount <= 0 || amount > g.left {
            return Err(Error::BadAmount);
        }
        g.left -= amount;
        put(&env, id, &g);
        token::Client::new(&env, &g.coin).transfer(&env.current_contract_address(), &g.body, &amount);
        Drawn { grant: id, by, amount }.publish(&env);
        Ok(())
    }

    pub fn take_back(env: Env, id: u32) -> Result<i128, Error> {
        let mut g = get(&env, id)?;
        g.donor.require_auth();
        if env.ledger().timestamp() < g.until {
            return Err(Error::TooSoon);
        }
        let left = g.left;
        g.left = 0;
        put(&env, id, &g);
        if left > 0 {
            token::Client::new(&env, &g.coin).transfer(&env.current_contract_address(), &g.donor, &left);
        }
        Returned { grant: id, amount: left }.publish(&env);
        Ok(left)
    }

    pub fn grant(env: Env, id: u32) -> Result<Grant, Error> {
        get(&env, id)
    }
}

fn get(env: &Env, id: u32) -> Result<Grant, Error> {
    env.storage().persistent().get(&Key::Grant(id)).ok_or(Error::NoSuchGrant)
}
fn put(env: &Env, id: u32, g: &Grant) {
    let k = Key::Grant(id);
    env.storage().persistent().set(&k, g);
    env.storage().persistent().extend_ttl(&k, 30 * 17_280, 120 * 17_280);
    // Its own record only, never the shared code.
    let me = env.current_contract_address();
    env.deployer().extend_ttl_for_contract_instance(me, 30 * 17_280, 120 * 17_280);
}
