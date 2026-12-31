//! An address that is an office.
//!
//! Give this address to any Stellar contract as its admin, its owner or its
//! minter. That contract needs no change and no knowledge of Glebehold. Whoever
//! holds the office today can use the power, and nobody else can.
//!
//! The holder can make only the calls listed when the address was made. Any
//! other call, such as handing the power to somebody else, needs a vote of the
//! members on that exact call, and one vote is good for one use.
#![no_std]

use soroban_sdk::{
    auth::{Context, ContractContext, CustomAccountInterface},
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    crypto::Hash,
    symbol_short,
    xdr::ToXdr,
    Address, Bytes, BytesN, Env, Symbol, Val, Vec,
};

mod test;

const DAY: u32 = 17_280;
const MAX_LOCKS: u32 = 20;
const BODY: Symbol = symbol_short!("body");
const OFFICE: Symbol = symbol_short!("office");
const LOCKS: Symbol = symbol_short!("locks");

#[contractclient(name = "BodyClient")]
pub trait Body {
    fn acting(env: Env, office: Symbol) -> Option<Address>;
    fn is_permitted(env: Env, contract: Address) -> bool;
}

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Error {
    BadLocks = 7_201,
    /// Exactly one person signs for an office.
    OneSigner = 7_202,
    NotInOffice = 7_203,
    /// Not on the list, and the members have not voted for this exact call.
    NeedsAVote = 7_204,
}

/// One call the holder may make alone: this function on this contract.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Lock {
    pub contract: Address,
    pub call: Symbol,
}

/// A call somebody wants the members to vote on.
#[contracttype]
#[derive(Clone, Debug)]
pub struct Asked {
    pub contract: Address,
    pub call: Symbol,
    pub args: Vec<Val>,
}

/// The office used its power, and who signed for it that day.
#[contractevent(topics = ["used"])]
pub struct Used {
    #[topic]
    pub office: Symbol,
    pub by: Address,
}

#[contract]
pub struct OfficeAddress;

#[contractimpl]
impl OfficeAddress {
    /// Nothing here can be changed afterwards, by anyone.
    pub fn __constructor(env: Env, body: Address, office: Symbol, locks: Vec<Lock>) -> Result<(), Error> {
        if locks.len() > MAX_LOCKS {
            return Err(Error::BadLocks);
        }
        let store = env.storage().instance();
        store.set(&BODY, &body);
        store.set(&OFFICE, &office);
        store.set(&LOCKS, &locks);
        Ok(())
    }
    pub fn body(env: Env) -> Address {
        env.storage().instance().get(&BODY).unwrap()
    }
    pub fn office(env: Env) -> Symbol {
        env.storage().instance().get(&OFFICE).unwrap()
    }
    pub fn locks(env: Env) -> Vec<Lock> {
        env.storage().instance().get(&LOCKS).unwrap()
    }
    /// Write down a call, so that members can read what they are voting on, and
    /// get the address that stands for it. Anyone may ask; asking allows nothing.
    pub fn ask(env: Env, contract: Address, call: Symbol, args: Vec<Val>) -> Address {
        let ballot = Self::ballot(env.clone(), contract.clone(), call.clone(), args.clone());
        let store = env.storage().persistent();
        store.set(&ballot, &Asked { contract, call, args });
        store.extend_ttl(&ballot, 30 * DAY, 120 * DAY);
        ballot
    }
    /// The call behind a ballot. None means nobody wrote it down: vote no.
    pub fn asked(env: Env, ballot: Address) -> Option<Asked> {
        env.storage().persistent().get(&ballot)
    }
    /// What the members vote for, with `Permit`, to allow this exact call once.
    /// It is an address that only this contract could deploy to, and it never
    /// does, so it can stand for the call and for nothing else.
    pub fn ballot(env: Env, contract: Address, call: Symbol, args: Vec<Val>) -> Address {
        let print = fingerprint(&env, &contract, &call, &args);
        let used: u32 = env.storage().persistent().get(&print).unwrap_or(0);
        ballot(&env, &print, used)
    }
}

#[contractimpl]
impl CustomAccountInterface for OfficeAddress {
    /// It has no key.
    type Signature = ();
    type Error = Error;

    fn __check_auth(env: Env, _payload: Hash<32>, _signature: (), calls: Vec<Context>) -> Result<(), Error> {
        let people = env.custom_account().get_delegated_signers();
        if people.len() != 1 {
            return Err(Error::OneSigner);
        }
        let who = people.get_unchecked(0);
        let store = env.storage().instance();
        let body = BodyClient::new(&env, &store.get(&BODY).unwrap());
        let office: Symbol = store.get(&OFFICE).unwrap();
        // Asked at the moment of use, so a signature made in office is worth
        // nothing after it.
        if body.acting(&office) != Some(who.clone()) {
            return Err(Error::NotInOffice);
        }
        let locks: Vec<Lock> = store.get(&LOCKS).unwrap();
        for call in calls.iter() {
            let Context::Contract(c) = call else {
                return Err(Error::NeedsAVote);
            };
            if !locks.iter().any(|l| l.contract == c.contract && l.call == c.fn_name) {
                voted(&env, &body, &c)?;
            }
        }
        env.custom_account().delegate_auth(&who);
        // Its own record only, never the shared code.
        let me = env.current_contract_address();
        env.deployer().extend_ttl_for_contract_instance(me, 30 * DAY, 120 * DAY);
        Used { office, by: who }.publish(&env);
        Ok(())
    }
}

/// Did the members vote for this exact call? Then count it as used, so the next
/// time needs another vote.
fn voted(env: &Env, body: &BodyClient, c: &ContractContext) -> Result<(), Error> {
    let print = fingerprint(env, &c.contract, &c.fn_name, &c.args);
    let store = env.storage().persistent();
    let used: u32 = store.get(&print).unwrap_or(0);
    if !body.is_permitted(&ballot(env, &print, used)) {
        return Err(Error::NeedsAVote);
    }
    store.set(&print, &(used + 1));
    store.extend_ttl(&print, 30 * DAY, 120 * DAY);
    Ok(())
}

fn fingerprint(env: &Env, contract: &Address, call: &Symbol, args: &Vec<Val>) -> BytesN<32> {
    let mut b: Bytes = contract.to_xdr(env);
    b.append(&call.to_xdr(env));
    b.append(&args.to_xdr(env));
    env.crypto().sha256(&b).into()
}

fn ballot(env: &Env, print: &BytesN<32>, used: u32) -> Address {
    let mut b: Bytes = print.clone().into();
    b.extend_from_array(&used.to_be_bytes());
    env.deployer().with_current_contract(env.crypto().sha256(&b)).deployed_address()
}
