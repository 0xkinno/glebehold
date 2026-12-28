#![cfg(test)]
//! A treasurer who has lost the vote stops at once, and a drifted club can come back.
use super::test::*;
use super::*;
extern crate std;
use soroban_sdk::xdr::SorobanCredentials;

#[test]
fn a_treasurer_who_has_lost_the_vote_cannot_spend_during_the_notice() {
    let w = world();
    let t = symbol_short!("treasurer");
    w.env.mock_all_auths();
    let id = w.c().call(&w.p[2].addr, &Business::Elect(t.clone(), w.p[3].addr.clone()));
    w.c().vote(&w.p[2].addr, &id, &true);
    w.c().vote(&w.p[3].addr, &id, &true);
    w.env.set_auths(&[]);
    assert!(w.pay(10, &[&w.p[0]])); // two of five: not decided, still in office
    w.env.mock_all_auths();
    w.c().vote(&w.p[4].addr, &id, &true);
    w.env.set_auths(&[]);
    w.refused(1, &[&w.p[0]], Error::SeatHeld);
    w.refused(1, &[&w.p[0], &w.p[1]], Error::SeatHeld);
    w.wait(NOTICE);
    w.env.mock_all_auths();
    w.c().take_office(&id);
    w.env.set_auths(&[]);
    assert!(w.pay(10, &[&w.p[3]])); // the hold ends with the handover
}

#[test]
fn a_hold_lapses_if_nobody_takes_the_seat() {
    let w = world();
    w.carry(Business::Elect(symbol_short!("treasurer"), w.p[3].addr.clone()), &[2, 3, 4]);
    w.env.set_auths(&[]);
    w.refused(1, &[&w.p[0]], Error::SeatHeld);
    w.wait(599);
    w.refused(1, &[&w.p[0]], Error::SeatHeld);
    w.wait(1);
    assert!(w.pay(1, &[&w.p[0]]));
}

#[test]
fn re_electing_the_same_person_holds_nothing() {
    let w = world();
    w.carry(Business::Elect(symbol_short!("treasurer"), w.p[0].addr.clone()), &[2, 3, 4]);
    w.env.set_auths(&[]);
    assert!(w.pay(1, &[&w.p[0]]));
}

#[test]
fn a_quorum_can_seat_an_officer_but_not_move_the_money() {
    let w = world();
    let split = |b: Business| {
        w.env.mock_all_auths();
        let id = w.c().call(&w.p[2].addr, &b);
        w.c().vote(&w.p[2].addr, &id, &true);
        w.c().vote(&w.p[3].addr, &id, &true);
        w.c().vote(&w.p[4].addr, &id, &false);
        w.wait(NOTICE);
        id
    };
    let spend = split(Business::Spend(w.p[2].addr.clone(), 10_000));
    assert_eq!(w.c().try_enact(&spend), Err(Ok(Error::NotCarried)));
    let expel = split(Business::Expel(w.p[4].addr.clone()));
    assert_eq!(w.c().try_enact(&expel), Err(Ok(Error::NotCarried)));
    let elect = split(Business::Elect(symbol_short!("treasurer"), w.p[3].addr.clone()));
    w.c().take_office(&elect);
}

#[test]
fn a_club_that_has_drifted_apart_can_still_fill_an_empty_seat() {
    let w = world();
    let t = symbol_short!("treasurer");
    let b = Business::ElectAdjourned(t.clone(), w.p[3].addr.clone());
    w.env.mock_all_auths();
    assert_eq!(w.c().try_call(&w.p[2].addr, &b), Err(Ok(Error::NotVacant))); // never against a sitting officer
    w.wait(TERM);
    let id = w.c().call(&w.p[2].addr, &b);
    w.c().vote(&w.p[2].addr, &id, &true);
    w.wait(200);
    assert_eq!(w.c().try_take_office(&id), Err(Ok(Error::NoticeRunning)));
    w.c().vote(&w.p[3].addr, &id, &true);
    w.wait(100);
    w.c().take_office(&id);
    assert_eq!(w.c().seat(&t).unwrap().holder, w.p[3].addr);
    // One person alone is not a meeting.
    let c = symbol_short!("chair");
    let lone = w.c().call(&w.p[2].addr, &Business::ElectAdjourned(c, w.p[2].addr.clone()));
    w.c().vote(&w.p[2].addr, &lone, &true);
    w.wait(300);
    assert_eq!(w.c().try_take_office(&lone), Err(Ok(Error::NotCarried)));
}

/// Stellar refuses the entry before our code runs (CAP-71 forbids duplicates).
/// If that ever changed, one person could count as two, so it is pinned here.
#[test]
#[should_panic(expected = "delegated signers contain duplicate address")]
fn one_signature_listed_twice_is_refused_by_the_network() {
    let w = world();
    let mut e = w.signed(900, &[&w.p[0]]);
    let SorobanCredentials::AddressWithDelegates(c) = &mut e.credentials else { panic!() };
    let one = c.delegates[0].clone();
    c.delegates = std::vec![one.clone(), one].try_into().unwrap();
    w.send(900, e);
}

fn open(w: &World, b: Business, ayes: &[usize]) -> u32 {
    w.env.mock_all_auths();
    let id = w.c().call(&w.p[2].addr, &b);
    for v in ayes {
        w.c().vote(&w.p[*v].addr, &id, &true);
    }
    w.env.set_auths(&[]);
    id
}
fn seat_through(w: &World, id: u32) {
    w.env.mock_all_auths();
    w.c().take_office(&id);
    w.env.set_auths(&[]);
}

#[test]
fn seating_through_an_older_vote_does_not_lift_a_newer_hold() {
    let w = world();
    let t = symbol_short!("treasurer");
    let first = open(&w, Business::Elect(t.clone(), w.p[2].addr.clone()), &[2, 3, 4]);
    w.wait(30);
    // The members think again before anyone sits down.
    let second = open(&w, Business::Elect(t.clone(), w.p[3].addr.clone()), &[1, 3, 4]);
    w.wait(NOTICE - 30);
    seat_through(&w, first);
    assert_eq!(w.c().acting(&t), None);
    w.refused(1, &[&w.p[2]], Error::SeatHeld);
    w.wait(30);
    seat_through(&w, second);
    assert_eq!(w.c().acting(&t), Some(w.p[3].addr.clone()));
    assert!(w.pay(1, &[&w.p[3]]));
}

#[test]
fn a_newer_vote_to_keep_someone_lifts_the_hold_on_them() {
    let w = world();
    let t = symbol_short!("treasurer");
    let out = open(&w, Business::Vacate(t.clone()), &[2, 3]);
    w.refused(1, &[&w.p[2]], Error::NotInOffice);
    w.env.mock_all_auths();
    w.c().vote(&w.p[4].addr, &out, &true);
    w.env.set_auths(&[]);
    w.refused(1, &[&w.p[0]], Error::SeatHeld);
    open(&w, Business::Elect(t.clone(), w.p[0].addr.clone()), &[2, 3, 4]);
    assert!(w.pay(1, &[&w.p[0]]));
}

#[test]
fn a_late_vote_on_an_older_motion_does_not_replace_a_newer_hold() {
    let w = world();
    let t = symbol_short!("treasurer");
    let keep = open(&w, Business::Elect(t.clone(), w.p[0].addr.clone()), &[2, 3]);
    open(&w, Business::Elect(t.clone(), w.p[3].addr.clone()), &[2, 3, 4]);
    w.env.mock_all_auths();
    w.c().vote(&w.p[4].addr, &keep, &true);
    w.env.set_auths(&[]);
    w.refused(1, &[&w.p[0]], Error::SeatHeld);
}

#[test]
fn an_officer_being_expelled_stops_signing_when_the_vote_is_decided() {
    let w = world();
    let t = symbol_short!("treasurer");
    let id = open(&w, Business::Expel(w.p[0].addr.clone()), &[2, 3]);
    assert!(w.pay(1, &[&w.p[0]]));
    w.env.mock_all_auths();
    w.c().vote(&w.p[4].addr, &id, &true);
    w.env.set_auths(&[]);
    w.refused(1, &[&w.p[0]], Error::SeatHeld);
    assert_eq!(w.c().acting(&t), None);
    // It says nothing about who comes next: a seat won in an older vote can sign.
    assert_eq!(w.c().acting(&symbol_short!("chair")), Some(w.p[1].addr.clone()));
}

#[test]
fn losing_one_office_leaves_the_other() {
    let w = world();
    let (t, c) = (symbol_short!("treasurer"), symbol_short!("chair"));
    let both = open(&w, Business::Elect(c.clone(), w.p[0].addr.clone()), &[2, 3, 4]);
    w.wait(NOTICE);
    seat_through(&w, both);
    open(&w, Business::Vacate(c.clone()), &[2, 3, 4]);
    assert_eq!(w.c().acting(&c), None);
    assert_eq!(w.c().acting(&t), Some(w.p[0].addr.clone()));
    assert!(w.pay(1, &[&w.p[0]]));
}

#[test]
fn an_office_answers_only_for_a_live_term() {
    let w = world();
    let t = symbol_short!("treasurer");
    assert_eq!(w.c().acting(&t), Some(w.p[0].addr.clone()));
    assert_eq!(w.c().acting(&symbol_short!("nobody")), None);
    w.wait(TERM);
    assert_eq!(w.c().acting(&t), None);
}

#[test]
fn an_adjourned_election_stops_if_the_seat_is_filled_meanwhile() {
    let w = world();
    let t = symbol_short!("treasurer");
    w.wait(TERM);
    let slow = open(&w, Business::ElectAdjourned(t.clone(), w.p[2].addr.clone()), &[2, 3]);
    let quick = open(&w, Business::Elect(t.clone(), w.p[4].addr.clone()), &[2, 3, 4]);
    w.wait(NOTICE);
    seat_through(&w, quick);
    w.wait(300 - NOTICE);
    w.env.mock_all_auths();
    assert_eq!(w.c().try_take_office(&slow), Err(Ok(Error::NotVacant)));
    assert_eq!(w.c().try_enact(&slow), Err(Ok(Error::NeedsAcceptance)));
}

#[test]
fn more_noes_than_ayes_stop_an_adjourned_election() {
    let w = world();
    w.wait(TERM);
    let id = open(&w, Business::ElectAdjourned(symbol_short!("chair"), w.p[2].addr.clone()), &[2, 3]);
    w.env.mock_all_auths();
    w.c().vote(&w.p[0].addr, &id, &false);
    w.c().vote(&w.p[1].addr, &id, &false);
    w.wait(300);
    assert_eq!(w.c().try_take_office(&id), Err(Ok(Error::NotCarried)));
}

#[test]
fn a_newer_election_ends_an_older_hold_even_with_fewer_votes() {
    let w = world();
    let t = symbol_short!("treasurer");
    open(&w, Business::Elect(t.clone(), w.p[2].addr.clone()), &[2, 3, 4]);
    // The one they chose does not take it up. Two of the three who answer choose another.
    let next = open(&w, Business::Elect(t.clone(), w.p[4].addr.clone()), &[3, 4]);
    w.env.mock_all_auths();
    w.c().vote(&w.p[1].addr, &next, &false);
    w.wait(NOTICE);
    seat_through(&w, next);
    assert_eq!(w.c().acting(&t), Some(w.p[4].addr.clone()));
    assert!(w.pay(1, &[&w.p[4]]));
}

/// Members vote at the same moment. Each prepares a transaction that names the
/// records it will write, so the deciding vote must not need one the others do not.
#[test]
fn the_deciding_vote_writes_the_same_records_as_the_others() {
    let w = world();
    w.env.mock_all_auths();
    let t = symbol_short!("treasurer");
    // The second one follows a vote that held the seat without naming anyone.
    for business in [Business::Vacate(t.clone()), Business::Elect(t, w.p[3].addr.clone())] {
        let id = w.c().call(&w.p[2].addr, &business);
        let mut written = std::vec::Vec::new();
        for (v, aye) in [(1, false), (2, true), (3, true), (4, true)] {
            w.c().vote(&w.p[v].addr, &id, &aye);
            let r = w.env.cost_estimate().resources();
            written.push((r.write_entries, r.write_bytes));
        }
        assert!(written.iter().all(|n| *n == written[0]), "{written:?}");
    }
}

/// The same five people under a stricter quorum.
fn strict(quorum_bps: u32, members: usize) -> (World, GlebeholdClient<'static>) {
    let w = world();
    let t = symbol_short!("treasurer");
    let rules = Rules { quorum_bps, ..w.c().rules() };
    let mut roll = Vec::new(&w.env);
    for p in &w.p[..members] {
        roll.push_back(p.addr.clone());
    }
    let offices = vec![&w.env, Office { name: t.clone(), per_payment: 100, per_period: 250 }];
    let seats = vec![&w.env, (t, w.p[0].addr.clone())];
    let id = w.env.register(Glebehold, (String::from_str(&w.env, "Strict"), rules, offices, roll, seats));
    w.env.mock_all_auths();
    let c = GlebeholdClient::new(&w.env, &id);
    (w, c)
}

/// Three of five is more than half, but short of a two-thirds quorum. Until a
/// fourth person votes, either way, nothing is decided and nobody is stopped.
#[test]
fn a_vote_short_of_its_quorum_stops_nobody() {
    let t = symbol_short!("treasurer");
    for replace in [true, false] {
        let (w, c) = strict(6_700, 5);
        let business =
            if replace { Business::Elect(t.clone(), w.p[2].addr.clone()) } else { Business::Vacate(t.clone()) };
        let id = c.call(&w.p[2].addr, &business);
        for v in 1..4 {
            c.vote(&w.p[v].addr, &id, &true);
        }
        assert_eq!(c.acting(&t), Some(w.p[0].addr.clone()));
        c.vote(&w.p[4].addr, &id, &false); // a no completes the quorum, and the vote is decided
        assert_eq!(c.acting(&t), None);
        w.wait(NOTICE);
        if replace {
            c.take_office(&id);
            assert_eq!(c.acting(&t), Some(w.p[2].addr.clone()));
        } else {
            c.enact(&id);
            assert_eq!(c.seat(&t), None);
        }
    }
}

#[test]
fn an_expulsion_that_could_never_take_effect_cannot_be_called() {
    let (w, c) = strict(5_000, 3);
    let t = symbol_short!("treasurer");
    let expel = Business::Expel(w.p[0].addr.clone());
    assert_eq!(c.try_call(&w.p[1].addr, &expel), Err(Ok(Error::LastMembers)));
    // Emptying the seat works, and sticks.
    let id = c.call(&w.p[1].addr, &Business::Vacate(t.clone()));
    for v in 1..3 {
        c.vote(&w.p[v].addr, &id, &true);
    }
    assert_eq!(c.acting(&t), None);
    w.wait(NOTICE);
    c.enact(&id);
    w.wait(10_000);
    assert_eq!(c.acting(&t), None);
}

fn ayes(w: &World, id: u32, voters: &[usize]) {
    for v in voters {
        w.c().vote(&w.p[*v].addr, &id, &true);
    }
}

/// The person elected is expelled by a newer vote. That election can never be
/// used, so the treasurer it would have replaced goes on.
#[test]
fn an_election_that_has_become_void_holds_nobody_back() {
    let w = world();
    w.env.mock_all_auths();
    let t = symbol_short!("treasurer");
    let elect = w.c().call(&w.p[1].addr, &Business::Elect(t.clone(), w.p[4].addr.clone()));
    let expel = w.c().call(&w.p[1].addr, &Business::Expel(w.p[4].addr.clone()));
    ayes(&w, elect, &[1, 2, 3]);
    ayes(&w, expel, &[1, 2, 3]);
    assert_eq!(w.c().acting(&t), None);
    w.wait(NOTICE);
    w.c().enact(&expel);
    assert_eq!(w.c().try_take_office(&elect), Err(Ok(Error::Superseded)));
    assert_eq!(w.c().acting(&t), Some(w.p[0].addr.clone()));
}

/// Only votes for that person are void. One for somebody else still holds the seat.
#[test]
fn an_expulsion_leaves_other_elections_alone() {
    let w = world();
    w.env.mock_all_auths();
    let t = symbol_short!("treasurer");
    let elect = w.c().call(&w.p[1].addr, &Business::Elect(t.clone(), w.p[3].addr.clone()));
    let expel = w.c().call(&w.p[1].addr, &Business::Expel(w.p[4].addr.clone()));
    ayes(&w, elect, &[1, 2, 3]);
    ayes(&w, expel, &[1, 2, 3]);
    w.wait(NOTICE);
    w.c().enact(&expel);
    assert_eq!(w.c().acting(&t), None);
}

/// A newer vote decided after the expulsion must not be thrown away with it.
#[test]
fn an_expulsion_clears_only_older_elections_of_that_person() {
    let w = world();
    w.env.mock_all_auths();
    let t = symbol_short!("treasurer");
    let expel = w.c().call(&w.p[1].addr, &Business::Expel(w.p[4].addr.clone()));
    let elect = w.c().call(&w.p[1].addr, &Business::Elect(t.clone(), w.p[4].addr.clone()));
    ayes(&w, expel, &[1, 2, 3]);
    ayes(&w, elect, &[1, 2, 3]);
    w.wait(NOTICE);
    w.c().enact(&expel);
    assert_eq!(w.c().acting(&t), None); // still decided, still waiting for the new one
    w.c().take_office(&elect);
    assert_eq!(w.c().acting(&t), Some(w.p[4].addr.clone()));
}

/// Four members, two expulsions. After the first, three are left and the second can do nothing.
#[test]
fn an_expulsion_left_open_when_three_remain_holds_nobody_back() {
    let w = world();
    w.env.mock_all_auths();
    let t = symbol_short!("treasurer");
    let first = w.c().call(&w.p[1].addr, &Business::Expel(w.p[4].addr.clone()));
    ayes(&w, first, &[1, 2, 3]);
    w.wait(NOTICE);
    w.c().enact(&first);
    let one = w.c().call(&w.p[1].addr, &Business::Expel(w.p[3].addr.clone()));
    w.wait(20);
    let two = w.c().call(&w.p[1].addr, &Business::Expel(w.p[0].addr.clone()));
    ayes(&w, one, &[0, 1, 2]);
    ayes(&w, two, &[1, 2, 3]);
    assert_eq!(w.c().acting(&t), None); // four members: this could still take effect
    w.wait(NOTICE - 20);
    w.c().enact(&one);
    assert_eq!(w.c().acting(&t), Some(w.p[0].addr.clone()));
    w.wait(20);
    assert_eq!(w.c().try_enact(&two), Err(Ok(Error::LastMembers)));
}

/// Expelled, then seated by a newer vote. A second expulsion has nobody left to expel.
#[test]
fn a_second_expulsion_of_someone_already_gone_holds_nobody_back() {
    let t = symbol_short!("treasurer");
    for late in [false, true] {
        let w = world();
        w.env.mock_all_auths();
        let who = w.p[4].addr.clone();
        let expel = w.c().call(&w.p[1].addr, &Business::Expel(who.clone()));
        let elect = w.c().call(&w.p[1].addr, &Business::Elect(t.clone(), who.clone()));
        w.wait(10);
        let again = w.c().call(&w.p[1].addr, &Business::Expel(who.clone()));
        ayes(&w, expel, &[1, 2, 3]);
        ayes(&w, elect, &[1, 2, 3]);
        ayes(&w, again, if late { &[1, 2] } else { &[1, 2, 3] });
        w.wait(NOTICE - 10);
        w.c().enact(&expel);
        w.c().take_office(&elect);
        if late {
            ayes(&w, again, &[3]);
        }
        assert_eq!(w.c().acting(&t), Some(who));
        w.wait(10);
        assert_eq!(w.c().try_enact(&again), Err(Ok(Error::NotAMember)));
    }
}
