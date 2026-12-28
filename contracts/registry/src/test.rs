#![cfg(test)]
extern crate std;
use super::*;
use glebehold::{GlebeholdClient, Office, Rules};
use soroban_sdk::{symbol_short, testutils::Address as _, vec, IntoVal, String, Symbol};

/// The built wasm, so this tests the code that is deployed. Run
/// `stellar contract build` first.
fn body_wasm(env: &Env) -> BytesN<32> {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../target/wasm32v1-none/release/glebehold.wasm");
    let code = std::fs::read(path).expect("run `stellar contract build` first");
    env.deployer().upload_contract_wasm(Bytes::from_slice(env, &code))
}

fn setup() -> (Env, RegistryClient<'static>, Vec<Val>) {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_800_000_000);
    let wasm = body_wasm(&env);
    let id = env.register(Registry, (wasm,));
    let rules = Rules {
        coin: Address::generate(&env),
        notice: 30,
        window: 60,
        adjourned_notice: 40,
        quorum_bps: 5_000,
        term: 1_000,
        period: 100,
        joint_limit: 10,
    };
    let offices = vec![&env, Office { name: symbol_short!("treasurer"), per_payment: 1, per_period: 5 }];
    let members = vec![&env, Address::generate(&env), Address::generate(&env), Address::generate(&env)];
    let first: Vec<(Symbol, Address)> = vec![&env, (symbol_short!("treasurer"), members.get_unchecked(0))];
    let args = (String::from_str(&env, "Club"), rules, offices, members, first).into_val(&env);
    (env.clone(), RegistryClient::new(&env, &id), args)
}
use soroban_sdk::testutils::Ledger;

#[test]
fn it_founds_a_working_body_at_the_address_it_announced() {
    let (env, r, args) = setup();
    let (founder, salt) = (Address::generate(&env), BytesN::from_array(&env, &[1; 32]));
    let promised = r.address_of(&founder, &salt);
    let body = r.found(&founder, &args, &salt);
    assert_eq!(body, promised);
    assert!(r.is_glebehold(&body));
    assert!(!r.is_glebehold(&founder));
    assert_eq!(GlebeholdClient::new(&env, &body).roll(), 3);
    assert_eq!(r.list(&0, &10), vec![&env, body]);
}

#[test]
fn nobody_can_take_another_founders_address() {
    let (env, r, args) = setup();
    let salt = BytesN::from_array(&env, &[1; 32]);
    let (a, b) = (Address::generate(&env), Address::generate(&env));
    assert_ne!(r.address_of(&a, &salt), r.address_of(&b, &salt));
    r.found(&b, &args, &salt);
    r.found(&a, &args, &salt);
    assert!(r.try_found(&a, &args, &salt).is_err()); // never twice in one place
    env.set_auths(&[]);
    assert!(r.try_found(&a, &args, &BytesN::from_array(&env, &[2; 32])).is_err());
    assert_eq!(r.count(), 2);
}

#[test]
fn a_body_that_refuses_its_rules_is_not_listed() {
    let (env, r, _) = setup();
    let bad: Vec<Val> = vec![&env, 1u32.into_val(&env)];
    assert!(r.try_found(&Address::generate(&env), &bad, &BytesN::from_array(&env, &[1; 32])).is_err());
    assert_eq!(r.count(), 0);
}

#[test]
fn the_list_reads_in_pages() {
    let (env, r, args) = setup();
    let f = Address::generate(&env);
    for n in 0..5 {
        r.found(&f, &args, &BytesN::from_array(&env, &[n; 32]));
    }
    assert_eq!(r.list(&1, &2).len(), 2);
    assert_eq!(r.list(&5, &50).len(), 1);
    assert_eq!(r.list(&6, &50).len(), 0);
    assert_eq!(r.try_list(&1, &101), Err(Ok(Error::TooMany)));
}

/// Every body shares one code entry. No founder and no payment may be billed for it.
#[test]
fn using_a_body_never_renews_the_shared_code() {
    use soroban_sdk::testutils::{storage::Instance as _, Deployer as _};
    let (env, r, args) = setup();
    let salt = BytesN::from_array(&env, &[1; 32]);
    let body = r.found(&Address::generate(&env), &args, &salt);
    let code = |b: &Address| env.deployer().get_contract_code_ttl(b);
    let before = code(&body);
    GlebeholdClient::new(&env, &body).extend();
    assert_eq!(code(&body), before);
    let own = env.as_contract(&body, || env.storage().instance().get_ttl());
    assert!(own > before);
}
