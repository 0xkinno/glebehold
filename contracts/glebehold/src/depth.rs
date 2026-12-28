//! Edges, ageing and random histories. The random test keeps its own small
//! model of what should happen and compares it with the contract at every step.
#![cfg(test)]
extern crate std;
use super::test::*;
use super::*;
use proptest::prelude::*;
use soroban_sdk::testutils::{storage::Instance as _, Address as _, Ledger};
use std::vec::Vec as Std;

const TR: Symbol = symbol_short!("treasurer");
const CH: Symbol = symbol_short!("chair");

fn motion_by(w: &World, b: Business, voters: &[usize]) -> u32 {
    w.env.mock_all_auths();
    let id = w.c().call(&w.p[2].addr, &b);
    for v in voters {
        w.c().vote(&w.p[*v].addr, &id, &true);
    }
    id
}

#[test]
fn resigning_empties_the_seat_at_once_and_only_the_holder_can() {
    let w = world();
    assert!(w.c().try_resign(&TR).is_err()); // nobody signed
    w.env.mock_all_auths();
    w.c().resign(&TR);
    assert_eq!(w.env.auths()[0].0, w.p[0].addr);
    assert_eq!(w.c().try_resign(&TR), Err(Ok(Error::EmptySeat)));
    w.refused(1, &[&w.p[0]], Error::NotInOffice);
}

#[test]
fn member_numbers_are_given_once_and_never_reused() {
    let w = world();
    assert_eq!(w.c().member_number(&w.p[4].addr), Some(5));
    let out = w.carry(Business::Expel(w.p[4].addr.clone()), &[1, 2, 3]);
    w.c().enact(&out);
    let back = w.carry(Business::Admit(w.p[4].addr.clone()), &[1, 2, 3]);
    w.c().enact(&back);
    assert_eq!(w.c().member_number(&w.p[4].addr), Some(6));
    let all = w.c().members(&0, &100);
    assert_eq!(all.iter().map(|m| m.number).collect::<Std<_>>(), [1, 2, 3, 4, 6]);
    assert_eq!(w.c().members(&3, &2).iter().map(|m| m.number).collect::<Std<_>>(), [3, 4]);
    assert_eq!(w.c().members(&7, &2).len(), 0);
}

#[test]
fn the_minute_book_reads_in_pages() {
    let w = world();
    for _ in 0..5 {
        motion_by(&w, Business::Vacate(CH), &[]);
    }
    let page = w.c().minutes(&2, &3);
    assert_eq!(page.iter().map(|(n, _)| n).collect::<Std<_>>(), [2, 3, 4]);
    assert_eq!(w.c().minutes(&5, &50).len(), 1);
    assert_eq!(w.c().minutes(&6, &50).len(), 0);
    assert_eq!(w.c().minutes(&1, &0).len(), 0);
}

#[test]
fn founding_refuses_rules_that_could_trap_the_money() {
    let w = world();
    let good = w.c().rules();
    let office = |n: Symbol, a: i128| Office { name: n, per_payment: a, per_period: a };
    let offices = vec![&w.env, office(TR, 1)];
    let try_found = |r: Rules, o: Vec<Office>, people: usize, name: &str| {
        let mut m = Vec::new(&w.env);
        for _ in 0..people {
            m.push_back(Address::generate(&w.env));
        }
        let first: Vec<(Symbol, Address)> = Vec::new(&w.env);
        let args = (String::from_str(&w.env, name), r, o, m, first);
        std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            w.env.register(Glebehold, args);
        }))
        .is_ok()
    };
    assert!(try_found(good.clone(), offices.clone(), 3, "ok"));
    assert!(try_found(good.clone(), offices.clone(), MAX_FOUNDERS as usize, "ok"));
    assert!(!try_found(good.clone(), offices.clone(), MAX_FOUNDERS as usize + 1, "too many"));
    assert!(!try_found(good.clone(), offices.clone(), 2, "too few"));
    assert!(!try_found(good.clone(), offices.clone(), 3, ""));
    assert!(!try_found(good.clone(), vec![&w.env, office(TR, 1), office(TR, 2)], 3, "twice"));
    assert!(!try_found(good.clone(), vec![&w.env, office(TR, -1)], 3, "negative"));
    assert!(!try_found(good.clone(), Vec::new(&w.env), 3, "no offices"));
    let bad: [fn(&mut Rules); 9] = [
        |r| r.notice = MIN_NOTICE - 1,
        |r| r.notice = MAX_SPAN + 1,
        |r| r.window = MIN_WINDOW - 1,
        |r| r.window = u64::MAX,
        |r| r.term = 0,
        |r| r.period = 0,
        |r| r.quorum_bps = 0,
        |r| r.quorum_bps = 10_001,
        |r| r.joint_limit = -1,
    ];
    for f in bad {
        let mut r = good.clone();
        f(&mut r);
        assert!(!try_found(r, offices.clone(), 3, "bad rules"));
    }
    let mut r = good;
    r.notice = MIN_NOTICE;
    r.quorum_bps = 10_000;
    assert!(try_found(r, offices, 3, "at the edge"));
}

#[test]
fn every_clock_turns_at_its_exact_second() {
    let w = world();
    // The term: valid at until - 1, over at until.
    w.wait(TERM - 1);
    assert!(w.pay(1, &[&w.p[0]]));
    w.wait(1);
    w.refused(1, &[&w.p[0]], Error::NotInOffice);
    // The vote closes when the notice ends, and only then can it take effect.
    let id = motion_by(&w, Business::Elect(TR, w.p[3].addr.clone()), &[2, 3]);
    w.wait(NOTICE - 1);
    assert_eq!(w.c().try_take_office(&id), Err(Ok(Error::NoticeRunning)));
    w.c().vote(&w.p[4].addr, &id, &true);
    w.wait(1);
    assert_eq!(w.c().try_vote(&w.p[1].addr, &id, &true), Err(Ok(Error::Closed)));
    // The window: usable at its last second, closed after it.
    w.wait(600 - 1);
    w.c().take_office(&id);
    let late = motion_by(&w, Business::Vacate(TR), &[2, 3, 4]);
    w.wait(NOTICE + 600);
    assert_eq!(w.c().try_enact(&late), Err(Ok(Error::Closed)));
}

#[test]
fn a_period_starts_again_at_its_exact_second() {
    let w = world();
    assert!(w.pay(100, &[&w.p[0]]) && w.pay(100, &[&w.p[0]]) && w.pay(50, &[&w.p[0]]));
    w.wait(999);
    w.refused(1, &[&w.p[0]], Error::OverMandate);
    assert_eq!(w.c().spent(&Some(TR)).total, 250);
    w.wait(1);
    assert_eq!(w.c().spent(&Some(TR)).total, 0);
    assert!(w.pay(100, &[&w.p[0]]));
}

#[test]
fn the_joint_limit_holds_at_the_exact_unit() {
    let w = world();
    w.refused(1_001, &[&w.p[0], &w.p[1]], Error::OverJointLimit);
    assert!(w.pay(1_000, &[&w.p[0], &w.p[1]]));
    assert_eq!(w.c().spent(&None).total, 1_000);
    w.refused(1, &[&w.p[0], &w.p[1]], Error::OverJointLimit);
    assert!(w.pay(100, &[&w.p[0]])); // a seat's own limit is counted apart
}

#[test]
fn zero_and_negative_payments_are_refused() {
    let w = world();
    w.refused(0, &[&w.p[0]], Error::BadAmount);
    w.env.mock_all_auths();
    assert_eq!(w.c().try_call(&w.p[2].addr, &Business::Spend(w.clinic.clone(), 0)), Err(Ok(Error::BadAmount)));
}

#[test]
fn a_tie_does_not_carry_and_the_quorum_counts_both_sides() {
    let w = world();
    let tie = motion_by(&w, Business::Vacate(TR), &[1, 2]);
    w.c().vote(&w.p[3].addr, &tie, &false);
    w.c().vote(&w.p[4].addr, &tie, &false);
    let two_to_one = motion_by(&w, Business::Vacate(TR), &[1, 2]);
    w.c().vote(&w.p[3].addr, &two_to_one, &false);
    w.wait(NOTICE);
    assert_eq!(w.c().try_enact(&tie), Err(Ok(Error::NotCarried)));
    w.c().enact(&two_to_one); // three of five voted, two for
    assert!(w.c().seat(&TR).is_none());
}

#[test]
fn two_elections_in_one_ledger_the_later_motion_wins_in_either_order() {
    for older_first in [true, false] {
        let w = world();
        let a = motion_by(&w, Business::Elect(TR, w.p[3].addr.clone()), &[2, 3, 4]);
        let b = motion_by(&w, Business::Elect(TR, w.p[4].addr.clone()), &[2, 3, 4]);
        w.wait(NOTICE);
        if older_first {
            w.c().take_office(&a);
            w.c().take_office(&b);
        } else {
            w.c().take_office(&b);
            assert_eq!(w.c().try_take_office(&a), Err(Ok(Error::Superseded)));
        }
        assert_eq!(w.c().seat(&TR).unwrap().holder, w.p[4].addr);
    }
}

/// Decided: a vote cast while a member still counts after they are expelled, and
/// the roll a motion is measured against is the roll on the day it opened.
#[test]
fn expelling_someone_mid_vote_changes_neither_count() {
    let w = world();
    let out = motion_by(&w, Business::Expel(w.p[4].addr.clone()), &[1, 2, 3]);
    w.wait(NOTICE - 1);
    let other = motion_by(&w, Business::Vacate(CH), &[4, 2]); // the leaver votes
    let more = motion_by(&w, Business::Vacate(TR), &[2]);
    w.wait(1);
    w.c().enact(&out);
    assert_eq!(w.c().try_vote(&w.p[4].addr, &more, &true), Err(Ok(Error::NotAMember)));
    assert_eq!((w.c().motion(&other).yes, w.c().motion(&other).roll, w.c().roll()), (2, 5, 4));
    w.wait(NOTICE);
    assert_eq!(w.c().try_enact(&other), Err(Ok(Error::NotCarried))); // still two of five
}

#[test]
fn a_body_never_falls_below_three_members() {
    let w = world();
    w.env.mock_all_auths();
    let all = [1, 3, 4].map(|n| w.c().call(&w.p[0].addr, &Business::Expel(w.p[n].addr.clone())));
    for id in all {
        for v in [0, 1, 2] {
            w.c().vote(&w.p[v].addr, &id, &true);
        }
    }
    w.wait(NOTICE);
    w.c().enact(&all[1]);
    w.c().enact(&all[2]);
    // Three left. A vote already open cannot take one more, and no new one can be called.
    assert_eq!(w.c().try_enact(&all[0]), Err(Ok(Error::LastMembers)));
    let again = Business::Expel(w.p[1].addr.clone());
    assert_eq!(w.c().try_call(&w.p[0].addr, &again), Err(Ok(Error::LastMembers)));
}

#[test]
fn the_roll_stops_at_its_limit() {
    let w = world();
    while w.c().roll() < MAX_MEMBERS - 1 {
        // In batches, because the test host enforces the network's limits.
        let more = (MAX_MEMBERS - 1 - w.c().roll()).min(40);
        w.env.as_contract(&w.id, || {
            for _ in 0..more {
                enrol(&w.env, &Address::generate(&w.env), 0).unwrap();
            }
        });
    }
    let mut ids = Std::new();
    for _ in 0..2 {
        // Half of 199 must vote: write the count in rather than sign 100 times.
        let id = motion_by(&w, Business::Admit(Address::generate(&w.env)), &[]);
        w.env.as_contract(&w.id, || {
            let mut m = motion(&w.env, id).unwrap();
            m.yes = 100;
            put_motion(&w.env, id, &m);
        });
        ids.push(id);
    }
    w.wait(NOTICE);
    w.c().enact(&ids[0]);
    assert_eq!(w.c().roll(), MAX_MEMBERS);
    assert_eq!(w.c().try_enact(&ids[1]), Err(Ok(Error::BadRules)));
    assert_eq!(w.c().members(&0, &MAX_MEMBERS).len(), MAX_MEMBERS);
}

#[test]
fn a_mandate_changes_only_by_vote_and_offices_stop_at_seven() {
    let w = world();
    let raise = w.carry(Business::Mandate(Office { name: TR, per_payment: 300, per_period: 300 }), &[2, 3, 4]);
    w.c().enact(&raise);
    w.env.set_auths(&[]);
    assert!(w.pay(300, &[&w.p[0]]));
    for n in 0..6u32 {
        let name = Symbol::new(&w.env, &std::format!("extra{n}"));
        let id = w.carry(Business::Mandate(Office { name, per_payment: 1, per_period: 1 }), &[2, 3, 4]);
        assert_eq!(w.c().try_enact(&id).is_ok(), n < 5);
    }
    let neg = w.carry(Business::Mandate(Office { name: TR, per_payment: -1, per_period: 1 }), &[2, 3, 4]);
    assert_eq!(w.c().try_enact(&neg), Err(Ok(Error::BadAmount)));
}

#[test]
fn members_can_withdraw_a_permission_and_never_grant_the_coin_or_the_body() {
    let w = world();
    let other = Address::generate(&w.env);
    for (b, ok) in [
        (Business::Permit(other.clone()), true),
        (Business::Permit(w.coin.clone()), false),
        (Business::Permit(w.id.clone()), false),
        (Business::Forbid(other.clone()), true),
    ] {
        let id = w.carry(b, &[2, 3, 4]);
        assert_eq!(w.c().try_enact(&id).is_ok(), ok);
    }
    assert!(!w.c().is_permitted(&other));
}

#[test]
fn officers_together_cannot_act_on_the_body_itself() {
    let w = world();
    let args: Vec<Val> = (w.id.clone(), Business::Vacate(TR)).into_val(&w.env);
    let e = w.entry(&w.id, w.invocation(&w.id, "call", args), std::vec![solo(&w.p[0]), solo(&w.p[1])]);
    w.env.set_auths(&[e]);
    assert!(w.c().try_call(&w.id, &Business::Vacate(TR)).is_err());
    assert!(w.why(Error::NotForOfficers));
}

#[test]
fn a_permitted_token_still_cannot_be_approved_away() {
    let w = world();
    let other = w.env.register_stellar_asset_contract_v2(Address::generate(&w.env)).address();
    let id = w.carry(Business::Permit(other.clone()), &[2, 3, 4]);
    w.c().enact(&id);
    let args: Vec<Val> = (w.id.clone(), w.p[0].addr.clone(), 5i128, 99u32).into_val(&w.env);
    let e = w.entry(&w.id, w.invocation(&other, "approve", args), std::vec![solo(&w.p[0]), solo(&w.p[1])]);
    w.env.set_auths(&[e]);
    assert!(soroban_sdk::token::TokenClient::new(&w.env, &other).try_approve(&w.id, &w.p[0].addr, &5, &99).is_err());
    assert!(w.why(Error::StandingPower));
}

#[test]
fn burning_the_money_is_not_a_payment() {
    let w = world();
    let e = w.entry(
        &w.id,
        w.invocation(&w.coin, "burn", (w.id.clone(), 5i128).into_val(&w.env)),
        std::vec![solo(&w.p[0]), solo(&w.p[1])],
    );
    w.env.set_auths(&[e]);
    assert!(soroban_sdk::token::TokenClient::new(&w.env, &w.coin).try_burn(&w.id, &5).is_err());
    assert!(w.why(Error::StandingPower));
}

#[test]
fn one_person_in_two_seats_is_still_one_person() {
    let w = world();
    let id = w.carry(Business::Elect(CH, w.p[0].addr.clone()), &[2, 3, 4]);
    w.c().take_office(&id);
    w.env.set_auths(&[]);
    w.refused(101, &[&w.p[0]], Error::OverMandate);
    assert!(w.pay(100, &[&w.p[0]]));
}

#[test]
fn records_are_kept_live_by_use_or_by_anyone() {
    let env = Env::default();
    env.ledger().with_mut(|l| {
        l.max_entry_ttl = 180 * DAY;
        l.min_persistent_entry_ttl = 40 * DAY;
    });
    let w = world_in(env);
    let ttl = || w.env.as_contract(&w.id, || w.env.storage().instance().get_ttl());
    let ahead = |n: u32| w.env.ledger().with_mut(|l| l.sequence_number += n);
    ahead(20 * DAY);
    assert_eq!(ttl(), 20 * DAY - 1);
    w.c().extend(); // no signature at all
    assert_eq!(ttl(), 120 * DAY);
    // Long silence: the entries are archived, and come back when next used.
    ahead(150 * DAY);
    assert_eq!(w.c().seat(&TR).unwrap().holder, w.p[0].addr);
    assert_eq!(w.c().roll(), 5);
    assert_eq!(w.bal(&w.id), 10_000);
}

#[derive(Clone, Debug)]
enum Step {
    Pay(i128, usize),
    Both(i128, usize, usize),
    Elect(bool, usize, u8),
    /// Won, and never taken up.
    Refused(bool, usize, u8),
    Resign(bool),
    Expel(usize, u8),
    Admit(usize, u8),
    Wait(u64),
}

fn step() -> impl Strategy<Value = Step> {
    prop_oneof![
        4 => (0..130i128, 0..6usize).prop_map(|(a, p)| Step::Pay(a, p)),
        2 => (1..700i128, 0..6usize, 0..6usize).prop_map(|(a, p, q)| Step::Both(a, p, q)),
        2 => (any::<bool>(), 0..6usize, any::<u8>()).prop_map(|(o, p, v)| Step::Elect(o, p, v)),
        1 => (any::<bool>(), 0..6usize, any::<u8>()).prop_map(|(o, p, v)| Step::Refused(o, p, v)),
        1 => any::<bool>().prop_map(Step::Resign),
        1 => (0..6usize, any::<u8>()).prop_map(|(p, v)| Step::Expel(p, v)),
        1 => (0..6usize, any::<u8>()).prop_map(|(p, v)| Step::Admit(p, v)),
        3 => (0..4_000u64).prop_map(Step::Wait),
    ]
}

/// The expected state, worked out without looking at the contract.
struct Model {
    now: u64,
    seats: [Option<(usize, u64)>; 2],
    solo: [(u64, i128); 2],
    joint: (u64, i128),
    roll: [Option<u64>; 6],
    club: i128,
    /// How many motions there have been, and which one last settled each seat.
    count: u32,
    settled: [u32; 2],
    /// Decided votes: motion, until when, and the person it does not hold back.
    lost: [Option<(u32, u64, usize)>; 2],
    leaving: [Option<(u32, u64)>; 6],
}

impl Model {
    fn holds(&self, p: usize) -> Std<usize> {
        (0..2)
            .filter(|o| matches!(self.seats[*o], Some((h, until)) if h == p && self.now < until))
            .filter(|o| !self.held(*o, p))
            .collect()
    }
    fn held(&self, o: usize, p: usize) -> bool {
        self.lost[o].is_some_and(|(id, until, next)| id > self.settled[o] && self.now < until && next != p)
            || self.roll.iter().flatten().count() > 3
                && self.leaving[p].is_some_and(|(id, until)| id > self.settled[o] && self.now < until)
    }
    /// More than half of everyone.
    fn decides(&self, voters: u8) -> bool {
        let size = self.roll.iter().flatten().count();
        (0..6).filter(|p| self.votes(*p, voters)).count() * 2 > size
    }
    fn room(now: u64, used: &mut (u64, i128), limit: i128, a: i128) -> bool {
        if now >= used.0 + 1_000 {
            *used = (now, 0);
        }
        if used.1 + a > limit {
            return false;
        }
        used.1 += a;
        true
    }
    fn pay(&mut self, a: i128, who: &[usize]) -> bool {
        if a <= 0 || who.iter().any(|p| self.holds(*p).is_empty()) || a > self.club {
            return false;
        }
        let ok = if who.len() == 2 {
            Self::room(self.now, &mut self.joint, 1_000, a)
        } else {
            // The chair's own limit is zero, so only the treasurer's seat pays alone.
            self.holds(who[0]).contains(&0) && a <= 100 && Self::room(self.now, &mut self.solo[0], 250, a)
        };
        if ok {
            self.club -= a;
        }
        ok
    }
    /// Founders have joined at 0. Anyone else must have joined before today's motion.
    fn votes(&self, p: usize, voters: u8) -> bool {
        voters >> p & 1 == 1 && self.roll[p].is_some_and(|since| since == 0 || since < self.now)
    }
    /// Votes are cast by whoever is on the roll; three of `voters` bits decide.
    fn carries(&self, voters: u8) -> bool {
        let size = self.roll.iter().flatten().count();
        let yes = (0..6).filter(|p| self.votes(*p, voters)).count();
        yes > 0 && yes * 2 >= size
    }
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 60, failure_persistence: None, ..ProptestConfig::default() })]
    #[test]
    fn random_histories_match_the_model(steps in proptest::collection::vec(step(), 1..30)) {
        let w = world();
        let mut m = Model { now: T0, seats: [Some((0, T0 + TERM)), Some((1, T0 + TERM))],
            solo: [(0, 0); 2], joint: (0, 0), roll: [Some(0), Some(0), Some(0), Some(0), Some(0), None], club: 10_000,
            count: 0, settled: [0; 2], lost: [None; 2], leaving: [None; 6] };
        for s in steps {
            let name = |t: bool| if t { TR } else { CH };
            // Call a motion, let `voters` say yes, wait out the notice.
            let run = |m: &mut Model, b: Business, voters: u8| {
                w.env.mock_all_auths();
                let caller = (0..6).find(|p| m.roll[*p].is_some()).unwrap();
                let id = w.c().call(&w.p[caller].addr, &b);
                for p in 0..6 { if m.votes(p, voters) { w.c().vote(&w.p[p].addr, &id, &true); } }
                w.wait(NOTICE);
                m.now += NOTICE;
                m.count += 1;
                id
            };
            match s {
                Step::Pay(a, p) => prop_assert_eq!(w.pay(a, &[&w.p[p]]), m.pay(a, &[p])),
                Step::Both(a, p, q) => if p != q { prop_assert_eq!(w.pay(a, &[&w.p[p], &w.p[q]]), m.pay(a, &[p, q])) },
                Step::Refused(t, p, v) => {
                    if m.decides(v) { m.lost[!t as usize] = Some((m.count + 1, m.now + NOTICE + 600, p)); }
                    run(&mut m, Business::Elect(name(t), w.p[p].addr.clone()), v);
                }
                Step::Elect(t, p, v) => {
                    let ok = m.carries(v);
                    if m.decides(v) { m.lost[!t as usize] = Some((m.count + 1, m.now + NOTICE + 600, p)); }
                    let id = run(&mut m, Business::Elect(name(t), w.p[p].addr.clone()), v);
                    prop_assert_eq!(w.c().try_take_office(&id).is_ok(), ok);
                    if ok { m.seats[!t as usize] = Some((p, m.now + TERM)); m.settled[!t as usize] = id; }
                }
                Step::Resign(t) => {
                    w.env.mock_all_auths();
                    let i = !t as usize;
                    let sat = matches!(m.seats[i], Some((_, u)) if m.now < u);
                    prop_assert_eq!(w.c().try_resign(&name(t)).is_ok(), sat);
                    if sat { m.seats[i] = None; }
                }
                Step::Expel(p, v) => if m.roll[p].is_some() {
                    let size = m.roll.iter().flatten().count();
                    let who = w.p[p].addr.clone();
                    if size <= 3 {
                        let caller = m.roll.iter().position(|r| r.is_some()).unwrap();
                        w.env.mock_all_auths();
                        let refused = w.c().try_call(&w.p[caller].addr, &Business::Expel(who));
                        prop_assert_eq!(refused, Err(Ok(Error::LastMembers)));
                        continue;
                    }
                    let ok = m.decides(v);
                    if m.decides(v) { m.leaving[p] = Some((m.count + 1, m.now + NOTICE + 600)); }
                    let id = run(&mut m, Business::Expel(who), v);
                    prop_assert_eq!(w.c().try_enact(&id).is_ok(), ok);
                    if ok {
                        m.roll[p] = None;
                        m.leaving[p] = None;
                        for lost in m.lost.iter_mut() { if lost.is_some_and(|(_, _, next)| next == p) { *lost = None; } }
                        for seat in m.seats.iter_mut() { if seat.is_some_and(|(h, _)| h == p) { *seat = None; } }
                    }
                },
                Step::Admit(p, v) => if m.roll[p].is_none() {
                    let ok = m.decides(v);
                    let id = run(&mut m, Business::Admit(w.p[p].addr.clone()), v);
                    prop_assert_eq!(w.c().try_enact(&id).is_ok(), ok);
                    if ok { m.roll[p] = Some(m.now); }
                },
                Step::Wait(s) => { w.wait(s); m.now += s; }
            }
            w.env.set_auths(&[]);
            // What must be true after every step.
            prop_assert_eq!(w.bal(&w.id), m.club);
            let size = m.roll.iter().flatten().count() as u32;
            prop_assert_eq!(w.c().roll(), size);
            prop_assert_eq!(w.c().members(&0, &200).len(), size);
            for p in 0..6 { prop_assert_eq!(w.c().is_member(&w.p[p].addr), m.roll[p].is_some()); }
            for (i, o) in [TR, CH].iter().enumerate() {
                let sits = m.seats[i].filter(|(_, u)| m.now < *u).map(|(p, _)| w.p[p].addr.clone());
                let acts = m.seats[i].filter(|(p, _)| m.holds(*p).contains(&i)).map(|(p, _)| w.p[p].addr.clone());
                prop_assert_eq!(w.c().acting(o), acts);
                prop_assert_eq!(w.c().seat(o).map(|s| s.holder), sits);
            }
        }
    }
}
