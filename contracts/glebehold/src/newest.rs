//! The newest decision wins. Found in review: an older motion, carried but
//! never used, could be put into effect after a newer one and undo it.
#![cfg(test)]
use super::test::*;
use super::*;

const TR: Symbol = symbol_short!("treasurer");
const CH: Symbol = symbol_short!("chair");

/// Call a motion and have three members carry it.
fn open(w: &World, b: Business) -> u32 {
    w.env.mock_all_auths();
    let id = w.c().call(&w.p[2].addr, &b);
    for v in 2..5 {
        w.c().vote(&w.p[v].addr, &id, &true);
    }
    id
}

/// Carry two motions, use the second, then try the first.
fn newer_then_older(w: &World, older: Business, newer: Business) {
    let old = open(w, older);
    w.wait(10);
    let new = open(w, newer);
    w.wait(NOTICE);
    w.c().enact(&new);
    assert_eq!(w.c().try_enact(&old), Err(Ok(Error::Superseded)));
}

fn limit(name: Symbol, most: i128) -> Business {
    Business::Mandate(Office { name, per_payment: most, per_period: most })
}

#[test]
fn an_older_limit_cannot_return() {
    let w = world();
    newer_then_older(&w, limit(TR, 5_000), limit(TR, 10));
    w.env.set_auths(&[]);
    assert!(!w.pay(5_000, &[&w.p[0]]));
    assert!(w.pay(10, &[&w.p[0]]));
}

#[test]
fn a_limit_for_one_office_does_not_block_another() {
    let w = world();
    let chair = open(&w, limit(CH, 7));
    let treasurer = open(&w, limit(TR, 10));
    w.wait(NOTICE);
    w.c().enact(&treasurer);
    w.c().enact(&chair);
    assert_eq!(w.c().offices().iter().find(|o| o.name == CH).unwrap().per_payment, 7);
}

#[test]
fn an_older_permit_cannot_undo_a_forbid_nor_the_reverse() {
    let w = world();
    newer_then_older(&w, Business::Permit(w.clinic.clone()), Business::Forbid(w.clinic.clone()));
    assert!(!w.c().is_permitted(&w.clinic));
    let w = world();
    newer_then_older(&w, Business::Forbid(w.clinic.clone()), Business::Permit(w.clinic.clone()));
    assert!(w.c().is_permitted(&w.clinic));
}

#[test]
fn a_spare_admission_cannot_bring_someone_back() {
    let w = world();
    let x = w.p[5].addr.clone();
    let first = open(&w, Business::Admit(x.clone()));
    let spare = open(&w, Business::Admit(x.clone()));
    w.wait(NOTICE);
    w.c().enact(&first);
    let out = open(&w, Business::Expel(x.clone()));
    w.c().vote(&w.p[1].addr, &out, &true); // there are six now, so it takes four
    w.wait(NOTICE);
    w.c().enact(&out);
    assert_eq!(w.c().try_enact(&spare), Err(Ok(Error::Superseded)));
    assert!(!w.c().is_member(&x));
    // A new vote can.
    let again = open(&w, Business::Admit(x.clone()));
    w.wait(NOTICE);
    w.c().enact(&again);
    assert!(w.c().is_member(&x));
}

#[test]
fn expelling_someone_empties_their_seat_and_only_theirs() {
    let w = world();
    let out = open(&w, Business::Expel(w.p[0].addr.clone()));
    w.wait(NOTICE);
    w.c().enact(&out);
    assert_eq!(w.c().seat(&TR), None);
    assert!(w.c().seat(&CH).is_some());
    w.env.set_auths(&[]);
    assert!(!w.pay(1, &[&w.p[0]]));
}

#[test]
fn an_election_older_than_an_expulsion_is_void() {
    let w = world();
    // Elected to a seat they do not hold yet, then expelled by a newer vote.
    let elected = open(&w, Business::Elect(CH, w.p[4].addr.clone()));
    w.wait(10);
    let out = open(&w, Business::Expel(w.p[4].addr.clone()));
    w.wait(NOTICE);
    w.c().enact(&out);
    assert_eq!(w.c().try_take_office(&elected), Err(Ok(Error::Superseded)));
}

#[test]
fn a_seat_given_by_a_newer_vote_survives_an_older_expulsion() {
    let w = world();
    let out = open(&w, Business::Expel(w.p[4].addr.clone()));
    w.wait(10);
    let elected = open(&w, Business::Elect(TR, w.p[4].addr.clone()));
    w.wait(NOTICE);
    w.c().take_office(&elected);
    w.c().enact(&out);
    assert!(!w.c().is_member(&w.p[4].addr));
    assert_eq!(w.c().seat(&TR).unwrap().holder, w.p[4].addr);
}

/// Members remove the treasurer and choose the next one at the same time. In
/// whichever order the two votes are used, the new treasurer gets the seat.
#[test]
fn an_expulsion_does_not_cancel_the_election_of_someone_else() {
    let w = world();
    let elected = open(&w, Business::Elect(TR, w.p[4].addr.clone()));
    w.wait(10);
    let out = open(&w, Business::Expel(w.p[0].addr.clone()));
    w.wait(NOTICE);
    w.c().enact(&out);
    assert_eq!(w.c().seat(&TR), None);
    w.c().take_office(&elected);
    assert_eq!(w.c().seat(&TR).unwrap().holder, w.p[4].addr);
}

#[test]
fn admitting_someone_does_not_cancel_their_election() {
    let w = world();
    let elected = open(&w, Business::Elect(TR, w.p[5].addr.clone()));
    w.wait(10);
    let admitted = open(&w, Business::Admit(w.p[5].addr.clone()));
    w.wait(NOTICE);
    w.c().enact(&admitted);
    w.c().take_office(&elected);
    assert_eq!(w.c().seat(&TR).unwrap().holder, w.p[5].addr);
}

/// Even where the rules ask for almost no turnout, one person decides nothing.
#[test]
fn one_vote_alone_never_carries() {
    let w = world();
    w.env.as_contract(&w.id, || {
        let mut r = rules(&w.env);
        r.quorum_bps = 1;
        w.env.storage().instance().set(&Key::Rules, &r);
    });
    w.env.mock_all_auths();
    let id = w.c().call(&w.p[2].addr, &Business::Vacate(CH));
    w.c().vote(&w.p[2].addr, &id, &true);
    w.wait(NOTICE);
    assert_eq!(w.c().try_enact(&id), Err(Ok(Error::NotCarried)));
    let id = w.c().call(&w.p[2].addr, &Business::Vacate(CH));
    for v in 2..4 {
        w.c().vote(&w.p[v].addr, &id, &true);
    }
    w.wait(NOTICE);
    w.c().enact(&id);
}

/// What RISK.md says about two officers: the joint limit, and on top of it what
/// each may send alone.
#[test]
fn joint_and_single_payments_are_counted_apart() {
    let w = world();
    let (a, b) = (&w.p[0], &w.p[1]);
    let r = w.c().rules();
    assert!(w.pay(r.joint_limit, &[a, b]));
    assert!(!w.pay(1, &[a, b]));
    assert!(w.pay(1, &[a]));
}
