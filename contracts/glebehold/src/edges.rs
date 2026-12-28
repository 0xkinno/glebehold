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

fn can_found(
    w: &World,
    change: impl Fn(&mut Rules),
    name: usize,
    offices: &[(i128, i128)],
    first: Option<Symbol>,
) -> bool {
    let mut rules = w.c().rules();
    change(&mut rules);
    let mut o = Vec::new(&w.env);
    for (i, (a, b)) in offices.iter().enumerate() {
        o.push_back(Office { name: Symbol::new(&w.env, &std::format!("o{i}")), per_payment: *a, per_period: *b });
    }
    let mut m = Vec::new(&w.env);
    for _ in 0..3 {
        m.push_back(Address::generate(&w.env));
    }
    let mut f: Vec<(Symbol, Address)> = Vec::new(&w.env);
    if let Some(s) = first {
        f.push_back((s, m.get(0).unwrap()));
    }
    let args = (String::from_str(&w.env, &"x".repeat(name)), rules, o, m, f);
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        w.env.register(Glebehold, args);
    }))
    .is_ok()
}

#[test]
fn founding_accepts_each_limit_exactly_and_nothing_past_it() {
    let w = world();
    let one = [(1, 1)];
    assert!(can_found(&w, |_| {}, MAX_NAME as usize, &one, None));
    assert!(!can_found(&w, |_| {}, MAX_NAME as usize + 1, &one, None));
    assert!(can_found(&w, |_| {}, 1, &[(1, 1); MAX_OFFICES as usize], None));
    assert!(!can_found(&w, |_| {}, 1, &[(1, 1); MAX_OFFICES as usize + 1], None));
    assert!(can_found(&w, |r| (r.notice, r.adjourned_notice) = (MAX_SPAN - 1, MAX_SPAN), 1, &one, None));
    assert!(!can_found(&w, |r| r.adjourned_notice = MAX_SPAN + 1, 1, &one, None));
    assert!(can_found(&w, |r| r.adjourned_notice = r.notice + 1, 1, &one, None));
    assert!(!can_found(&w, |r| r.adjourned_notice = r.notice, 1, &one, None));
    assert!(can_found(&w, |r| r.quorum_bps = MIN_QUORUM_BPS, 1, &one, None));
    assert!(!can_found(&w, |r| r.quorum_bps = MIN_QUORUM_BPS - 1, 1, &one, None));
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
        w.env.as_contract(&w.id, || {
            for a in batch {
                enrol(&w.env, a, 0).unwrap();
            }
        });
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
fn what_founding_paying_and_voting_touch_is_renewed() {
    let fresh_world = || {
        let env = Env::default();
        env.ledger().with_mut(|l| {
            l.max_entry_ttl = 180 * DAY;
            l.min_persistent_entry_ttl = 20 * DAY;
        });
        world_in(env)
    };
    let full = 120 * DAY;
    let left = |w: &World, k: Key| w.env.as_contract(&w.id, || w.env.storage().persistent().get_ttl(&k));
    let own = |w: &World| w.env.as_contract(&w.id, || w.env.storage().instance().get_ttl());
    let ahead = |w: &World, days: u32| w.env.ledger().with_mut(|l| l.sequence_number += days * DAY);

    // Founding renews the account, the seats and the roll.
    let w = fresh_world();
    assert_eq!(own(&w), full);
    for k in [Key::Seat(TR), Key::Page(0), Key::Member(w.p[4].addr.clone())] {
        assert_eq!(left(&w, k), full);
    }
    // Paying renews the account, its running total and the seat that signed.
    ahead(&w, 95);
    assert!(w.pay(10, &[&w.p[0]]));
    assert_eq!(own(&w), full);
    assert_eq!(left(&w, Key::Used(TR)), full);
    ahead(&w, 95);
    assert!(w.pay(10, &[&w.p[0]]));
    assert_eq!(left(&w, Key::Seat(TR)), full);

    // So does calling a vote, voting and taking the seat.
    let w = fresh_world();
    ahead(&w, 95);
    let id = w.carry(Business::Elect(TR, w.p[3].addr.clone()), &[2, 3, 4]);
    assert_eq!(own(&w), full);
    assert_eq!(left(&w, Key::Motion(id)), full);
    assert_eq!(left(&w, Key::Held(TR)), full);
    assert_eq!(left(&w, Key::Member(w.p[2].addr.clone())), full);
    w.c().take_office(&id);
    assert_eq!(left(&w, Key::Settled(TR)), full);

    // And anyone can renew the seats and the whole roll, every page of it.
    let w = fresh_world();
    for batch in [40, 40, 15] {
        w.env.as_contract(&w.id, || {
            for _ in 0..batch {
                enrol(&w.env, &Address::generate(&w.env), 0).unwrap();
            }
        });
    }
    ahead(&w, 95);
    w.c().extend();
    assert_eq!(own(&w), full);
    for n in 0..2 {
        assert_eq!(left(&w, Key::Page(n)), full);
    }
    ahead(&w, 95);
    w.c().extend();
    assert_eq!(left(&w, Key::Seat(TR)), full);
}

/// Someone may hold one seat and also sign for a body that holds another. That
/// is still one person, and one signature copied under both names.
#[test]
fn signing_for_another_body_does_not_make_two_people() {
    let w = world();
    let me = &w.p[0];
    let branch = found(&w.env, &w.coin, &w.p[..5], &me.addr, &w.p[1].addr);
    w.env.mock_all_auths();
    let id = w.carry(Business::Elect(symbol_short!("chair"), branch.clone()), &[2, 3, 4]);
    w.c().take_office(&id);
    let b = GlebeholdClient::new(&w.env, &branch);
    let agree = b.call(&w.p[2].addr, &Business::Permit(w.id.clone()));
    for v in 2..5 {
        b.vote(&w.p[v].addr, &agree, &true);
    }
    w.wait(NOTICE);
    b.enact(&agree);
    // At home this person may send 5,000 alone, so only the rule here is tested.
    let more = b.call(&w.p[2].addr, &Business::Mandate(Office { name: TR, per_payment: 5_000, per_period: 5_000 }));
    for v in 2..5 {
        b.vote(&w.p[v].addr, &more, &true);
    }
    w.wait(NOTICE);
    b.enact(&more);
    w.env.set_auths(&[]);
    let pay = |amount: i128| {
        w.send(
            amount,
            w.entry(
                &w.id,
                w.invocation(&w.coin, "transfer", w.pay_args(amount)),
                std::vec![solo(me), Node { who: me, body: Some(branch.clone()), nested: std::vec![solo(me)] }],
            ),
        )
    };
    assert!(!pay(101)); // one person's limit is 100
    assert!(pay(100));
}

/// Two bodies in office in each other have nobody to sign for them.
#[test]
fn two_bodies_cannot_sign_for_each_other() {
    let w = world();
    let branch = found(&w.env, &w.coin, &w.p[..5], &w.id, &w.p[1].addr);
    w.elect(&P { key: w.p[0].key.clone(), addr: branch.clone() });
    w.env.mock_all_auths();
    let b = GlebeholdClient::new(&w.env, &branch);
    let agree = b.call(&w.p[2].addr, &Business::Permit(w.id.clone()));
    for v in 2..5 {
        b.vote(&w.p[v].addr, &agree, &true);
    }
    let back = w.carry(Business::Permit(branch.clone()), &[2, 3, 4]);
    b.enact(&agree);
    w.c().enact(&back);
    w.env.set_auths(&[]);
    let own = |nested| Node { who: &w.p[0], body: Some(w.id.clone()), nested };
    let theirs = |nested| Node { who: &w.p[0], body: Some(branch.clone()), nested };
    for tree in
        [theirs(Std::new()), theirs(std::vec![own(Std::new())]), theirs(std::vec![own(std::vec![theirs(Std::new())])])]
    {
        assert!(!w.send(1, w.entry(&w.id, w.invocation(&w.coin, "transfer", w.pay_args(1)), std::vec![tree])));
    }
    assert_eq!(w.bal(&w.clinic), 0);
}

/// Serving another body, an officer alone may sign for no more than at home.
#[test]
fn one_officer_can_do_no_more_for_another_body_than_for_their_own() {
    let w = world();
    let branch = found(&w.env, &w.coin, &w.p[..5], &w.p[4].addr, &w.p[3].addr);
    w.elect(&P { key: w.p[0].key.clone(), addr: branch.clone() });
    w.env.mock_all_auths();
    let b = GlebeholdClient::new(&w.env, &branch);
    let id = b.call(&w.p[2].addr, &Business::Permit(w.id.clone()));
    for v in 2..5 {
        b.vote(&w.p[v].addr, &id, &true);
    }
    w.wait(NOTICE);
    b.enact(&id);
    // Tighter at home than in the body they serve.
    let less = b.call(&w.p[2].addr, &Business::Mandate(Office { name: TR, per_payment: 60, per_period: 1_000 }));
    for v in 2..5 {
        b.vote(&w.p[v].addr, &less, &true);
    }
    w.wait(NOTICE);
    b.enact(&less);
    w.env.set_auths(&[]);
    let pay = |amount: i128, who: &[&P]| {
        let nested = who.iter().map(|p| solo(p)).collect::<std::vec::Vec<_>>();
        w.send(
            amount,
            w.entry(
                &w.id,
                w.invocation(&w.coin, "transfer", w.pay_args(amount)),
                std::vec![Node { who: who[0], body: Some(branch.clone()), nested }],
            ),
        )
    };
    let (treasurer, chair) = (&w.p[4], &w.p[3]);
    assert!(!pay(1, &[chair])); // may pay nothing alone at home
    assert!(!pay(61, &[treasurer]));
    assert!(pay(60, &[treasurer]));
    let mut both = [treasurer, chair];
    both.sort_by(|a, b| a.addr.cmp(&b.addr));
    assert!(pay(61, &both)); // two may, up to what the body they serve allows
}

/// Two officers using another contract move no money, so no period may start.
#[test]
fn using_another_contract_does_not_start_a_spending_period() {
    let w = world();
    let asks = w.env.register(Asks, ());
    let id = w.carry(Business::Permit(asks.clone()), &[2, 3, 4]);
    w.c().enact(&id);
    let e = w.entry(
        &w.id,
        w.invocation(&asks, "ask", (w.id.clone(),).into_val(&w.env)),
        std::vec![solo(&w.p[0]), solo(&w.p[1])],
    );
    w.env.set_auths(&[e]);
    AsksClient::new(&w.env, &asks).ask(&w.id);
    assert!(!w.env.as_contract(&w.id, || w.env.storage().persistent().has(&Key::Joint)));
}

#[test]
fn an_elected_term_ends_exactly_one_term_after_the_seat_was_taken() {
    let w = world();
    let id = w.carry(Business::Elect(TR, w.p[2].addr.clone()), &[2, 3, 4]);
    let taken = w.env.ledger().timestamp();
    w.c().take_office(&id);
    let term = w.c().rules().term;
    let seat = w.c().seat(&TR).unwrap();
    assert_eq!((seat.holder, seat.until), (w.p[2].addr.clone(), taken + term));
    w.wait(term - 1);
    assert_eq!(w.c().acting(&TR), Some(w.p[2].addr.clone()));
    w.wait(1);
    assert_eq!(w.c().acting(&TR), None);
}
