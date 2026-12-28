#![cfg(test)]
extern crate std;
use super::*;
use ed25519_dalek::{Signer, SigningKey};
use sha2::{Digest, Sha256};
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::xdr::{
    HashIdPreimage, HashIdPreimageSorobanAuthorizationWithAddress, InvokeContractArgs, Limits, ScAddress, ScVal,
    SorobanAddressCredentials, SorobanAddressCredentialsWithDelegates, SorobanAuthorizationEntry,
    SorobanAuthorizedFunction, SorobanAuthorizedInvocation, SorobanCredentials, SorobanDelegateSignature, StringM,
    VecM, WriteXdr,
};
use soroban_sdk::{contract, contractimpl, BytesN};
pub use soroban_sdk::{vec, IntoVal};
use std::vec::Vec as Std;

/// A person's own wallet: one ed25519 key, checked for real.
#[contract]
pub struct Person;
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

#[derive(Clone)]
pub struct P {
    pub key: SigningKey,
    pub addr: Address,
}
pub struct Node<'a> {
    pub who: &'a P,
    pub nested: Std<Node<'a>>,
    pub body: Option<Address>,
}

pub struct World {
    pub env: Env,
    pub id: Address,
    pub coin: Address,
    pub p: Std<P>,
    pub clinic: Address,
    pub nonce: core::cell::Cell<i64>,
}

pub const T0: u64 = 1_800_000_000;
pub const NOTICE: u64 = 60;
pub const TERM: u64 = 10_000;

pub fn person(env: &Env, n: u8) -> P {
    let key = SigningKey::from_bytes(&[n; 32]);
    let pk = BytesN::from_array(env, &key.verifying_key().to_bytes());
    P { addr: env.register(Person, (pk,)), key }
}

pub fn found(env: &Env, coin: &Address, p: &[P], treasurer: &Address, chair: &Address) -> Address {
    let rules = Rules {
        coin: coin.clone(),
        notice: NOTICE,
        window: 600,
        adjourned_notice: 300,
        quorum_bps: 5_000,
        term: TERM,
        period: 1_000,
        joint_limit: 1_000,
    };
    let offices = vec![
        env,
        Office { name: symbol_short!("treasurer"), per_payment: 100, per_period: 250 },
        Office { name: symbol_short!("chair"), per_payment: 0, per_period: 0 },
    ];
    let mut m = Vec::new(env);
    for x in p {
        m.push_back(x.addr.clone());
    }
    let first = vec![env, (symbol_short!("treasurer"), treasurer.clone()), (symbol_short!("chair"), chair.clone())];
    let args = (String::from_str(env, "Club"), rules, offices, m, first);
    // Deployed from one upload, as on the network, so every body has the same code hash.
    let code = env.upload_at(BytesN::from_array(env, &[7; 32]), Glebehold);
    let from = env.deployer().with_address(Address::generate(env), BytesN::from_array(env, &[1; 32]));
    env.mock_all_auths();
    let id = from.deploy_v2(code, args);
    env.set_auths(&[]);
    id
}

/// p[0] treasurer, p[1] chair, p[2] to p[4] members, p[5] a stranger.
pub fn world() -> World {
    world_in(Env::default())
}
pub fn world_in(env: Env) -> World {
    env.ledger().set_timestamp(T0);
    env.ledger().set_protocol_version(30);
    let coin = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let p: Std<P> = (1..=6).map(|n| person(&env, n)).collect();
    let id = found(&env, &coin, &p[..5], &p[0].addr, &p[1].addr);
    env.mock_all_auths();
    StellarAssetClient::new(&env, &coin).mint(&id, &10_000);
    env.set_auths(&[]);
    let clinic = env.register(Person, (BytesN::from_array(&env, &[9; 32]),));
    World { env, id, coin, p, clinic, nonce: core::cell::Cell::new(1) }
}

impl World {
    pub fn c(&self) -> GlebeholdClient<'_> {
        GlebeholdClient::new(&self.env, &self.id)
    }
    pub fn bal(&self, a: &Address) -> i128 {
        TokenClient::new(&self.env, &self.coin).balance(a)
    }
    pub fn invocation(&self, contract: &Address, f: &str, args: Vec<Val>) -> SorobanAuthorizedInvocation {
        SorobanAuthorizedInvocation {
            function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
                contract_address: contract.clone().try_into().unwrap(),
                function_name: StringM::try_from(f).unwrap().into(),
                args: args
                    .iter()
                    .map(|v| ScVal::try_from_val(&self.env, &v).unwrap())
                    .collect::<Std<_>>()
                    .try_into()
                    .unwrap(),
            }),
            sub_invocations: VecM::default(),
        }
    }
    /// What a wallet does: hash the preimage that names the body, sign it.
    pub fn entry(
        &self,
        body: &Address,
        inv: SorobanAuthorizedInvocation,
        signers: Std<Node>,
    ) -> SorobanAuthorizationEntry {
        let nonce = self.nonce.replace(self.nonce.get() + 1);
        let address: ScAddress = body.clone().try_into().unwrap();
        let pre = HashIdPreimage::SorobanAuthorizationWithAddress(HashIdPreimageSorobanAuthorizationWithAddress {
            network_id: self.env.ledger().network_id().to_array().into(),
            nonce,
            signature_expiration_ledger: self.env.ledger().sequence() + 100,
            invocation: inv.clone(),
            address: address.clone(),
        });
        let hash: [u8; 32] = Sha256::digest(pre.to_xdr(Limits::none()).unwrap()).into();
        SorobanAuthorizationEntry {
            credentials: SorobanCredentials::AddressWithDelegates(SorobanAddressCredentialsWithDelegates {
                address_credentials: SorobanAddressCredentials {
                    address,
                    nonce,
                    signature_expiration_ledger: self.env.ledger().sequence() + 100,
                    signature: ScVal::Void,
                },
                delegates: nodes(&hash, signers),
            }),
            root_invocation: inv,
        }
    }
    pub fn pay_args(&self, amount: i128) -> Vec<Val> {
        (self.id.clone(), self.clinic.clone(), amount).into_val(&self.env)
    }
    pub fn signed(&self, amount: i128, who: &[&P]) -> SorobanAuthorizationEntry {
        self.entry(
            &self.id,
            self.invocation(&self.coin, "transfer", self.pay_args(amount)),
            who.iter().map(|w| solo(w)).collect(),
        )
    }
    pub fn send(&self, amount: i128, e: SorobanAuthorizationEntry) -> bool {
        self.env.set_auths(&[e]);
        let ok = TokenClient::new(&self.env, &self.coin).try_transfer(&self.id, &self.clinic, &amount).is_ok();
        self.env.set_auths(&[]);
        ok
    }
    pub fn pay(&self, amount: i128, who: &[&P]) -> bool {
        self.send(amount, self.signed(amount, who))
    }
    /// The account's own reason, read from the host's diagnostic events.
    pub fn why(&self, e: Error) -> bool {
        let log = std::format!("{:?}", self.env.host().get_diagnostic_events().unwrap());
        log.contains(&std::format!("Contract({})", e as u32))
    }
    pub fn refused(&self, amount: i128, who: &[&P], e: Error) {
        let before = self.bal(&self.id);
        assert!(!self.pay(amount, who));
        assert!(self.why(e), "wanted {e:?}");
        assert_eq!(self.bal(&self.id), before);
    }
    pub fn wait(&self, s: u64) {
        self.env.ledger().set_timestamp(self.env.ledger().timestamp() + s);
    }
    pub fn carry(&self, b: Business, voters: &[usize]) -> u32 {
        self.env.mock_all_auths();
        let id = self.c().call(&self.p[2].addr, &b);
        for v in voters {
            self.c().vote(&self.p[*v].addr, &id, &true);
        }
        self.wait(NOTICE);
        id
    }
    pub fn elect(&self, who: &P) {
        let id = self.carry(Business::Elect(symbol_short!("treasurer"), who.addr.clone()), &[2, 3, 4]);
        self.c().take_office(&id);
        self.env.set_auths(&[]);
    }
}

pub fn solo<'a>(who: &'a P) -> Node<'a> {
    Node { who, nested: Std::new(), body: None }
}
pub fn nodes(hash: &[u8; 32], list: Std<Node>) -> VecM<SorobanDelegateSignature> {
    let mut v: Std<SorobanDelegateSignature> = list
        .into_iter()
        .map(|n| SorobanDelegateSignature {
            address: n.body.clone().unwrap_or(n.who.addr.clone()).try_into().unwrap(),
            signature: if n.body.is_some() {
                ScVal::Void
            } else {
                ScVal::Bytes(n.who.key.sign(hash).to_bytes().to_vec().try_into().unwrap())
            },
            nested_delegates: nodes(hash, n.nested),
        })
        .collect();
    v.sort_by(|a, b| a.address.cmp(&b.address));
    v.try_into().unwrap()
}

#[test]
fn the_treasurer_pays_a_bill_alone() {
    let w = world();
    assert!(w.pay(100, &[&w.p[0]]));
    assert_eq!(w.bal(&w.clinic), 100);
}

#[test]
fn the_office_moves_and_the_old_key_is_worth_nothing() {
    let w = world();
    w.elect(&w.p[3]); // the last treasurer signed nothing
    w.refused(1, &[&w.p[0]], Error::NotInOffice);
    assert!(w.pay(100, &[&w.p[3]]));
}

#[test]
fn a_payment_signed_before_the_vote_dies_with_the_office() {
    let w = world();
    let early = w.signed(50, &[&w.p[0]]);
    w.elect(&w.p[3]);
    assert!(!w.send(50, early));
    assert!(w.why(Error::NotInOffice));
}

#[test]
fn a_term_ends_by_itself_and_members_can_still_act() {
    let w = world();
    w.wait(TERM);
    w.refused(1, &[&w.p[0]], Error::NotInOffice);
    w.elect(&w.p[4]);
    assert!(w.pay(10, &[&w.p[4]]));
}

#[test]
fn strangers_forgers_and_nobody_are_refused() {
    let w = world();
    w.refused(1, &[&w.p[5]], Error::NotInOffice);
    w.refused(1, &[], Error::NobodySigned);
    let forger = P { key: w.p[5].key.clone(), addr: w.p[0].addr.clone() };
    assert!(!w.pay(1, &[&forger]));
    assert_eq!(w.bal(&w.clinic), 0);
}

#[test]
fn mandates_hold_at_the_exact_limit() {
    let w = world();
    w.refused(101, &[&w.p[0]], Error::OverMandate);
    assert!(w.pay(100, &[&w.p[0]]) && w.pay(100, &[&w.p[0]]) && w.pay(50, &[&w.p[0]]));
    w.refused(1, &[&w.p[0]], Error::OverMandate);
    w.wait(1_000);
    assert!(w.pay(1, &[&w.p[0]]));
}

#[test]
fn two_officers_go_further_and_a_stripped_name_does_not() {
    let w = world();
    // Whoever submits the transaction can drop a co-signer: the list of
    // delegates is not part of the signed payload.
    let mut e = w.signed(900, &[&w.p[0], &w.p[1]]);
    let SorobanCredentials::AddressWithDelegates(c) = &mut e.credentials else { panic!() };
    let keep: Std<_> = c.delegates.iter().take(1).cloned().collect();
    c.delegates = keep.try_into().unwrap();
    assert!(!w.send(900, e));
    assert!(w.pay(900, &[&w.p[0], &w.p[1]]));
    w.refused(101, &[&w.p[0], &w.p[1]], Error::OverJointLimit);
}

#[test]
fn no_power_that_outlives_the_office() {
    let w = world();
    let args: Vec<Val> = (w.id.clone(), w.p[0].addr.clone(), 100i128, 99u32).into_val(&w.env);
    let e = w.entry(&w.id, w.invocation(&w.coin, "approve", args), std::vec![solo(&w.p[0]), solo(&w.p[1])]);
    w.env.set_auths(&[e]);
    assert!(TokenClient::new(&w.env, &w.coin).try_approve(&w.id, &w.p[0].addr, &100, &99).is_err());
    assert!(w.why(Error::StandingPower));
}

#[test]
fn a_vote_needs_notice_quorum_a_majority_and_acceptance() {
    let w = world();
    let elect = Business::Elect(symbol_short!("treasurer"), w.p[3].addr.clone());
    w.env.mock_all_auths();
    let id = w.c().call(&w.p[2].addr, &elect);
    for v in 2..5 {
        w.c().vote(&w.p[v].addr, &id, &true);
    }
    assert_eq!(w.c().try_vote(&w.p[2].addr, &id, &true), Err(Ok(Error::AlreadyVoted)));
    assert_eq!(w.c().try_vote(&w.p[5].addr, &id, &true), Err(Ok(Error::NotAMember)));
    assert_eq!(w.c().try_take_office(&id), Err(Ok(Error::NoticeRunning)));
    w.wait(NOTICE);
    assert_eq!(w.c().try_enact(&id), Err(Ok(Error::NeedsAcceptance)));
    w.env.set_auths(&[]);
    assert!(w.c().try_take_office(&id).is_err()); // nobody can be seated unasked
    let thin = w.carry(elect, &[2, 3]); // two of five is under half
    assert_eq!(w.c().try_take_office(&thin), Err(Ok(Error::NotCarried)));
}

#[test]
fn someone_admitted_late_cannot_swing_a_vote() {
    let w = world();
    w.env.mock_all_auths();
    let admit = w.c().call(&w.p[2].addr, &Business::Admit(w.p[5].addr.clone()));
    for v in 2..5 {
        w.c().vote(&w.p[v].addr, &admit, &true);
    }
    w.wait(NOTICE - 1);
    let next = w.c().call(&w.p[2].addr, &Business::Vacate(symbol_short!("chair")));
    w.wait(1);
    w.c().enact(&admit);
    assert_eq!(w.c().roll(), 6);
    assert_eq!(w.c().try_vote(&w.p[5].addr, &next, &true), Err(Ok(Error::JoinedTooLate)));
}

#[test]
fn a_body_can_hold_office_in_another_body() {
    // The branch is treasurer of the federation. The branch's own treasurer
    // signs once; the network checks both levels from one entry.
    let w = world();
    let branch = found(&w.env, &w.coin, &w.p[..5], &w.p[4].addr, &w.p[3].addr);
    w.elect(&P { key: w.p[0].key.clone(), addr: branch.clone() });
    let sign = |amount: i128| {
        w.entry(
            &w.id,
            w.invocation(&w.coin, "transfer", w.pay_args(amount)),
            std::vec![Node { who: &w.p[4], body: Some(branch.clone()), nested: std::vec![solo(&w.p[4])] }],
        )
    };
    assert!(!w.send(100, sign(100))); // the branch's members have not agreed yet
    w.env.mock_all_auths();
    let b = GlebeholdClient::new(&w.env, &branch);
    let id = b.call(&w.p[2].addr, &Business::Permit(w.id.clone()));
    for v in 2..5 {
        b.vote(&w.p[v].addr, &id, &true);
    }
    w.wait(NOTICE);
    b.enact(&id);
    w.env.set_auths(&[]);
    assert!(w.send(100, sign(100)));
    // The federation's money never touched the branch's own mandate.
    let used: Option<Spent> =
        w.env.as_contract(&branch, || w.env.storage().persistent().get(&Key::Used(symbol_short!("treasurer"))));
    assert!(used.is_none());
}

#[test]
fn members_can_spend_with_every_seat_empty() {
    let w = world();
    w.wait(TERM);
    let id = w.carry(Business::Spend(w.clinic.clone(), 5_000), &[2, 3, 4]);
    w.env.set_auths(&[]);
    w.c().enact(&id);
    assert_eq!(w.bal(&w.clinic), 5_000);
    assert_eq!(w.c().try_enact(&id), Err(Ok(Error::Closed)));
}

#[test]
fn an_old_unused_election_cannot_unseat_a_newer_one() {
    let w = world();
    let t = symbol_short!("treasurer");
    let old = w.carry(Business::Elect(t.clone(), w.p[2].addr.clone()), &[2, 3, 4]);
    w.elect(&w.p[3]);
    w.env.mock_all_auths();
    assert_eq!(w.c().try_take_office(&old), Err(Ok(Error::Superseded)));
    assert_eq!(w.c().seat(&t).unwrap().holder, w.p[3].addr);
}

#[contract]
pub struct Asks;
#[contractimpl]
impl Asks {
    pub fn ask(who: Address) {
        who.require_auth();
    }
}

#[test]
fn an_unknown_contract_is_refused_and_a_permitted_one_needs_two() {
    let w = world();
    let asks = w.env.register(Asks, ());
    let ask = |who: Std<Node>| {
        let e = w.entry(&w.id, w.invocation(&asks, "ask", (w.id.clone(),).into_val(&w.env)), who);
        w.env.set_auths(&[e]);
        let ok = AsksClient::new(&w.env, &asks).try_ask(&w.id).is_ok();
        w.env.set_auths(&[]);
        ok
    };
    assert!(!ask(std::vec![solo(&w.p[0]), solo(&w.p[1])]));
    assert!(w.why(Error::NotPermitted));
    let id = w.carry(Business::Permit(asks.clone()), &[2, 3, 4]);
    w.c().enact(&id);
    w.env.set_auths(&[]);
    assert!(!ask(std::vec![solo(&w.p[0])]));
    assert!(w.why(Error::NeedsTwo));
    assert!(ask(std::vec![solo(&w.p[0]), solo(&w.p[1])]));
}
