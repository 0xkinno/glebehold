#![cfg(test)]
use super::*;
use glebehold::{Business, Glebehold, GlebeholdClient, Office, Rules};
use soroban_sdk::testutils::{
    storage::{Instance as _, Persistent as _},
    Address as _, Ledger, MockAuth, MockAuthInvoke,
};
use soroban_sdk::{symbol_short, vec, IntoVal};

struct W {
    env: Env,
    club: Address,
    desk: Address,
    coin: Address,
    donor: Address,
    p: [Address; 5],
    id: u32,
}

fn world() -> W {
    let env = Env::default();
    env.ledger().set_timestamp(1_800_000_000);
    env.mock_all_auths();
    let coin = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let p: [Address; 5] = core::array::from_fn(|_| Address::generate(&env));
    let t = symbol_short!("treasurer");
    let rules = Rules {
        coin: coin.clone(),
        notice: 60,
        window: 600,
        quorum_bps: 5_000,
        adjourned_notice: 300,
        term: 10_000,
        period: 1_000,
        joint_limit: 0,
    };
    let offices = vec![&env, Office { name: t.clone(), per_payment: 0, per_period: 0 }];
    let mut m = vec![&env];
    for x in p.iter() {
        m.push_back(x.clone());
    }
    let club = env.register(
        Glebehold,
        (soroban_sdk::String::from_str(&env, "Club"), rules, offices, m, vec![&env, (t.clone(), p[0].clone())]),
    );
    let desk = env.register(GrantDesk, ());
    let donor = Address::generate(&env);
    token::StellarAssetClient::new(&env, &coin).mint(&donor, &1_000);
    let id = GrantDeskClient::new(&env, &desk).give(&donor, &coin, &club, &t, &1_000, &1_800_005_000);
    env.set_auths(&[]);
    W { env, club, desk, coin, donor, p, id }
}

impl W {
    /// Only `who` signs, and only for this draw.
    fn draw(&self, who: &Address, amount: i128) -> bool {
        self.env.mock_auths(&[MockAuth {
            address: who,
            invoke: &MockAuthInvoke {
                contract: &self.desk,
                fn_name: "draw",
                args: (self.id, amount).into_val(&self.env),
                sub_invokes: &[],
            },
        }]);
        let ok = GrantDeskClient::new(&self.env, &self.desk).try_draw(&self.id, &amount).is_ok();
        self.env.set_auths(&[]);
        ok
    }
    fn vote_in(&self, who: &Address) -> u32 {
        self.env.mock_all_auths();
        let c = GlebeholdClient::new(&self.env, &self.club);
        let m = c.call(&self.p[2], &Business::Elect(symbol_short!("treasurer"), who.clone()));
        for v in 2..5 {
            c.vote(&self.p[v], &m, &true);
        }
        self.env.set_auths(&[]);
        m
    }
}

#[test]
fn another_contract_follows_the_office_without_being_told() {
    let w = world();
    assert!(w.draw(&w.p[0], 100));
    assert!(!w.draw(&w.p[3], 100));
    let m = w.vote_in(&w.p[3]);
    assert!(!w.draw(&w.p[0], 100)); // lost the vote: refused here too, at once
    w.env.ledger().set_timestamp(1_800_000_060);
    w.env.mock_all_auths();
    GlebeholdClient::new(&w.env, &w.club).take_office(&m);
    w.env.set_auths(&[]);
    assert!(!w.draw(&w.p[0], 100));
    assert!(w.draw(&w.p[3], 100));
    assert_eq!(token::TokenClient::new(&w.env, &w.coin).balance(&w.club), 200);
}

#[test]
fn an_ended_term_draws_nothing_and_the_donor_can_take_it_back() {
    let w = world();
    w.env.ledger().set_timestamp(1_800_010_000);
    assert!(!w.draw(&w.p[0], 1));
    w.env.mock_all_auths();
    assert_eq!(GrantDeskClient::new(&w.env, &w.desk).take_back(&w.id), 1_000);
}

#[test]
fn only_what_is_left_can_be_drawn_and_only_the_donor_can_take_it_back() {
    let w = world();
    assert!(!w.draw(&w.p[0], 0));
    assert!(!w.draw(&w.p[0], -1));
    assert!(!w.draw(&w.p[0], 1_001));
    assert!(w.draw(&w.p[0], 1_000));
    assert!(!w.draw(&w.p[0], 1));
    let desk = GrantDeskClient::new(&w.env, &w.desk);
    assert_eq!(desk.grant(&w.id).left, 0);
    assert!(desk.try_grant(&9).is_err());
    w.env.mock_all_auths();
    assert_eq!(desk.try_take_back(&w.id), Err(Ok(Error::TooSoon)));
    assert!(desk.try_give(&w.donor, &w.coin, &w.club, &symbol_short!("treasurer"), &0, &0).is_err());
    w.env.ledger().set_timestamp(1_800_005_000);
    assert_eq!(desk.take_back(&w.id), 0);
    w.env.set_auths(&[]);
    assert!(desk.try_take_back(&w.id).is_err());
}

#[test]
fn an_empty_seat_gives_its_own_reason() {
    let w = world();
    w.vote_in(&w.p[3]);
    w.env.mock_all_auths();
    let r = GrantDeskClient::new(&w.env, &w.desk).try_draw(&w.id, &1);
    assert_eq!(r, Err(Err(soroban_sdk::Error::from_contract_error(7_100).try_into().unwrap())));
}

#[test]
fn each_grant_is_its_own_and_returns_to_its_donor() {
    let w = world();
    w.env.mock_all_auths();
    let desk = GrantDeskClient::new(&w.env, &w.desk);
    let coin = token::TokenClient::new(&w.env, &w.coin);
    token::StellarAssetClient::new(&w.env, &w.coin).mint(&w.donor, &50);
    let t = symbol_short!("treasurer");
    let next = desk.give(&w.donor, &w.coin, &w.club, &t, &50, &1_800_000_000);
    assert_eq!((w.id, next), (1, 2));
    assert_eq!(coin.balance(&w.donor), 0);
    assert_eq!(desk.take_back(&next), 50);
    assert_eq!(coin.balance(&w.donor), 50);
    assert_eq!(desk.take_back(&next), 0); // nothing the second time
    assert_eq!((coin.balance(&w.donor), desk.grant(&w.id).left), (50, 1_000));
}

#[test]
fn a_draw_renews_the_grant_and_the_desk() {
    const DAY: u32 = 17_280;
    let w = world();
    w.env.ledger().with_mut(|l| l.max_entry_ttl = 180 * DAY);
    let left = |w: &W| {
        w.env.as_contract(&w.desk, || {
            (w.env.storage().persistent().get_ttl(&Key::Grant(w.id)), w.env.storage().instance().get_ttl())
        })
    };
    assert!(w.draw(&w.p[0], 1));
    assert_eq!(left(&w), (120 * DAY, 120 * DAY));
    // Thirty days or more left: nothing to renew. Fewer: back to 120.
    w.env.ledger().with_mut(|l| l.sequence_number += 89 * DAY);
    assert!(w.draw(&w.p[0], 1));
    assert_eq!(left(&w), (31 * DAY, 31 * DAY));
    w.env.ledger().with_mut(|l| l.sequence_number += 2 * DAY);
    assert!(w.draw(&w.p[0], 1));
    assert_eq!(left(&w), (120 * DAY, 120 * DAY));
}
