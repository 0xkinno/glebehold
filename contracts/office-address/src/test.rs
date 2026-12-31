#![cfg(test)]
extern crate std;
use super::*;
use ed25519_dalek::{Signer, SigningKey};
use glebehold::{Business, Glebehold, GlebeholdClient, Office, Rules};
use sha2::{Digest, Sha256};
use soroban_sdk::testutils::storage::{Instance as _, Persistent as _};
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::xdr::{
    HashIdPreimage, HashIdPreimageSorobanAuthorizationWithAddress, InvokeContractArgs, Limits, ScAddress, ScVal,
    SorobanAddressCredentials, SorobanAddressCredentialsWithDelegates, SorobanAuthorizationEntry,
    SorobanAuthorizedFunction, SorobanAuthorizedInvocation, SorobanCredentials, SorobanDelegateSignature, StringM,
    VecM, WriteXdr,
};
use soroban_sdk::{vec, IntoVal, String, TryFromVal};

/// A person's own wallet, with a key checked for real.
#[contract]
struct Person;
#[contractimpl]
impl Person {
    pub fn __constructor(env: Env, key: BytesN<32>) {
        env.storage().instance().set(&0u32, &key);
    }
}
#[contractimpl]
impl CustomAccountInterface for Person {
    type Signature = BytesN<64>;
    type Error = Error;
    fn __check_auth(env: Env, p: Hash<32>, s: BytesN<64>, _c: Vec<Context>) -> Result<(), Error> {
        let k: BytesN<32> = env.storage().instance().get(&0u32).unwrap();
        env.crypto().ed25519_verify(&k, &p.to_bytes().into(), &s);
        Ok(())
    }
}

/// Somebody else's contract: a plain owner check, and no idea what an office is.
#[contract]
struct Shop;
#[contractimpl]
impl Shop {
    pub fn __constructor(env: Env, owner: Address) {
        env.storage().instance().set(&symbol_short!("owner"), &owner);
    }
    pub fn set_owner(env: Env, new: Address) {
        Self::owner(env.clone()).require_auth();
        env.storage().instance().set(&symbol_short!("owner"), &new);
    }
    pub fn owner(env: Env) -> Address {
        env.storage().instance().get(&symbol_short!("owner")).unwrap()
    }
    pub fn set_price(env: Env, price: u32) {
        Self::owner(env.clone()).require_auth();
        env.storage().instance().set(&symbol_short!("price"), &price);
    }
    pub fn price(env: Env) -> u32 {
        env.storage().instance().get(&symbol_short!("price")).unwrap_or(0)
    }
}

struct P {
    key: SigningKey,
    addr: Address,
}
struct W {
    env: Env,
    club: Address,
    token: Address,
    shop: Address,
    seat: Address,
    p: std::vec::Vec<P>,
    nonce: core::cell::Cell<i64>,
}
const T: Symbol = symbol_short!("treasurer");

fn world() -> W {
    let env = Env::default();
    env.ledger().set_timestamp(1_800_000_000);
    env.ledger().set_protocol_version(30);
    env.mock_all_auths();
    let p: std::vec::Vec<P> = (1..=6u8)
        .map(|n| {
            let key = SigningKey::from_bytes(&[n; 32]);
            P { addr: env.register(Person, (BytesN::from_array(&env, &key.verifying_key().to_bytes()),)), key }
        })
        .collect();
    let issuer = Address::generate(&env);
    let coin = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let token = env.register_stellar_asset_contract_v2(issuer).address();
    let rules = Rules {
        coin,
        notice: 60,
        window: 600,
        quorum_bps: 5_000,
        adjourned_notice: 300,
        term: 100_000,
        period: 1_000,
        joint_limit: 0,
    };
    let mut m = Vec::new(&env);
    for x in &p[..5] {
        m.push_back(x.addr.clone());
    }
    let offices = vec![&env, Office { name: T, per_payment: 0, per_period: 0 }];
    let club = env
        .register(Glebehold, (String::from_str(&env, "Club"), rules, offices, m, vec![&env, (T, p[0].addr.clone())]));
    let shop = env.register(Shop, (Address::generate(&env),));
    let locks = vec![
        &env,
        Lock { contract: token.clone(), call: symbol_short!("mint") },
        Lock { contract: shop.clone(), call: Symbol::new(&env, "set_price") },
    ];
    let seat = env.register(OfficeAddress, (club.clone(), T, locks));
    // The two owners hand their power to the office. This is all they ever do.
    StellarAssetClient::new(&env, &token).set_admin(&seat);
    let s = ShopClient::new(&env, &shop);
    s.set_owner(&seat);
    env.set_auths(&[]);
    W { env, club, token, shop, seat, p, nonce: core::cell::Cell::new(1) }
}

impl W {
    /// What a browser does: one entry for the office address, signed by people.
    fn entry(&self, contract: &Address, f: &str, args: &Vec<Val>, who: &[&P]) -> SorobanAuthorizationEntry {
        let inv = SorobanAuthorizedInvocation {
            function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
                contract_address: contract.clone().try_into().unwrap(),
                function_name: StringM::try_from(f).unwrap().into(),
                args: args
                    .iter()
                    .map(|v| ScVal::try_from_val(&self.env, &v).unwrap())
                    .collect::<std::vec::Vec<_>>()
                    .try_into()
                    .unwrap(),
            }),
            sub_invocations: VecM::default(),
        };
        let nonce = self.nonce.replace(self.nonce.get() + 1);
        let until = self.env.ledger().sequence() + 1_000;
        let address: ScAddress = self.seat.clone().try_into().unwrap();
        let pre = HashIdPreimage::SorobanAuthorizationWithAddress(HashIdPreimageSorobanAuthorizationWithAddress {
            network_id: self.env.ledger().network_id().to_array().into(),
            nonce,
            signature_expiration_ledger: until,
            invocation: inv.clone(),
            address: address.clone(),
        });
        let hash: [u8; 32] = Sha256::digest(pre.to_xdr(Limits::none()).unwrap()).into();
        let mut who: std::vec::Vec<&P> = who.to_vec();
        who.sort_by_key(|p| ScAddress::try_from(p.addr.clone()).unwrap());
        let delegates: std::vec::Vec<_> = who
            .iter()
            .map(|p| SorobanDelegateSignature {
                address: p.addr.clone().try_into().unwrap(),
                signature: ScVal::Bytes(p.key.sign(&hash).to_bytes().to_vec().try_into().unwrap()),
                nested_delegates: VecM::default(),
            })
            .collect();
        SorobanAuthorizationEntry {
            credentials: SorobanCredentials::AddressWithDelegates(SorobanAddressCredentialsWithDelegates {
                address_credentials: SorobanAddressCredentials {
                    address,
                    nonce,
                    signature_expiration_ledger: until,
                    signature: ScVal::Void,
                },
                delegates: delegates.try_into().unwrap(),
            }),
            root_invocation: inv,
        }
    }
    fn send(&self, contract: &Address, f: &str, args: &Vec<Val>, e: SorobanAuthorizationEntry) -> bool {
        self.env.set_auths(&[e]);
        let r =
            self.env.try_invoke_contract::<Val, soroban_sdk::Error>(contract, &Symbol::new(&self.env, f), args.clone());
        self.env.set_auths(&[]);
        matches!(r, Ok(Ok(_)))
    }
    fn act(&self, contract: &Address, f: &str, args: &Vec<Val>, who: &[&P]) -> bool {
        self.send(contract, f, args, self.entry(contract, f, args, who))
    }
    fn why(&self, e: Error) -> bool {
        let log = std::format!("{:?}", self.env.host().get_diagnostic_events().unwrap());
        log.contains(&std::format!("Contract({})", e as u32))
    }
    fn mint(&self, n: i128) -> Vec<Val> {
        (self.p[5].addr.clone(), n).into_val(&self.env)
    }
    fn vote(&self, b: Business) -> u32 {
        self.env.mock_all_auths();
        let c = GlebeholdClient::new(&self.env, &self.club);
        let m = c.call(&self.p[2].addr, &b);
        for v in 2..5 {
            c.vote(&self.p[v].addr, &m, &true);
        }
        self.env.set_auths(&[]);
        m
    }
    fn wait(&self) {
        self.env.ledger().with_mut(|l| l.timestamp += 61);
    }
    fn permit(&self, a: Address) {
        let m = self.vote(Business::Permit(a));
        self.wait();
        GlebeholdClient::new(&self.env, &self.club).enact(&m);
    }
    fn hand_over(&self) {
        let m = self.vote(Business::Elect(T, self.p[1].addr.clone()));
        self.wait();
        self.env.mock_all_auths();
        GlebeholdClient::new(&self.env, &self.club).take_office(&m);
        self.env.set_auths(&[]);
    }
}

#[test]
fn one_vote_moves_the_power_in_two_contracts_that_never_heard_of_it() {
    let w = world();
    let price: Vec<Val> = vec![&w.env, 7u32.into()];
    assert!(w.act(&w.token, "mint", &w.mint(5), &[&w.p[0]]));
    assert!(w.act(&w.shop, "set_price", &price, &[&w.p[0]]));
    assert!(!w.act(&w.token, "mint", &w.mint(5), &[&w.p[1]]));
    w.hand_over();
    let price: Vec<Val> = vec![&w.env, 9u32.into()];
    assert!(!w.act(&w.token, "mint", &w.mint(5), &[&w.p[0]]));
    assert!(w.why(Error::NotInOffice));
    assert!(!w.act(&w.shop, "set_price", &price, &[&w.p[0]]));
    assert!(w.act(&w.token, "mint", &w.mint(5), &[&w.p[1]]));
    assert!(w.act(&w.shop, "set_price", &price, &[&w.p[1]]));
    assert_eq!(TokenClient::new(&w.env, &w.token).balance(&w.p[5].addr), 10);
    assert_eq!(ShopClient::new(&w.env, &w.shop).price(), 9);
    // Neither contract was told anything.
    assert_eq!(StellarAssetClient::new(&w.env, &w.token).admin(), w.seat);
    assert_eq!(ShopClient::new(&w.env, &w.shop).owner(), w.seat);
}

#[test]
fn the_deciding_vote_stops_the_old_holder_before_the_notice_ends() {
    let w = world();
    w.vote(Business::Elect(T, w.p[1].addr.clone()));
    assert!(!w.act(&w.token, "mint", &w.mint(5), &[&w.p[0]]));
    assert!(w.why(Error::NotInOffice));
}

#[test]
fn a_mint_signed_in_office_fails_after_it() {
    let w = world();
    let early = w.entry(&w.token, "mint", &w.mint(5), &[&w.p[0]]);
    w.hand_over();
    assert!(!w.send(&w.token, "mint", &w.mint(5), early));
    assert!(w.why(Error::NotInOffice));
}

#[test]
fn the_holder_cannot_give_the_power_away() {
    let w = world();
    let me: Vec<Val> = vec![&w.env, w.p[0].addr.to_val()];
    assert!(!w.act(&w.token, "set_admin", &me, &[&w.p[0]]));
    assert!(w.why(Error::NeedsAVote));
    assert!(!w.act(&w.shop, "set_owner", &me, &[&w.p[0]]));
    assert!(w.why(Error::NeedsAVote));
}

#[test]
fn a_vote_allows_one_exact_call_once() {
    let w = world();
    let seat = OfficeAddressClient::new(&w.env, &w.seat);
    let f = Symbol::new(&w.env, "set_authorized");
    let (who, other) = (&w.p[4].addr, &w.p[3].addr);
    let args: Vec<Val> = (who.clone(), true).into_val(&w.env);
    let wrong: Vec<Val> = (other.clone(), true).into_val(&w.env);
    let first = seat.ballot(&w.token, &f, &args);
    w.permit(first.clone());
    assert!(!w.act(&w.token, "set_authorized", &wrong, &[&w.p[0]]));
    assert!(w.why(Error::NeedsAVote));
    assert!(!w.act(&w.token, "set_authorized", &args, &[&w.p[3]]));
    assert!(w.why(Error::NotInOffice));
    assert!(w.act(&w.token, "set_authorized", &args, &[&w.p[0]]));
    assert!(!w.act(&w.token, "set_authorized", &args, &[&w.p[0]]));
    assert!(w.why(Error::NeedsAVote));
    assert_ne!(seat.ballot(&w.token, &f, &args), first);
}

#[test]
fn members_can_take_the_power_back_by_vote() {
    let w = world();
    let me: Vec<Val> = vec![&w.env, w.p[2].addr.to_val()];
    let f = Symbol::new(&w.env, "set_admin");
    w.permit(OfficeAddressClient::new(&w.env, &w.seat).ballot(&w.token, &f, &me));
    assert!(w.act(&w.token, "set_admin", &me, &[&w.p[0]]));
    assert_eq!(StellarAssetClient::new(&w.env, &w.token).admin(), w.p[2].addr);
}

#[test]
fn nobody_two_people_and_a_forged_name_are_refused() {
    let w = world();
    assert!(!w.act(&w.token, "mint", &w.mint(5), &[]));
    assert!(w.why(Error::OneSigner));
    assert!(!w.act(&w.token, "mint", &w.mint(5), &[&w.p[0], &w.p[1]]));
    assert!(w.why(Error::OneSigner));
    let forged = P { key: w.p[4].key.clone(), addr: w.p[0].addr.clone() };
    assert!(!w.act(&w.token, "mint", &w.mint(5), &[&forged]));
    assert_eq!(TokenClient::new(&w.env, &w.token).balance(&w.p[5].addr), 0);
}

#[test]
fn an_empty_seat_stops_everyone() {
    let w = world();
    w.env.mock_all_auths();
    GlebeholdClient::new(&w.env, &w.club).resign(&T);
    w.env.set_auths(&[]);
    assert!(!w.act(&w.token, "mint", &w.mint(5), &[&w.p[0]]));
    assert!(w.why(Error::NotInOffice));
}

#[test]
fn members_can_read_what_a_ballot_stands_for() {
    let w = world();
    let seat = OfficeAddressClient::new(&w.env, &w.seat);
    let me: Vec<Val> = vec![&w.env, w.p[2].addr.to_val()];
    let f = Symbol::new(&w.env, "set_admin");
    assert!(seat.asked(&seat.ballot(&w.token, &f, &me)).is_none());
    let b = seat.ask(&w.token, &f, &me);
    let a = seat.asked(&b).unwrap();
    assert_eq!((a.contract, a.call, a.args.len()), (w.token.clone(), f, 1));
    assert_eq!(Address::try_from_val(&w.env, &a.args.get_unchecked(0)).unwrap(), w.p[2].addr);
    // Asking allows nothing.
    assert!(!w.act(&w.token, "set_admin", &me, &[&w.p[0]]));
    assert!(w.why(Error::NeedsAVote));
}

#[test]
fn a_list_that_is_too_long_is_refused() {
    let w = world();
    let mut locks = Vec::new(&w.env);
    for _ in 0..20 {
        locks.push_back(Lock { contract: w.token.clone(), call: symbol_short!("mint") });
    }
    let made = w.env.register(OfficeAddress, (w.club.clone(), T, locks.clone()));
    let c = OfficeAddressClient::new(&w.env, &made);
    assert_eq!((c.body(), c.office(), c.locks().len()), (w.club.clone(), T, 20));
    locks.push_back(Lock { contract: w.token.clone(), call: symbol_short!("mint") });
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        w.env.register(OfficeAddress, (w.club.clone(), T, locks))
    }));
    assert!(r.is_err());
}

#[test]
fn the_same_name_on_another_contract_is_not_on_the_list() {
    let w = world();
    let other = w.env.register_stellar_asset_contract_v2(w.seat.clone()).address();
    assert!(!w.act(&other, "mint", &w.mint(5), &[&w.p[0]]));
    assert!(w.why(Error::NeedsAVote));
}

#[test]
fn a_ballot_stands_for_one_contract_one_function_and_one_list_of_values() {
    let w = world();
    let seat = OfficeAddressClient::new(&w.env, &w.seat);
    let (f, g) = (Symbol::new(&w.env, "set_admin"), Symbol::new(&w.env, "set_owner"));
    let me: Vec<Val> = vec![&w.env, w.p[2].addr.to_val()];
    let you: Vec<Val> = vec![&w.env, w.p[3].addr.to_val()];
    let b = seat.ballot(&w.token, &f, &me);
    assert_ne!(b, seat.ballot(&w.shop, &f, &me));
    assert_ne!(b, seat.ballot(&w.token, &g, &me));
    assert_ne!(b, seat.ballot(&w.token, &f, &you));
}

#[test]
fn records_with_less_than_a_month_left_are_kept_four_more() {
    let w = world();
    let seat = OfficeAddressClient::new(&w.env, &w.seat);
    let f = Symbol::new(&w.env, "set_authorized");
    let args: Vec<Val> = (w.p[4].addr.clone(), true).into_val(&w.env);
    // New entries start with twenty days, and so does the address itself.
    w.env.ledger().with_mut(|l| l.min_persistent_entry_ttl = 20 * DAY);
    w.env.deployer().extend_ttl_for_contract_instance(w.seat.clone(), 20 * DAY, 20 * DAY);
    let ballot = seat.ask(&w.token, &f, &args);
    w.permit(ballot.clone());
    assert!(w.act(&w.token, "set_authorized", &args, &[&w.p[0]]));
    let print = fingerprint(&w.env, &w.token, &f, &args);
    w.env.as_contract(&w.seat, || {
        let store = w.env.storage();
        assert!(store.persistent().get_ttl(&ballot) > 119 * DAY);
        assert!(store.persistent().get_ttl(&print) > 119 * DAY);
        assert!(store.instance().get_ttl() > 119 * DAY);
    });
}
