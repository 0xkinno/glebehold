//! Founds Glebehold bodies from one fixed wasm hash and remembers which are real.
//!
//! It has no admin. The hash is set when this contract is deployed and nothing
//! can change it, so every body it lists runs the same code.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, xdr::ToXdr, Address, Bytes, BytesN,
    ContractExecutable, Env, Val, Vec,
};

mod test;

const DAY: u32 = 17_280;

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    TooMany = 1,
}

#[contracttype]
pub enum Key {
    Wasm,
    Count,
    Body(u32),
    Known(Address),
}

#[contractevent(topics = ["founded"])]
pub struct Founded {
    #[topic]
    pub body: Address,
    pub founder: Address,
    pub number: u32,
}

#[contract]
pub struct Registry;

#[contractimpl]
impl Registry {
    pub fn __constructor(env: Env, wasm: BytesN<32>) {
        env.storage().instance().set(&Key::Wasm, &wasm);
    }

    /// Deploy a body. `args` are the body's own constructor arguments: name,
    /// rules, offices, members and who sits first. It checks them itself.
    pub fn found(env: Env, founder: Address, args: Vec<Val>, salt: BytesN<32>) -> Address {
        founder.require_auth();
        let store = env.storage().instance();
        let wasm: BytesN<32> = store.get(&Key::Wasm).unwrap();
        // A plain wasm hash, never a shared executable (CAP-85): whoever owns a
        // shared executable can change the code of every contract that uses it.
        let body = env
            .deployer()
            .with_current_contract(own(&env, &founder, &salt))
            .deploy_contract(ContractExecutable::Wasm(wasm), args);
        let number: u32 = store.get(&Key::Count).unwrap_or(0) + 1;
        store.set(&Key::Count, &number);
        // Its own record only. The code is shared, so it is renewed apart from any payment.
        let me = env.current_contract_address();
        env.deployer().extend_ttl_for_contract_instance(me, 30 * DAY, 120 * DAY);
        let pers = env.storage().persistent();
        for key in [Key::Body(number), Key::Known(body.clone())] {
            match key {
                Key::Body(_) => pers.set(&key, &body),
                _ => pers.set(&key, &number),
            }
            pers.extend_ttl(&key, 30 * DAY, 120 * DAY);
        }
        Founded { body: body.clone(), founder, number }.publish(&env);
        body
    }

    /// Where `found` will put a body, so it can be paid before it exists.
    pub fn address_of(env: Env, founder: Address, salt: BytesN<32>) -> Address {
        env.deployer().with_current_contract(own(&env, &founder, &salt)).deployed_address()
    }

    pub fn is_glebehold(env: Env, address: Address) -> bool {
        env.storage().persistent().has(&Key::Known(address))
    }
    pub fn wasm(env: Env) -> BytesN<32> {
        env.storage().instance().get(&Key::Wasm).unwrap()
    }
    pub fn count(env: Env) -> u32 {
        env.storage().instance().get(&Key::Count).unwrap_or(0)
    }

    /// Bodies numbered `start` or later, oldest first, at most 100.
    pub fn list(env: Env, start: u32, limit: u32) -> Result<Vec<Address>, Error> {
        if limit > 100 {
            return Err(Error::TooMany);
        }
        let mut out = Vec::new(&env);
        let first = start.max(1);
        let last = Self::count(env.clone()).min(first.saturating_add(limit).saturating_sub(1));
        for n in first..=last {
            if let Some(a) = env.storage().persistent().get(&Key::Body(n)) {
                out.push_back(a);
            }
        }
        Ok(out)
    }
}

/// The founder is part of the salt, so nobody can take an address someone else
/// has announced and found a different body there.
fn own(env: &Env, founder: &Address, salt: &BytesN<32>) -> BytesN<32> {
    let mut b: Bytes = founder.to_xdr(env);
    b.append(&salt.clone().into());
    env.crypto().sha256(&b).into()
}
