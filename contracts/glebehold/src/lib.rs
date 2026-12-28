//! Glebehold: an account that belongs to an office, not to a person.
//!
//! The account has no key. Its `__check_auth` asks one question: which offices
//! do the people signing hold right now? It then hands their signatures to the
//! network with Protocol 27's `delegate_auth`. Members elect who holds an
//! office. No officer can stop, sign for or outlast that vote.
#![no_std]

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractevent, contractimpl, contracttype,
    crypto::Hash,
    symbol_short, token, Address, Env, Symbol, TryFromVal, Val, Vec,
};

mod test;

const DAY: u32 = 17_280;
const MAX_OFFICES: u32 = 7;
const MAX_MEMBERS: u32 = 200;

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NobodySigned = 1,
    NotInOffice = 2,
    NotForOfficers = 3,
    NotPermitted = 4,
    OverMandate = 5,
    OverJointLimit = 6,
    StandingPower = 7,
    BadAmount = 8,
    NotAMember = 10,
    AlreadyMember = 11,
    NoSuchOffice = 12,
    NoSuchMotion = 13,
    AlreadyVoted = 14,
    JoinedTooLate = 15,
    NoticeRunning = 16,
    NotCarried = 17,
    Closed = 18,
    WrongMotion = 19,
    NeedsAcceptance = 20,
    BadRules = 21,
    LastMembers = 22,
    Superseded = 23,
    NeedsTwo = 24,
}

/// The rules agreed at founding. Only a carried motion can change a mandate.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Rules {
    /// The asset the mandates are written in (the USDC contract).
    pub coin: Address,
    /// Seconds between calling a motion and the earliest it can take effect.
    pub notice: u64,
    /// Seconds after the notice in which a carried motion must be used.
    pub window: u64,
    /// Share of the roll that must vote, in basis points.
    pub quorum_bps: u32,
    /// Length of a term of office, in seconds.
    pub term: u64,
    /// Length of a spending period, in seconds.
    pub period: u64,
    /// The most two officers together may move in one period.
    pub joint_limit: i128,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Office {
    pub name: Symbol,
    /// The most this office may send in one payment on one signature.
    pub per_payment: i128,
    /// The most this office may send in one period on one signature.
    pub per_period: i128,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Seat {
    pub holder: Address,
    pub since: u64,
    pub until: u64,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Business {
    /// Put this person in this office. They must accept it themselves.
    Elect(Symbol, Address),
    /// Empty an office at once.
    Vacate(Symbol),
    Admit(Address),
    Expel(Address),
    /// A payment above every mandate, made by the members.
    Spend(Address, i128),
    /// Let officers act on another contract (a lending pool, a sister body).
    Permit(Address),
    Forbid(Address),
    Mandate(Office),
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Motion {
    pub business: Business,
    pub opened: u64,
    pub roll: u32,
    pub yes: u32,
    pub no: u32,
    pub done: bool,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Spent {
    pub start: u64,
    pub total: i128,
}

#[contracttype]
pub enum Key {
    Rules,
    Offices,
    Roll,
    Motions,
    Joint,
    Seat(Symbol),
    Used(Symbol),
    /// The newest motion that settled this office.
    Settled(Symbol),
    Member(Address),
    Motion(u32),
    Vote(u32, Address),
    Permitted(Address),
}

#[contractevent(topics = ["called"])]
pub struct Called { #[topic] pub motion: u32, pub by: Address }
#[contractevent(topics = ["voted"])]
pub struct Voted { #[topic] pub motion: u32, pub member: Address, pub aye: bool }
#[contractevent(topics = ["carried"])]
pub struct Carried { #[topic] pub motion: u32 }
#[contractevent(topics = ["seated"])]
pub struct Seated { #[topic] pub office: Symbol, pub holder: Address, pub until: u64 }
#[contractevent(topics = ["vacated"])]
pub struct Vacated { #[topic] pub office: Symbol }
/// Written by `__check_auth`: which offices answered for this authorization.
#[contractevent(topics = ["acted"])]
pub struct Acted { pub offices: Vec<Symbol>, pub amount: i128 }

#[contract]
pub struct Glebehold;

#[contractimpl]
impl Glebehold {
    /// Founding: the rules, the offices, the first roll and who sits first.
    pub fn __constructor(
        env: Env,
        rules: Rules,
        offices: Vec<Office>,
        members: Vec<Address>,
        first: Vec<(Symbol, Address)>,
    ) -> Result<(), Error> {
        if rules.quorum_bps == 0
            || rules.quorum_bps > 10_000
            || rules.notice == 0
            || rules.window == 0
            || rules.term == 0
            || rules.period == 0
            || rules.joint_limit < 0
            || offices.is_empty()
            || offices.len() > MAX_OFFICES
            || members.len() < 3
            || members.len() > MAX_MEMBERS
        {
            return Err(Error::BadRules);
        }
        let now = env.ledger().timestamp();
        let store = env.storage().instance();
        store.set(&Key::Rules, &rules);
        store.set(&Key::Offices, &offices);
        store.set(&Key::Motions, &0u32);
        let mut roll = 0u32;
        for m in members.iter() {
            let key = Key::Member(m);
            if env.storage().persistent().has(&key) {
                return Err(Error::AlreadyMember);
            }
            // 0 so that founders may vote on a motion opened in this ledger.
            env.storage().persistent().set(&key, &0u64);
            roll += 1;
        }
        store.set(&Key::Roll, &roll);
        for (name, holder) in first.iter() {
            office(&env, &name)?;
            seat(&env, &name, &holder, now + rules.term);
        }
        Ok(())
    }

    // ---- the members ----

    /// Any one member may call a motion. No officer is needed.
    pub fn call(env: Env, member: Address, business: Business) -> Result<u32, Error> {
        member.require_auth();
        joined(&env, &member)?;
        match &business {
            Business::Elect(o, _) | Business::Vacate(o) => {
                office(&env, o)?;
            }
            Business::Admit(a) => {
                if env.storage().persistent().has(&Key::Member(a.clone())) {
                    return Err(Error::AlreadyMember);
                }
            }
            Business::Expel(a) => {
                joined(&env, a)?;
            }
            Business::Spend(_, amount) if *amount <= 0 => return Err(Error::BadAmount),
            _ => {}
        }
        let store = env.storage().instance();
        let id: u32 = store.get(&Key::Motions).unwrap_or(0) + 1;
        store.set(&Key::Motions, &id);
        let motion = Motion {
            business,
            opened: env.ledger().timestamp(),
            roll: store.get(&Key::Roll).unwrap_or(0),
            yes: 0,
            no: 0,
            done: false,
        };
        put_motion(&env, id, &motion);
        store.extend_ttl(30 * DAY, 120 * DAY);
        Called { motion: id, by: member }.publish(&env);
        Ok(id)
    }

    pub fn vote(env: Env, member: Address, id: u32, aye: bool) -> Result<(), Error> {
        member.require_auth();
        let since = joined(&env, &member)?;
        let mut m = motion(&env, id)?;
        // Someone admitted after the motion opened cannot swing it.
        if since != 0 && since >= m.opened {
            return Err(Error::JoinedTooLate);
        }
        if m.done || env.ledger().timestamp() >= m.opened + rules(&env).notice {
            return Err(Error::Closed);
        }
        let key = Key::Vote(id, member.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyVoted);
        }
        env.storage().persistent().set(&key, &aye);
        if aye { m.yes += 1 } else { m.no += 1 }
        put_motion(&env, id, &m);
        Voted { motion: id, member, aye }.publish(&env);
        Ok(())
    }

    /// The person elected takes the seat by signing for it. In this one
    /// transaction the last holder's signature stops working.
    pub fn take_office(env: Env, id: u32) -> Result<(), Error> {
        let mut m = carried(&env, id)?;
        let Business::Elect(name, who) = m.business.clone() else {
            return Err(Error::WrongMotion);
        };
        who.require_auth();
        settle(&env, &name, id)?;
        m.done = true;
        put_motion(&env, id, &m);
        seat(&env, &name, &who, env.ledger().timestamp() + rules(&env).term);
        Carried { motion: id }.publish(&env);
        Ok(())
    }

    /// Anyone may put a carried motion into effect. It needs no officer.
    pub fn enact(env: Env, id: u32) -> Result<(), Error> {
        let mut m = carried(&env, id)?;
        // Marked done before any outside call.
        m.done = true;
        put_motion(&env, id, &m);
        let inst = env.storage().instance();
        let pers = env.storage().persistent();
        match m.business {
            Business::Elect(..) => return Err(Error::NeedsAcceptance),
            Business::Vacate(name) => {
                settle(&env, &name, id)?;
                pers.remove(&Key::Seat(name.clone()));
                Vacated { office: name }.publish(&env);
            }
            Business::Admit(who) => {
                let roll: u32 = inst.get(&Key::Roll).unwrap_or(0);
                if pers.has(&Key::Member(who.clone())) {
                    return Err(Error::AlreadyMember);
                }
                if roll >= MAX_MEMBERS {
                    return Err(Error::BadRules);
                }
                pers.set(&Key::Member(who), &env.ledger().timestamp());
                inst.set(&Key::Roll, &(roll + 1));
            }
            Business::Expel(who) => {
                joined(&env, &who)?;
                let roll: u32 = inst.get(&Key::Roll).unwrap_or(0);
                if roll <= 3 {
                    return Err(Error::LastMembers);
                }
                pers.remove(&Key::Member(who));
                inst.set(&Key::Roll, &(roll - 1));
            }
            Business::Spend(to, amount) => {
                token::Client::new(&env, &rules(&env).coin).transfer(
                    &env.current_contract_address(),
                    &to,
                    &amount,
                );
            }
            Business::Permit(c) => {
                if c == env.current_contract_address() || c == rules(&env).coin {
                    return Err(Error::NotPermitted);
                }
                inst.set(&Key::Permitted(c), &true);
            }
            Business::Forbid(c) => inst.remove(&Key::Permitted(c)),
            Business::Mandate(new) => {
                if new.per_payment < 0 || new.per_period < 0 {
                    return Err(Error::BadAmount);
                }
                let mut list: Vec<Office> = inst.get(&Key::Offices).unwrap();
                match list.iter().position(|o| o.name == new.name) {
                    Some(i) => list.set(i as u32, new),
                    None if list.len() < MAX_OFFICES => list.push_back(new),
                    None => return Err(Error::BadRules),
                }
                inst.set(&Key::Offices, &list);
            }
        }
        Carried { motion: id }.publish(&env);
        Ok(())
    }

    // ---- views ----

    pub fn rules(env: Env) -> Rules { rules(&env) }
    pub fn offices(env: Env) -> Vec<Office> {
        env.storage().instance().get(&Key::Offices).unwrap()
    }
    pub fn seat(env: Env, office: Symbol) -> Option<Seat> { sitting(&env, &office) }
    pub fn roll(env: Env) -> u32 { env.storage().instance().get(&Key::Roll).unwrap_or(0) }
    pub fn is_member(env: Env, who: Address) -> bool {
        env.storage().persistent().has(&Key::Member(who))
    }
    pub fn motions(env: Env) -> u32 { env.storage().instance().get(&Key::Motions).unwrap_or(0) }
    pub fn motion(env: Env, id: u32) -> Result<Motion, Error> { motion(&env, id) }
    pub fn is_permitted(env: Env, contract: Address) -> bool { permitted(&env, &contract) }
}

#[contractimpl]
impl CustomAccountInterface for Glebehold {
    /// The account verifies no signature of its own. It has no key to lose.
    type Signature = ();
    type Error = Error;

    fn __check_auth(
        env: Env,
        _payload: Hash<32>,
        _signature: (),
        contexts: Vec<Context>,
    ) -> Result<(), Error> {
        let people = env.custom_account().get_delegated_signers();
        if people.is_empty() {
            return Err(Error::NobodySigned);
        }

        // Which offices are answering? Read at execution time, so a signature
        // given before a handover is worth nothing after it.
        let list: Vec<Office> = env.storage().instance().get(&Key::Offices).unwrap();
        let mut acting: Vec<Office> = Vec::new(&env);
        for p in people.iter() {
            let mut sits = false;
            for o in list.iter() {
                if sitting(&env, &o.name).map(|s| s.holder == p).unwrap_or(false) {
                    acting.push_back(o);
                    sits = true;
                }
            }
            if !sits {
                return Err(Error::NotInOffice);
            }
        }
        // Two offices held by one person are still one person.
        let joint = people.len() >= 2;

        let me = env.current_contract_address();
        let r = rules(&env);
        let mut total: i128 = 0;
        for ctx in contexts.iter() {
            let Context::Contract(c) = ctx else {
                return Err(Error::NotForOfficers);
            };
            // Officers can never act on the body's own rules, not even together.
            if c.contract == me {
                return Err(Error::NotForOfficers);
            }
            if c.contract == r.coin {
                // An allowance or a burn would outlive or escape the mandate.
                if c.fn_name != symbol_short!("transfer") {
                    return Err(Error::StandingPower);
                }
                let from: Address = arg(&env, &c.args, 0)?;
                let amount: i128 = arg(&env, &c.args, 2)?;
                if amount <= 0 {
                    return Err(Error::BadAmount);
                }
                if from == me {
                    total = total.checked_add(amount).ok_or(Error::BadAmount)?;
                    if !joint {
                        one_signature(&env, &r, &acting, amount)?;
                    }
                } else if !permitted(&env, &from) {
                    // This body is itself an officer of another body. The
                    // money is theirs, so it must not count against ours, and
                    // our members must have agreed to serve there.
                    return Err(Error::NotPermitted);
                }
            } else if !permitted(&env, &c.contract) {
                return Err(Error::NotPermitted);
            } else if !joint {
                // Outside the mandate's own asset, always two people.
                return Err(Error::NeedsTwo);
            }
        }
        if joint && total > 0 {
            spend(&env, &Key::Joint, r.period, r.joint_limit, total, Error::OverJointLimit)?;
        }

        // Every name on the entry must also carry a valid signature.
        for p in people.iter() {
            env.custom_account().delegate_auth(&p);
        }
        let mut names = Vec::new(&env);
        for o in acting.iter() {
            names.push_back(o.name);
        }
        Acted { offices: names, amount: total }.publish(&env);
        Ok(())
    }
}

/// One person signing: some office they hold must cover this payment alone.
fn one_signature(env: &Env, r: &Rules, acting: &Vec<Office>, amount: i128) -> Result<(), Error> {
    for o in acting.iter() {
        if amount <= o.per_payment
            && spend(env, &Key::Used(o.name), r.period, o.per_period, amount, Error::OverMandate).is_ok()
        {
            return Ok(());
        }
    }
    Err(Error::OverMandate)
}

fn spend(env: &Env, key: &Key, period: u64, limit: i128, amount: i128, e: Error) -> Result<(), Error> {
    let now = env.ledger().timestamp();
    let store = env.storage().persistent();
    let mut s: Spent = store.get(key).unwrap_or(Spent { start: now, total: 0 });
    if now >= s.start + period {
        s = Spent { start: now, total: 0 };
    }
    s.total = s.total.checked_add(amount).ok_or(Error::BadAmount)?;
    if s.total > limit {
        return Err(e);
    }
    store.set(key, &s);
    store.extend_ttl(key, 30 * DAY, 120 * DAY);
    Ok(())
}

fn arg<T: TryFromVal<Env, Val>>(env: &Env, args: &Vec<Val>, i: u32) -> Result<T, Error> {
    let v = args.get(i).ok_or(Error::BadAmount)?;
    T::try_from_val(env, &v).map_err(|_| Error::BadAmount)
}

fn rules(env: &Env) -> Rules { env.storage().instance().get(&Key::Rules).unwrap() }

fn office(env: &Env, name: &Symbol) -> Result<Office, Error> {
    let list: Vec<Office> = env.storage().instance().get(&Key::Offices).unwrap();
    list.iter().find(|o| o.name == *name).ok_or(Error::NoSuchOffice)
}

/// Who holds the office now. An expired term is an empty seat.
fn sitting(env: &Env, name: &Symbol) -> Option<Seat> {
    let s: Option<Seat> = env.storage().persistent().get(&Key::Seat(name.clone()));
    s.filter(|s| env.ledger().timestamp() < s.until)
}

fn seat(env: &Env, name: &Symbol, who: &Address, until: u64) {
    let key = Key::Seat(name.clone());
    let s = Seat { holder: who.clone(), since: env.ledger().timestamp(), until };
    env.storage().persistent().set(&key, &s);
    env.storage().persistent().extend_ttl(&key, 30 * DAY, 120 * DAY);
    Seated { office: name.clone(), holder: who.clone(), until }.publish(env);
}

/// An older election, carried but never taken up, cannot unseat a newer one.
fn settle(env: &Env, name: &Symbol, id: u32) -> Result<(), Error> {
    let key = Key::Settled(name.clone());
    let last: u32 = env.storage().persistent().get(&key).unwrap_or(0);
    if id <= last {
        return Err(Error::Superseded);
    }
    env.storage().persistent().set(&key, &id);
    env.storage().persistent().extend_ttl(&key, 30 * DAY, 120 * DAY);
    Ok(())
}

fn joined(env: &Env, who: &Address) -> Result<u64, Error> {
    let key = Key::Member(who.clone());
    let at: u64 = env.storage().persistent().get(&key).ok_or(Error::NotAMember)?;
    env.storage().persistent().extend_ttl(&key, 30 * DAY, 120 * DAY);
    Ok(at)
}

fn permitted(env: &Env, c: &Address) -> bool {
    env.storage().instance().has(&Key::Permitted(c.clone()))
}

fn motion(env: &Env, id: u32) -> Result<Motion, Error> {
    env.storage().persistent().get(&Key::Motion(id)).ok_or(Error::NoSuchMotion)
}

fn put_motion(env: &Env, id: u32, m: &Motion) {
    let key = Key::Motion(id);
    env.storage().persistent().set(&key, m);
    env.storage().persistent().extend_ttl(&key, 30 * DAY, 120 * DAY);
}

fn carried(env: &Env, id: u32) -> Result<Motion, Error> {
    let m = motion(env, id)?;
    let r = rules(env);
    let now = env.ledger().timestamp();
    if m.done || now >= m.opened + r.notice + r.window {
        return Err(Error::Closed);
    }
    if now < m.opened + r.notice {
        return Err(Error::NoticeRunning);
    }
    let turnout = (m.yes + m.no) as u64 * 10_000;
    if turnout < m.roll as u64 * r.quorum_bps as u64 || m.yes <= m.no {
        return Err(Error::NotCarried);
    }
    Ok(m)
}
