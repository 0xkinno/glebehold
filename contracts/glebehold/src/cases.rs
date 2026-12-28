//! Two published cases replayed with the people the sources describe, to see
//! what a vote does and what the quorum has to allow for. Both are coded "would
//! not help", because the bank in each had a second objection. See data/cases.json and docs/FINDINGS.md.
#![cfg(test)]
use super::test::*;
use super::*;
use soroban_sdk::testutils::Address as _;

const TR: Symbol = symbol_short!("treasurer");

struct Body {
    w: World,
    id: Address,
    people: std::vec::Vec<Address>,
}
extern crate std;

/// A body of `n` people where the first one is the only officer.
fn body(n: usize, quorum_bps: u32) -> Body {
    let w = world();
    let mut rules = w.c().rules();
    rules.quorum_bps = quorum_bps;
    let people: std::vec::Vec<Address> = (0..n).map(|_| Address::generate(&w.env)).collect();
    let mut m = Vec::new(&w.env);
    for p in &people {
        m.push_back(p.clone());
    }
    let offices = vec![&w.env, Office { name: TR, per_payment: 100, per_period: 250 }];
    let first = vec![&w.env, (TR, people[0].clone())];
    let id = w.env.register(Glebehold, (String::from_str(&w.env, "Case"), rules, offices, m, first));
    w.env.mock_all_auths();
    Body { w, id, people }
}

impl Body {
    /// `alive` call and vote; the seat goes to the last of them.
    fn replace_the_officer(&self, alive: &[usize]) -> bool {
        let c = GlebeholdClient::new(&self.w.env, &self.id);
        let new = self.people[*alive.last().unwrap()].clone();
        let id = c.call(&self.people[alive[0]], &Business::Elect(TR, new.clone()));
        for a in alive {
            c.vote(&self.people[*a], &id, &true);
        }
        self.w.wait(NOTICE);
        c.try_take_office(&id).is_ok() && c.seat(&TR).unwrap().holder == new
    }
}

/// William Ashwin's Charity, 2024: the one person who dealt with the bank had
/// died. The source gives no number of trustees, so this uses the fewest a body
/// may have, three.
#[test]
fn the_living_can_replace_the_only_person_who_dealt_with_the_bank() {
    assert!(body(3, 5_000).replace_the_officer(&[1, 2]));
}

/// DRN-4309758: of four signatories three had died and one was too ill to act.
/// Other trustees were alive; the source does not say how many. With three:
#[test]
fn three_deaths_and_an_illness_depend_on_the_quorum() {
    // 3 of 7 is 42%. A club that asked for half would still be stuck ...
    assert!(!body(7, 5_000).replace_the_officer(&[4, 5, 6]));
    // ... and one that asked for a third would not.
    assert!(body(7, 3_400).replace_the_officer(&[4, 5, 6]));
}
