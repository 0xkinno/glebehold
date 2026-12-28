//! Exact edges. Each of these was written because a mutation run showed that a
//! small change to the contract would have gone unnoticed.
#![cfg(test)]
extern crate std;
use super::test::*;
use super::*;
use soroban_sdk::testutils::{storage::Instance as _, storage::Persistent as _, Address as _, Ledger};
use std::vec::Vec as Std;

const TR: Symbol = symbol_short!("treasurer");
const NOWHERE: Symbol = symbol_short!("nowhere");

fn can_found(w: &World, change: impl Fn(&mut Rules), name: usize, offices: &[(i128, i128)], first: Option<Symbol>) -> bool {
    let mut rules = w.c().rules();
    change(&mut rules);
    let mut o = Vec::new(&w.env);
    for (i, (a, b)) in offices.iter().enumerate() {
        o.push_back(Office { name: Symbol::new(&w.env, &std::format!("o{i}")), per_payment: *a, per_period: *b });
    }
    let mut m = Vec::new(&w.env);
    for _ in 0..3 { m.push_back(Address::generate(&w.env)); }
    let mut f: Vec<(Symbol, Address)> = Vec::new(&w.env);
    if let Some(s) = first { f.push_back((s, m.get(0).unwrap())); }
    let args = (String::from_str(&w.env, &"x".repeat(name)), rules, o, m, f);
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| { w.env.register(Glebehold, args); })).is_ok()
}

#[test]
fn founding_accepts_each_limit_exactly_and_nothing_past_it() {
    let w = world();
    let one = [(1, 1)];
    assert!(can_found(&w, |_| {}, MAX_NAME as usize, &one, None));
    assert!(!can_found(&w, |_| {}, MAX_NAME as usize + 1, &one, None));
    assert!(can_found(&w, |_| {}, 1, &[(1, 1); MAX_OFFICES as usize], None));
    assert!(!can_found(&w, |_| {}, 1, &[(1, 1); MAX_OFFICES as usize + 1], None));
    assert!(can_found(&w, |r| r.notice = MAX_SPAN, 1, &one, None));
    assert!(can_found(&w, |r| r.joint_limit = 0, 1, &[(0, 0)], None));
    assert!(!can_found(&w, |_| {}, 1, &[(-1, 1)], None));
    assert!(!can_found(&w, |_| {}, 1, &[(1, -1)], None));
    assert!(!can_found(&w, |_| {}, 1, &one, Some(NOWHERE)));
}

#[test]
fn a_motion_that_could_never_work_is_refused_when_it_is_called() {
    let w = world();
    w.env.mock_all_auths();
    let call = |b: Business| w.c().try_call(&w.p[2].addr, &b);
    assert_eq!(call(Business::Elect(NOWHERE, w.p[3].addr.clone())), Err(Ok(Error::NoSuchOffice)));
    assert_eq!(call(Business::Vacate(NOWHERE)), Err(Ok(Error::NoSuchOffice)));
    assert_eq!(call(Business::Admit(w.p[3].addr.clone())), Err(Ok(Error::AlreadyMember)));
    assert_eq!(call(Business::Expel(w.p[5].addr.clone())), Err(Ok(Error::NotAMember)));
    assert_eq!(call(Business::Spend(w.clinic.clone(), 0)), Err(Ok(Error::BadAmount)));
    assert_eq!(w.c().motions(), 0);
}

#[test]
fn someone_admitted_earlier_votes_on_every_later_motion() {
    let w = world();
    let id = w.carry(Business::Admit(w.p[5].addr.clone()), &[2, 3, 4]);
    w.c().enact(&id);
    w.wait(1);
    let next = w.c().call(&w.p[2].addr, &Business::Vacate(TR));
    w.c().vote(&w.p[5].addr, &next, &true);
    assert_eq!(w.c().motion(&next).yes, 1);
}

#[test]
fn a_limit_may_be_set_to_nothing_but_never_below() {
    let w = world();
    let set = |a: i128, b: i128| {
        let id = w.carry(Business::Mandate(Office { name: TR, per_payment: a, per_period: b }), &[2, 3, 4]);
        w.c().try_enact(&id)
    };
    assert_eq!(set(0, -1), Err(Ok(Error::BadAmount)));
    assert_eq!(set(-1, 0), Err(Ok(Error::BadAmount)));
    assert_eq!(set(0, 0), Ok(Ok(())));
    w.env.set_auths(&[]);
    w.refused(1, &[&w.p[0]], Error::OverMandate);
}

#[test]
fn a_permission_can_be_read_back() {
    let w = world();
    let id = w.carry(Business::Permit(w.clinic.clone()), &[2, 3, 4]);
    assert!(!w.c().is_permitted(&w.clinic));
    w.c().enact(&id);
    assert!(w.c().is_permitted(&w.clinic));
}

#[test]
fn members_on_a_page_boundary_are_listed_and_removed() {
    let w = world();
    let people: Std<Address> = (6..=100).map(|_| Address::generate(&w.env)).collect();
    for batch in people.chunks(40) {
        w.env.as_contract(&w.id, || for a in batch { enrol(&w.env, a, 0).unwrap(); });
    }
    let numbers = |from: u64, n: u32| w.c().members(&from, &n).iter().map(|m| m.number).collect::<Std<_>>();
    assert_eq!(numbers(50, 2), [50, 51]);
    assert_eq!(numbers(51, 1), [51]);
    assert_eq!(numbers(100, 9), [100]);
    // Number 50 is the last of the first page, 51 the first of the second.
    for number in [50u64, 51] {
        let who = people[number as usize - 6].clone();
        w.env.mock_all_auths();
        let id = w.c().call(&w.p[2].addr, &Business::Expel(who.clone()));
        w.env.as_contract(&w.id, || {
            let mut m = motion(&w.env, id).unwrap();
            m.yes = 60;
            put_motion(&w.env, id, &m);
        });
        w.wait(NOTICE);
        w.c().enact(&id);
        assert!(!w.c().is_member(&who));
    }
    assert_eq!(numbers(49, 2), [49, 52]);
    assert_eq!(w.c().roll(), 98);
}

/// New records start with 20 days here, under the 30 at which the contract
/// renews them, so whatever it touches must come out with 120.
#[test]
fn everything_the_contract_touches_is_renewed() {
    let fresh_world = || {
        let env = Env::default();
        env.ledger().with_mut(|l| { l.max_entry_ttl = 180 * DAY; l.min_persistent_entry_ttl = 20 * DAY; });
        world_in(env)
    };
    let full = 120 * DAY;
    let left = |w: &World, k: Key| w.env.as_contract(&w.id, || w.env.storage().persistent().get_ttl(&k));
    let own = |w: &World| w.env.as_contract(&w.id, || w.env.storage().instance().get_ttl());
    let ahead = |w: &World, days: u32| w.env.ledger().with_mut(|l| l.sequence_number += days * DAY);

    // Paying renews the account, its running total and the seat that signed.
    let w = fresh_world();
    assert_eq!(left(&w, Key::Seat(TR)), full);
    assert!(own(&w) < 30 * DAY);
    assert!(w.pay(10, &[&w.p[0]]));
    assert_eq!(own(&w), full);
    assert_eq!(left(&w, Key::Used(TR)), full);
    ahead(&w, 95);
    assert!(w.pay(10, &[&w.p[0]]));
    assert_eq!(left(&w, Key::Seat(TR)), full);

    // So does calling a vote, voting and taking the seat.
    let w = fresh_world();
    let id = w.carry(Business::Elect(TR, w.p[3].addr.clone()), &[2, 3, 4]);
    assert_eq!(own(&w), full);
    assert_eq!(left(&w, Key::Motion(id)), full);
    assert_eq!(left(&w, Key::Member(w.p[2].addr.clone())), full);
    w.c().take_office(&id);
    assert_eq!(left(&w, Key::Settled(TR)), full);

    // And anyone can renew the seats and the whole roll, every page of it.
    let w = fresh_world();
    for batch in [40, 40, 15] {
        w.env.as_contract(&w.id, || for _ in 0..batch { enrol(&w.env, &Address::generate(&w.env), 0).unwrap(); });
    }
    w.c().extend();
    for n in 0..2 { assert_eq!(left(&w, Key::Page(n)), full); }
    ahead(&w, 95);
    w.c().extend();
    assert_eq!(left(&w, Key::Seat(TR)), full);
}
