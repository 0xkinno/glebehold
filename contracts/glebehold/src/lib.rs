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
    symbol_short, token,
    xdr::ToXdr,
    Address, BytesN, Env, String, Symbol, TryFromVal, Val, Vec,
};

mod cases;
mod depth;
mod edges;
mod held;
mod newest;
mod test;

const DAY: u32 = 17_280;
const MAX_OFFICES: u32 = 7;
const MAX_MEMBERS: u32 = 200;
/// Founding writes one entry for each member in a single transaction. More can
/// be admitted by vote afterwards, up to MAX_MEMBERS.
const MAX_FOUNDERS: u32 = 50;
const PAGE: u64 = 50;
const MAX_NAME: u32 = 64;
/// A third of the roll. Below this a handful could speak for everyone.
const MIN_QUORUM_BPS: u32 = 3_334;
/// Ten years. Keeps every sum of times far from overflow.
const MAX_SPAN: u64 = 315_360_000;
/// The shortest notice a body may choose, so a vote cannot be sprung on people.
#[cfg(feature = "mainnet")]
pub const MIN_NOTICE: u64 = 259_200; // three days
#[cfg(not(feature = "mainnet"))]
pub const MIN_NOTICE: u64 = 30; // seconds, so a handover can be watched

/// The shortest adjourned notice. Two people can fill an empty seat after it, so
/// the others must have had a fair chance to hear of it.
#[cfg(feature = "mainnet")]
pub const MIN_ADJOURNED: u64 = 2_592_000; // thirty days
#[cfg(not(feature = "mainnet"))]
pub const MIN_ADJOURNED: u64 = MIN_NOTICE + 1;
/// A club never has fewer members than this.
pub const MIN_MEMBERS: u32 = 3;

/// The least time to put a carried motion into effect. Shorter than a ledger
/// or two and a vote could pass without anyone being able to use it.
#[cfg(feature = "mainnet")]
pub const MIN_WINDOW: u64 = 86_400; // one day, in seconds
#[cfg(not(feature = "mainnet"))]
pub const MIN_WINDOW: u64 = 60;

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
    EmptySeat = 25,
    SeatHeld = 26,
    NotVacant = 27,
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
    /// Notice for an adjourned meeting, used only to fill an empty seat when
    /// too few members answered. Must be longer than `notice`.
    pub adjourned_notice: u64,
    /// Share of the roll that must vote on who sits, in basis points.
    pub quorum_bps: u32,
    /// Length of a term of office, in seconds.
    pub term: u64,
    /// Length of a spending period, in seconds.
    pub period: u64,
    /// The most officers signing together may move in one period. What each
    /// sends alone counts against their own mandate, not against this.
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
    /// Like Elect, but only for an empty seat, after a longer notice and with no
    /// quorum. A body whose members have drifted away can still be brought back.
    ElectAdjourned(Symbol, Address),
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
pub struct Member {
    /// Given once and never reused. Also the number in a member's dues address.
    pub number: u64,
    pub who: Address,
    /// When they were admitted. 0 for founders.
    pub since: u64,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Spent {
    pub start: u64,
    pub total: i128,
}

/// More than half of the whole roll has voted to change who sits. Votes cannot
/// be changed, so the result is known before the notice ends.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Hold {
    pub motion: u32,
    pub until: u64,
    /// The one person this vote does not hold back, the one it elects, as a hash.
    /// Zeros for nobody. Always 32 bytes, so every vote writes the same number.
    pub next: BytesN<32>,
}

#[contracttype]
pub enum Key {
    Name,
    Rules,
    Offices,
    Roll,
    Motions,
    Joint,
    Seat(Symbol),
    Used(Symbol),
    /// The newest motion that settled who holds this office.
    Settled(Symbol),
    /// The same for this office's limits, a person's membership, and a permit.
    SettledMandate(Symbol),
    SettledMember(Address),
    SettledPermit(Address),
    /// The newest vote that expelled this person.
    Expelled(Address),
    Member(Address),
    /// The last member number given out.
    Numbers,
    /// Up to PAGE members in order of number, so the roll can be read whole.
    Page(u64),
    Motion(u32),
    Vote(u32, Address),
    Permitted(Address),
    /// Whoever sits here has lost the vote and cannot sign.
    Held(Symbol),
    /// The members have voted to expel this person: no seat of theirs can sign.
    Leaving(Address),
}

#[contractevent(topics = ["called"])]
pub struct Called {
    #[topic]
    pub motion: u32,
    pub by: Address,
}
#[contractevent(topics = ["voted"])]
pub struct Voted {
    #[topic]
    pub motion: u32,
    pub member: Address,
    pub aye: bool,
}
#[contractevent(topics = ["carried"])]
pub struct Carried {
    #[topic]
    pub motion: u32,
}
#[contractevent(topics = ["seated"])]
pub struct Seated {
    #[topic]
    pub office: Symbol,
    pub holder: Address,
    pub until: u64,
}
#[contractevent(topics = ["vacated"])]
pub struct Vacated {
    #[topic]
    pub office: Symbol,
}
#[contractevent(topics = ["admitted"])]
pub struct Admitted {
    #[topic]
    pub number: u64,
    pub who: Address,
}
#[contractevent(topics = ["expelled"])]
pub struct Expelled {
    #[topic]
    pub number: u64,
    pub who: Address,
}
#[contractevent(topics = ["held"])]
pub struct SeatWasHeld {
    #[topic]
    pub motion: u32,
    pub until: u64,
}
/// Written by `__check_auth`: the offices the network verified for this
/// authorization. Not "everyone who signed": whoever submits can strip a name.
#[contractevent(topics = ["acted"])]
pub struct Acted {
    pub offices: Vec<Symbol>,
    pub amount: i128,
}

#[contract]
pub struct Glebehold;

#[contractimpl]
impl Glebehold {
    /// Founding: the rules, the offices, the first roll and who sits first.
    pub fn __constructor(
        env: Env,
        name: String,
        rules: Rules,
        offices: Vec<Office>,
        members: Vec<Address>,
        first: Vec<(Symbol, Address)>,
    ) -> Result<(), Error> {
        if rules.quorum_bps < MIN_QUORUM_BPS
            || rules.quorum_bps > 10_000
            || rules.notice < MIN_NOTICE
            || rules.adjourned_notice <= rules.notice
            || !(MIN_ADJOURNED..=MAX_SPAN).contains(&rules.adjourned_notice)
            || !(MIN_WINDOW..=MAX_SPAN).contains(&rules.window)
            || !(1..=MAX_SPAN).contains(&rules.term)
            || !(1..=MAX_SPAN).contains(&rules.period)
            || name.is_empty()
            || name.len() > MAX_NAME
            || rules.joint_limit < 0
            || offices.is_empty()
            || offices.len() > MAX_OFFICES
            || members.len() < 3
            || members.len() > MAX_FOUNDERS
        {
            return Err(Error::BadRules);
        }
        for (i, o) in offices.iter().enumerate() {
            if o.per_payment < 0 || o.per_period < 0 || offices.iter().skip(i + 1).any(|x| x.name == o.name) {
                return Err(Error::BadRules);
            }
        }
        let now = env.ledger().timestamp();
        let store = env.storage().instance();
        store.set(&Key::Name, &name);
        store.set(&Key::Rules, &rules);
        store.set(&Key::Offices, &offices);
        store.set(&Key::Motions, &0u32);
        // since 0, so founders may vote on a motion opened in this very ledger.
        for m in members.iter() {
            enrol(&env, &m, 0)?;
        }
        for (name, holder) in first.iter() {
            office(&env, &name)?;
            seat(&env, &name, &holder, now + rules.term);
        }
        renew(&env);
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
            Business::ElectAdjourned(o, _) => {
                office(&env, o)?;
                if sitting(&env, o).is_some() {
                    return Err(Error::NotVacant);
                }
            }
            Business::Admit(a) => {
                if member_of(&env, a).is_some() {
                    return Err(Error::AlreadyMember);
                }
            }
            Business::Expel(a) => {
                joined(&env, a)?;
                // It could never take effect. Emptying their seat is a vote of its own.
                if env.storage().instance().get(&Key::Roll).unwrap_or(0) <= MIN_MEMBERS {
                    return Err(Error::LastMembers);
                }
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
        renew(&env);
        Called { motion: id, by: member }.publish(&env);
        Ok(id)
    }

    pub fn vote(env: Env, member: Address, id: u32, aye: bool) -> Result<(), Error> {
        member.require_auth();
        let since = joined(&env, &member)?.since;
        let mut m = motion(&env, id)?;
        // Someone admitted after the motion opened cannot swing it.
        if since != 0 && since >= m.opened {
            return Err(Error::JoinedTooLate);
        }
        if m.done || env.ledger().timestamp() >= m.opened + notice_for(&rules(&env), &m) {
            return Err(Error::Closed);
        }
        let key = Key::Vote(id, member.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyVoted);
        }
        env.storage().persistent().set(&key, &aye);
        if aye {
            m.yes += 1
        } else {
            m.no += 1
        }
        put_motion(&env, id, &m);
        hold_if_decided(&env, id, &m);
        Voted { motion: id, member, aye }.publish(&env);
        Ok(())
    }

    /// The person elected takes the seat by signing for it. In this one
    /// transaction the last holder's signature stops working.
    pub fn take_office(env: Env, id: u32) -> Result<(), Error> {
        let mut m = carried(&env, id)?;
        let (name, who) = match m.business.clone() {
            Business::Elect(name, who) => (name, who),
            Business::ElectAdjourned(name, who) => {
                // Someone may have filled the seat since the motion opened.
                if sitting(&env, &name).is_some() {
                    return Err(Error::NotVacant);
                }
                (name, who)
            }
            _ => return Err(Error::WrongMotion),
        };
        // Expelled by a newer vote: an older election cannot bring them back.
        if last_settled(&env, &Key::Expelled(who.clone())) > id {
            return Err(Error::Superseded);
        }
        who.require_auth();
        settle(&env, &Key::Settled(name.clone()), id)?;
        m.done = true;
        put_motion(&env, id, &m);
        seat(&env, &name, &who, env.ledger().timestamp() + rules(&env).term);
        Carried { motion: id }.publish(&env);
        Ok(())
    }

    /// Give up an office. The seat is empty at once; nobody has to agree.
    pub fn resign(env: Env, office: Symbol) -> Result<(), Error> {
        let s = sitting(&env, &office).ok_or(Error::EmptySeat)?;
        s.holder.require_auth();
        env.storage().persistent().remove(&Key::Seat(office.clone()));
        Vacated { office }.publish(&env);
        Ok(())
    }

    /// Anyone may pay to keep the account, its offices and its roll live on the
    /// network. Everything else is renewed when it is used, and a record that
    /// lapsed can be brought back.
    pub fn extend(env: Env) {
        renew(&env);
        let pers = env.storage().persistent();
        for o in Self::offices(env.clone()).iter() {
            for key in [
                Key::Seat(o.name.clone()),
                Key::Settled(o.name.clone()),
                Key::SettledMandate(o.name.clone()),
                Key::Used(o.name.clone()),
            ] {
                if pers.has(&key) {
                    pers.extend_ttl(&key, 30 * DAY, 120 * DAY);
                }
            }
        }
        for n in 0..=(last_number(&env) / PAGE) {
            if pers.has(&Key::Page(n)) {
                pers.extend_ttl(&Key::Page(n), 30 * DAY, 120 * DAY);
            }
        }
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
            Business::Elect(..) | Business::ElectAdjourned(..) => return Err(Error::NeedsAcceptance),
            Business::Vacate(name) => {
                settle(&env, &Key::Settled(name.clone()), id)?;
                pers.remove(&Key::Seat(name.clone()));
                Vacated { office: name }.publish(&env);
            }
            Business::Admit(who) => {
                settle(&env, &Key::SettledMember(who.clone()), id)?;
                enrol(&env, &who, env.ledger().timestamp())?;
            }
            Business::Expel(who) => {
                settle(&env, &Key::SettledMember(who.clone()), id)?;
                let gone = joined(&env, &who)?;
                settle(&env, &Key::Expelled(who.clone()), id)?;
                let roll: u32 = inst.get(&Key::Roll).unwrap_or(0);
                if roll <= MIN_MEMBERS {
                    return Err(Error::LastMembers);
                }
                let page = Key::Page((gone.number - 1) / PAGE);
                let mut list: Vec<Member> = pers.get(&page).unwrap();
                if let Some(i) = list.iter().position(|m| m.number == gone.number) {
                    list.remove(i as u32);
                }
                pers.set(&page, &list);
                pers.remove(&Key::Member(who.clone()));
                inst.set(&Key::Roll, &(roll - 1));
                pers.remove(&Key::Leaving(who.clone()));
                // Their seats go too, except one a newer vote gave them. This says
                // nothing about who comes next, so an election already won stands.
                // An older one that chose this person is void, and holds nobody back.
                let mark = fingerprint(&env, &who);
                for o in Self::offices(env.clone()).iter() {
                    let key = Key::Held(o.name.clone());
                    if pers.get(&key).is_some_and(|h: Hold| h.next == mark && h.motion < id) {
                        pers.remove(&key);
                    }
                    let theirs = sitting(&env, &o.name).is_some_and(|s| s.holder == who);
                    if theirs && last_settled(&env, &Key::Settled(o.name.clone())) < id {
                        pers.remove(&Key::Seat(o.name.clone()));
                        Vacated { office: o.name }.publish(&env);
                    }
                }
                Expelled { number: gone.number, who }.publish(&env);
            }
            Business::Spend(to, amount) => {
                token::Client::new(&env, &rules(&env).coin).transfer(&env.current_contract_address(), &to, &amount);
            }
            Business::Permit(c) => {
                if c == env.current_contract_address() || c == rules(&env).coin {
                    return Err(Error::NotPermitted);
                }
                settle(&env, &Key::SettledPermit(c.clone()), id)?;
                inst.set(&Key::Permitted(c), &true);
            }
            Business::Forbid(c) => {
                settle(&env, &Key::SettledPermit(c.clone()), id)?;
                inst.remove(&Key::Permitted(c));
            }
            Business::Mandate(new) => {
                if new.per_payment < 0 || new.per_period < 0 {
                    return Err(Error::BadAmount);
                }
                settle(&env, &Key::SettledMandate(new.name.clone()), id)?;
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

    pub fn name(env: Env) -> String {
        env.storage().instance().get(&Key::Name).unwrap()
    }
    pub fn rules(env: Env) -> Rules {
        rules(&env)
    }
    pub fn offices(env: Env) -> Vec<Office> {
        env.storage().instance().get(&Key::Offices).unwrap()
    }
    pub fn seat(env: Env, office: Symbol) -> Option<Seat> {
        sitting(&env, &office)
    }
    /// Who may act for this office right now, for other contracts to ask.
    /// None if the seat is empty, the term is over or the vote is lost.
    pub fn acting(env: Env, office: Symbol) -> Option<Address> {
        sitting(&env, &office).map(|s| s.holder).filter(|who| !held(&env, &office, who))
    }
    pub fn roll(env: Env) -> u32 {
        env.storage().instance().get(&Key::Roll).unwrap_or(0)
    }
    pub fn is_member(env: Env, who: Address) -> bool {
        member_of(&env, &who).is_some()
    }
    pub fn member_number(env: Env, who: Address) -> Option<u64> {
        member_of(&env, &who).map(|m| m.number)
    }
    /// Members whose number is `start` or later, in order, at most `limit`.
    pub fn members(env: Env, start: u64, limit: u32) -> Vec<Member> {
        let mut out = Vec::new(&env);
        let first = start.max(1);
        let mut page = (first - 1) / PAGE;
        while page * PAGE < last_number(&env) && out.len() < limit {
            let list: Option<Vec<Member>> = env.storage().persistent().get(&Key::Page(page));
            for m in list.unwrap_or(Vec::new(&env)).iter() {
                if m.number >= first && out.len() < limit {
                    out.push_back(m);
                }
            }
            page += 1;
        }
        out
    }
    /// The minute book: motions numbered `start` or later, at most `limit`.
    pub fn minutes(env: Env, start: u32, limit: u32) -> Vec<(u32, Motion)> {
        let mut out = Vec::new(&env);
        let first = start.max(1);
        let last = Self::motions(env.clone()).min(first.saturating_add(limit).saturating_sub(1));
        for id in first..=last {
            if let Ok(m) = motion(&env, id) {
                out.push_back((id, m));
            }
        }
        out
    }
    /// What has been moved in this period: by an office alone, or by two (`None`).
    pub fn spent(env: Env, office: Option<Symbol>) -> Spent {
        let key = office.map(Key::Used).unwrap_or(Key::Joint);
        fresh(&env, &key, rules(&env).period)
    }
    pub fn motions(env: Env) -> u32 {
        env.storage().instance().get(&Key::Motions).unwrap_or(0)
    }
    pub fn motion(env: Env, id: u32) -> Result<Motion, Error> {
        motion(&env, id)
    }
    pub fn is_permitted(env: Env, contract: Address) -> bool {
        permitted(&env, &contract)
    }
}

#[contractimpl]
impl CustomAccountInterface for Glebehold {
    /// The account verifies no signature of its own. It has no key to lose.
    type Signature = ();
    type Error = Error;

    fn __check_auth(env: Env, _payload: Hash<32>, _signature: (), contexts: Vec<Context>) -> Result<(), Error> {
        let people = env.custom_account().get_delegated_signers();
        if people.is_empty() {
            return Err(Error::NobodySigned);
        }

        // Which offices are answering? Read at execution time, so a signature
        // is worth nothing while its signer is out of office.
        let list: Vec<Office> = env.storage().instance().get(&Key::Offices).unwrap();
        let mut acting: Vec<Office> = Vec::new(&env);
        for p in people.iter() {
            let (mut sits, mut stopped) = (false, false);
            for o in list.iter() {
                if sitting(&env, &o.name).is_some_and(|s| s.holder == p) {
                    if held(&env, &o.name, &p) {
                        stopped = true;
                    } else {
                        acting.push_back(o);
                        sits = true;
                    }
                }
            }
            if !sits {
                return Err(if stopped { Error::SeatHeld } else { Error::NotInOffice });
            }
        }
        // Two offices held by one person are still one person. Another body does
        // not count at all: the one who signs for it may be signing here too.
        let me = env.current_contract_address();
        let same = me.executable();
        let joint = people.iter().filter(|p| p.executable() != same).count() >= 2;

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
            // On any token, an allowance would go on working after the seat moves.
            if c.fn_name == symbol_short!("approve") {
                return Err(Error::StandingPower);
            }
            if c.contract == r.coin {
                // A burn or a clawback is not a payment.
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
                } else if !joint && !acting.iter().any(|o| amount <= o.per_payment) {
                    // One person alone may do no more there than here.
                    return Err(Error::OverMandate);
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
        renew(&env);
        for name in names.iter() {
            env.storage().persistent().extend_ttl(&Key::Seat(name), 30 * DAY, 120 * DAY);
        }
        Acted { offices: names, amount: total }.publish(&env);
        Ok(())
    }
}

/// Keep this account live. Only its own record: the code is shared by every body,
/// and renewing it would hand one payment the bill for all of them.
fn renew(env: &Env) {
    let me = env.current_contract_address();
    env.deployer().extend_ttl_for_contract_instance(me, 30 * DAY, 120 * DAY);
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
    let store = env.storage().persistent();
    let mut s = fresh(env, key, period);
    s.total = s.total.checked_add(amount).ok_or(Error::BadAmount)?;
    if s.total > limit {
        return Err(e);
    }
    store.set(key, &s);
    store.extend_ttl(key, 30 * DAY, 120 * DAY);
    Ok(())
}

/// The running total for this period, or a new one if the last has ended.
fn fresh(env: &Env, key: &Key, period: u64) -> Spent {
    let now = env.ledger().timestamp();
    let s: Option<Spent> = env.storage().persistent().get(key);
    s.filter(|s| now < s.start + period).unwrap_or(Spent { start: now, total: 0 })
}

fn arg<T: TryFromVal<Env, Val>>(env: &Env, args: &Vec<Val>, i: u32) -> Result<T, Error> {
    let v = args.get(i).ok_or(Error::BadAmount)?;
    T::try_from_val(env, &v).map_err(|_| Error::BadAmount)
}

fn rules(env: &Env) -> Rules {
    env.storage().instance().get(&Key::Rules).unwrap()
}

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

fn last_settled(env: &Env, key: &Key) -> u32 {
    env.storage().persistent().get(key).unwrap_or(0)
}

/// The newest decision wins. An older motion, carried but never used, cannot
/// undo it, whoever tries to put it into effect.
fn settle(env: &Env, key: &Key, id: u32) -> Result<(), Error> {
    if id <= last_settled(env, key) {
        return Err(Error::Superseded);
    }
    env.storage().persistent().set(key, &id);
    env.storage().persistent().extend_ttl(key, 30 * DAY, 120 * DAY);
    Ok(())
}

fn member_of(env: &Env, who: &Address) -> Option<Member> {
    env.storage().persistent().get(&Key::Member(who.clone()))
}

fn last_number(env: &Env) -> u64 {
    env.storage().instance().get(&Key::Numbers).unwrap_or(0)
}

fn joined(env: &Env, who: &Address) -> Result<Member, Error> {
    let m = member_of(env, who).ok_or(Error::NotAMember)?;
    env.storage().persistent().extend_ttl(&Key::Member(who.clone()), 30 * DAY, 120 * DAY);
    Ok(m)
}

fn enrol(env: &Env, who: &Address, since: u64) -> Result<(), Error> {
    if member_of(env, who).is_some() {
        return Err(Error::AlreadyMember);
    }
    let inst = env.storage().instance();
    let pers = env.storage().persistent();
    let roll: u32 = inst.get(&Key::Roll).unwrap_or(0);
    if roll >= MAX_MEMBERS {
        return Err(Error::BadRules);
    }
    let number = last_number(env) + 1;
    let m = Member { number, who: who.clone(), since };
    let page = Key::Page((number - 1) / PAGE);
    let mut list: Vec<Member> = pers.get(&page).unwrap_or(Vec::new(env));
    list.push_back(m.clone());
    let own = Key::Member(who.clone());
    pers.set(&page, &list);
    pers.set(&own, &m);
    pers.extend_ttl(&page, 30 * DAY, 120 * DAY);
    pers.extend_ttl(&own, 30 * DAY, 120 * DAY);
    inst.set(&Key::Numbers, &number);
    inst.set(&Key::Roll, &(roll + 1));
    Admitted { number, who: who.clone() }.publish(env);
    Ok(())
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

/// The seat stops signing the moment the vote is decided: more than half of
/// everyone has said yes, and enough have voted for it to carry. Votes cannot be
/// changed, so nothing can undo that. Without this, the notice period would be a
/// warning to spend first.
fn hold_if_decided(env: &Env, id: u32, m: &Motion) {
    let nobody = BytesN::from_array(env, &[0; 32]);
    let (key, next, live) = match &m.business {
        Business::Elect(name, who) => (Key::Held(name.clone()), fingerprint(env, who), true),
        Business::Vacate(name) => (Key::Held(name.clone()), nobody, true),
        // An earlier vote may have expelled them while this one was still open.
        Business::Expel(who) => (Key::Leaving(who.clone()), nobody, member_of(env, who).is_some()),
        _ => return,
    };
    let store = env.storage().persistent();
    let old: Hold = store.get(&key).unwrap_or(Hold { motion: 0, until: 0, next: next.clone() });
    // An older vote does not replace what a newer one has decided.
    let r = rules(env);
    let turnout = matches!(m.business, Business::Expel(_)) || quorate(&r, m);
    let wins = m.yes * 2 > m.roll && turnout && live && old.motion <= id;
    // If nobody uses the vote in time, the hold lapses with it.
    let until = m.opened + r.notice + r.window;
    // Written on every vote, not only the deciding one. Members vote at the same
    // moment, each expecting to touch the same records as the others.
    store.set(&key, &if wins { Hold { motion: id, until, next } } else { old });
    store.extend_ttl(&key, 30 * DAY, 120 * DAY);
    if wins {
        SeatWasHeld { motion: id, until }.publish(env);
    }
}

/// Has `who`, sitting in this office, lost a vote newer than the one that last
/// settled the seat?
fn held(env: &Env, office: &Symbol, who: &Address) -> bool {
    let settled = last_settled(env, &Key::Settled(office.clone()));
    let holds = |key: Key| {
        env.storage().persistent().get(&key).is_some_and(|h: Hold| {
            h.motion > settled && env.ledger().timestamp() < h.until && h.next != fingerprint(env, who)
        })
    };
    // With three members left nobody can be expelled, so that vote holds nobody back.
    let roll: u32 = env.storage().instance().get(&Key::Roll).unwrap_or(0);
    holds(Key::Held(office.clone())) || (roll > MIN_MEMBERS && holds(Key::Leaving(who.clone())))
}

fn fingerprint(env: &Env, who: &Address) -> BytesN<32> {
    env.crypto().sha256(&who.to_xdr(env)).into()
}

fn notice_for(r: &Rules, m: &Motion) -> u64 {
    match m.business {
        Business::ElectAdjourned(..) => r.adjourned_notice,
        _ => r.notice,
    }
}

/// Have enough members voted, for or against?
fn quorate(r: &Rules, m: &Motion) -> bool {
    (m.yes + m.no) as u64 * 10_000 >= m.roll as u64 * r.quorum_bps as u64
}

fn carried(env: &Env, id: u32) -> Result<Motion, Error> {
    let m = motion(env, id)?;
    let r = rules(env);
    let now = env.ledger().timestamp();
    let ready = m.opened + notice_for(&r, &m);
    if m.done || now >= ready + r.window {
        return Err(Error::Closed);
    }
    if now < ready {
        return Err(Error::NoticeRunning);
    }
    let ok = match m.business {
        // Two people must want it, and more than are against.
        Business::ElectAdjourned(..) => m.yes >= 2 && m.yes > m.no,
        // Who sits: a quorum of the roll, and a majority of those voting.
        Business::Elect(..) | Business::Vacate(..) => quorate(&r, &m) && m.yes >= 2 && m.yes > m.no,
        // Money, membership, limits: more than half of everyone.
        _ => m.yes * 2 > m.roll,
    };
    if !ok {
        return Err(Error::NotCarried);
    }
    Ok(m)
}
