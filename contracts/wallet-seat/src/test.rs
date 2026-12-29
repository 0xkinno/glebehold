#![cfg(test)]
extern crate std;
use super::*;
use ed25519_dalek::{Signer, SigningKey};
use glebehold::{Business, Glebehold, GlebeholdClient, Office, Rules};
use sha2::{Digest, Sha256};
use soroban_sdk::testutils::{storage::Instance as _, Address as _, BytesN as _, Ledger};
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::xdr::{
    HashIdPreimage, HashIdPreimageSorobanAuthorizationWithAddress, InvokeContractArgs, Limits, ScAddress, ScVal,
    SorobanAddressCredentials, SorobanAddressCredentialsWithDelegates, SorobanAuthorizationEntry,
    SorobanAuthorizedFunction, SorobanAuthorizedInvocation, SorobanCredentials, SorobanDelegateSignature, StringM,
    VecM, WriteXdr,
};
use soroban_sdk::{vec, IntoVal};
use std::{format, string::String as Text};

struct Wallet {
    key: SigningKey,
    seat: Address,
}
struct World {
    env: Env,
    coin: Address,
    wallet: Wallet,
}

fn open(env: &Env, coin: &Address, n: u8) -> Wallet {
    let key = SigningKey::from_bytes(&[n; 32]);
    let public = BytesN::from_array(env, &key.verifying_key().to_bytes());
    Wallet { seat: env.register(WalletSeat, (public, coin.clone())), key }
}
fn world() -> World {
    let env = Env::default();
    env.ledger().set_timestamp(1_800_000_000);
    env.ledger().set_protocol_version(30);
    let coin = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let wallet = open(&env, &coin, 1);
    World { env, coin, wallet }
}

/// What a wallet app does with a message (SEP-53), written apart from the contract.
fn sign_message(key: &SigningKey, message: &str) -> [u8; 64] {
    key.sign(&Sha256::digest(format!("Stellar Signed Message:\n{message}"))).to_bytes()
}
fn text(a: &Address) -> Text {
    let mut b = [0u8; 56];
    a.to_string().copy_into_slice(&mut b);
    Text::from_utf8(b.to_vec()).unwrap()
}
fn plain(s: &String) -> Text {
    Text::from_utf8(s.to_bytes().iter().collect()).unwrap()
}

type Outcome = Result<(), Result<Error, soroban_sdk::InvokeError>>;
impl World {
    fn call(&self, contract: &Address, f: &str, args: Vec<Val>) -> Vec<Context> {
        let fn_name = Symbol::new(&self.env, f);
        vec![&self.env, Context::Contract(ContractContext { contract: contract.clone(), fn_name, args })]
    }
    fn pay(&self, to: &Address, amount: i128) -> Vec<Context> {
        self.call(&self.coin, "transfer", (self.wallet.seat.clone(), to.clone(), amount).into_val(&self.env))
    }
    fn words(&self, payload: &BytesN<32>, calls: &Vec<Context>) -> Text {
        plain(&WalletSeatClient::new(&self.env, &self.wallet.seat).words(payload, calls))
    }
    fn check(&self, seat: &Address, payload: &BytesN<32>, sig: [u8; 64], calls: &Vec<Context>) -> Outcome {
        let sig = BytesN::from_array(&self.env, &sig);
        self.env.try_invoke_contract_check_auth::<Error>(seat, payload, sig.into_val(&self.env), calls)
    }
    fn one(&self, args: Vec<Val>) -> Text {
        let all = self.words(&BytesN::from_array(&self.env, &[0; 32]), &self.call(&self.coin, "f", args));
        all.split("f\n").nth(1).unwrap().split("\non C").next().unwrap().into()
    }
}

#[test]
fn a_payment_is_written_out_in_full() {
    let w = world();
    let to = Address::generate(&w.env);
    let payload = BytesN::from_array(&w.env, &[0xa7; 32]);
    let seat = text(&w.wallet.seat);
    for (amount, said) in
        [(20_000_000, "2"), (25_000_000, "2.5"), (1, "0.0000001"), (12_345_678_900_000, "1234567.89"), (0, "0")]
    {
        let want = format!(
            "Glebehold\n\nPay {said} USDC\nto {}\nfrom {seat}\n\nSigned by seat\n{seat}\nCode {}",
            text(&to),
            "a7".repeat(32)
        );
        assert_eq!(w.words(&payload, &w.pay(&to, amount)), want);
        // The same words, signed the way a wallet signs them, are accepted.
        assert_eq!(w.check(&w.wallet.seat, &payload, sign_message(&w.wallet.key, &want), &w.pay(&to, amount)), Ok(()));
    }
}

#[test]
fn a_page_that_shows_one_payment_and_sends_another_gets_nothing() {
    let w = world();
    let (to, thief) = (Address::generate(&w.env), Address::generate(&w.env));
    let payload = BytesN::random(&w.env);
    let shown = sign_message(&w.wallet.key, &w.words(&payload, &w.pay(&to, 20_000_000)));
    assert!(w.check(&w.wallet.seat, &payload, shown, &w.pay(&to, 200_000_000)).is_err());
    assert!(w.check(&w.wallet.seat, &payload, shown, &w.pay(&thief, 20_000_000)).is_err());
    let mut two = w.pay(&to, 20_000_000);
    two.append(&w.pay(&thief, 20_000_000));
    assert!(w.check(&w.wallet.seat, &payload, shown, &two).is_err());
    // An honest screen with a second request behind it is caught by the code at the end.
    assert!(w.check(&w.wallet.seat, &BytesN::random(&w.env), shown, &w.pay(&to, 20_000_000)).is_err());
    assert_eq!(w.check(&w.wallet.seat, &payload, shown, &w.pay(&to, 20_000_000)), Ok(()));
}

#[test]
fn signing_renews_the_account() {
    let w = world();
    let left = || w.env.as_contract(&w.wallet.seat, || w.env.storage().instance().get_ttl());
    let calls = w.pay(&Address::generate(&w.env), 5);
    let sign = || {
        let payload = BytesN::random(&w.env);
        let sig = sign_message(&w.wallet.key, &w.words(&payload, &calls));
        assert_eq!(w.check(&w.wallet.seat, &payload, sig, &calls), Ok(()));
        left()
    };
    assert_eq!(sign(), 120 * 17_280);
    // Nothing to pay while more than thirty days are left.
    w.env.ledger().set_sequence_number(w.env.ledger().sequence() + 90 * 17_280 - 1);
    assert_eq!(sign(), 30 * 17_280 + 1);
    w.env.ledger().set_sequence_number(w.env.ledger().sequence() + 1);
    assert_eq!(sign(), 120 * 17_280);
}

#[test]
fn another_wallet_another_seat_and_a_bare_signature_are_refused() {
    let w = world();
    let payload = BytesN::random(&w.env);
    let calls = w.pay(&Address::generate(&w.env), 5);
    let words = w.words(&payload, &calls);
    let other = open(&w.env, &w.coin, 2);
    assert!(w.check(&w.wallet.seat, &payload, sign_message(&other.key, &words), &calls).is_err());
    // The same key opened twice is two seats, and one signature serves only one of them.
    let twin = open(&w.env, &w.coin, 1);
    assert!(w.check(&twin.seat, &payload, sign_message(&w.wallet.key, &words), &calls).is_err());
    let bare = w.wallet.key.sign(&payload.to_array()).to_bytes();
    assert!(w.check(&w.wallet.seat, &payload, bare, &calls).is_err());
    let no_heading = w.wallet.key.sign(words.as_bytes()).to_bytes();
    assert!(w.check(&w.wallet.seat, &payload, no_heading, &calls).is_err());
}

#[test]
fn only_the_real_coin_is_called_usdc() {
    let w = world();
    let fake = Address::generate(&w.env);
    let to = Address::generate(&w.env);
    let args: Vec<Val> = (w.wallet.seat.clone(), to.clone(), 20_000_000i128).into_val(&w.env);
    let said = w.words(&BytesN::from_array(&w.env, &[0; 32]), &w.call(&fake, "transfer", args.clone()));
    assert!(!said.contains("USDC") && !said.contains("Pay"));
    assert!(said.contains(&format!(
        "transfer\n{}\n{}\n20000000 (2 with 7 decimals)\non {}",
        text(&w.wallet.seat),
        text(&to),
        text(&fake)
    )));
    // Nor is another call on the coin itself.
    let said = w.words(&BytesN::from_array(&w.env, &[0; 32]), &w.call(&w.coin, "approve", args));
    assert!(said.contains("\n\napprove\n") && !said.contains("Pay"));
}

#[test]
fn club_business_is_put_in_words() {
    let w = world();
    let e = &w.env;
    let (a, t) = (Address::generate(e), symbol_short!("treasurer"));
    let me = text(&a);
    assert_eq!(w.one((a.clone(), 3u32, true).into_val(e)), format!("{me}\n3\nyes"));
    assert_eq!(w.one((a.clone(), 3u32, false).into_val(e)), format!("{me}\n3\nno"));
    assert_eq!(w.one((Business::Elect(t.clone(), a.clone()),).into_val(e)), format!("Elect treasurer {me}"));
    assert_eq!(
        w.one((Business::Spend(a.clone(), 900_000_000),).into_val(e)),
        format!("Spend {me} 900000000 (90 with 7 decimals)")
    );
    let office = Office { name: t, per_payment: 10_000_000, per_period: 25_000_000 };
    assert_eq!(
        w.one((Business::Mandate(office),).into_val(e)),
        "Mandate name: treasurer, per_payment: 10000000 (1 with 7 decimals), per_period: 25000000 (2.5 with 7 decimals)"
    );
    assert_eq!(
        w.one((-15_000_000i128, u64::MAX, ()).into_val(e)),
        "-15000000 (-1.5 with 7 decimals)\n18446744073709551615\nnone"
    );
    assert_eq!(w.one((Symbol::new(e, "a_name_longer_than_nine"),).into_val(e)), "a_name_longer_than_nine");
}

#[test]
fn a_name_cannot_add_a_line_of_its_own() {
    let w = world();
    let sly = String::from_str(&w.env, "Club\"\n\nPay 1 USDC\u{202e}~ ");
    assert_eq!(w.one((sly,).into_val(&w.env)), "\"Club???Pay 1 USDC???~ \"");
}

#[test]
fn what_has_no_words_cannot_be_signed() {
    let w = world();
    let e = &w.env;
    let payload = BytesN::random(e);
    let blob: Vec<Val> = (Bytes::from_slice(e, b"?"),).into_val(e);
    let nested: Vec<Val> = (vec![e, Bytes::from_slice(e, b"?")],).into_val(e);
    let key: Vec<Val> = (Map::from_array(e, [(Bytes::from_slice(e, b"?"), 1u32)]),).into_val(e);
    let held: Vec<Val> = (Map::from_array(e, [(1u32, Bytes::from_slice(e, b"?"))]),).into_val(e);
    let deploy = Context::CreateContractHostFn(soroban_sdk::auth::CreateContractHostFnContext {
        executable: soroban_sdk::auth::ContractExecutable::Wasm(BytesN::random(e)),
        salt: BytesN::random(e),
    });
    let mut after = w.pay(&w.wallet.seat, 1);
    after.push_back(deploy.clone());
    for calls in [
        w.call(&w.coin, "f", blob),
        w.call(&w.coin, "f", nested),
        w.call(&w.coin, "f", key),
        w.call(&w.coin, "f", held),
        vec![e, deploy],
        after,
        vec![e],
    ] {
        let words = WalletSeatClient::new(e, &w.wallet.seat).try_words(&payload, &calls);
        assert_eq!(words, Err(Ok(Error::NoWords)));
        assert_eq!(w.check(&w.wallet.seat, &payload, [0; 64], &calls), Err(Ok(Error::NoWords)));
    }
}

/// The whole path on the club's real code: a wallet's message moves the club's
/// money through one delegated entry, and stops working when the office moves.
#[test]
fn a_treasurer_with_only_a_wallet_app_pays_from_the_club() {
    let w = world();
    let e = &w.env;
    let next = open(e, &w.coin, 2);
    let others: std::vec::Vec<Address> = (0..3).map(|_| Address::generate(e)).collect();
    let rules = Rules {
        coin: w.coin.clone(),
        notice: 60,
        window: 600,
        adjourned_notice: 300,
        quorum_bps: 5_000,
        term: 10_000,
        period: 1_000,
        joint_limit: 1_000,
    };
    let treasurer = symbol_short!("treasurer");
    let offices = vec![e, Office { name: treasurer.clone(), per_payment: 100, per_period: 250 }];
    let mut roll = vec![e, w.wallet.seat.clone(), next.seat.clone()];
    others.iter().for_each(|a| roll.push_back(a.clone()));
    let first = vec![e, (treasurer.clone(), w.wallet.seat.clone())];
    e.mock_all_auths();
    let club = e.register(Glebehold, (String::from_str(e, "Club"), rules, offices, roll, first));
    StellarAssetClient::new(e, &w.coin).mint(&club, &1_000);
    e.set_auths(&[]);

    let shop = Address::generate(e);
    let nonce = core::cell::Cell::new(1);
    let send = |by: &Wallet, signed_for: i128, amount: i128| {
        let args: Vec<Val> = (club.clone(), shop.clone(), amount).into_val(e);
        let address: ScAddress = club.clone().try_into().unwrap();
        let root_invocation = SorobanAuthorizedInvocation {
            function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
                contract_address: w.coin.clone().try_into().unwrap(),
                function_name: StringM::try_from("transfer").unwrap().into(),
                args: args
                    .iter()
                    .map(|v| ScVal::try_from_val(e, &v).unwrap())
                    .collect::<std::vec::Vec<_>>()
                    .try_into()
                    .unwrap(),
            }),
            sub_invocations: VecM::default(),
        };
        let signature_expiration_ledger = e.ledger().sequence() + 100;
        let n = nonce.replace(nonce.get() + 1);
        let preimage = HashIdPreimage::SorobanAuthorizationWithAddress(HashIdPreimageSorobanAuthorizationWithAddress {
            network_id: e.ledger().network_id().to_array().into(),
            nonce: n,
            signature_expiration_ledger,
            invocation: root_invocation.clone(),
            address: address.clone(),
        });
        let payload: [u8; 32] = Sha256::digest(preimage.to_xdr(Limits::none()).unwrap()).into();
        let shown = w.call(&w.coin, "transfer", (club.clone(), shop.clone(), signed_for).into_val(e));
        let words = plain(&WalletSeatClient::new(e, &by.seat).words(&BytesN::from_array(e, &payload), &shown));
        let signature = sign_message(&by.key, &words).to_vec().try_into().unwrap();
        e.set_auths(&[SorobanAuthorizationEntry {
            credentials: SorobanCredentials::AddressWithDelegates(SorobanAddressCredentialsWithDelegates {
                address_credentials: SorobanAddressCredentials {
                    address,
                    nonce: n,
                    signature_expiration_ledger,
                    signature: ScVal::Void,
                },
                delegates: std::vec![SorobanDelegateSignature {
                    address: by.seat.clone().try_into().unwrap(),
                    signature: ScVal::Bytes(signature),
                    nested_delegates: VecM::default(),
                }]
                .try_into()
                .unwrap(),
            }),
            root_invocation,
        }]);
        let coin = TokenClient::new(e, &w.coin);
        let before = coin.balance(&shop);
        let ok = coin.try_transfer(&club, &shop, &amount).is_ok();
        e.set_auths(&[]);
        assert_eq!(coin.balance(&shop) - before, if ok { amount } else { 0 });
        ok
    };
    assert!(send(&w.wallet, 50, 50));
    assert!(!send(&w.wallet, 5, 50), "the wallet was shown 5");
    assert!(!send(&w.wallet, 101, 101), "the club's own limit still holds");
    assert!(!send(&next, 50, 50), "not in office yet");

    let c = GlebeholdClient::new(e, &club);
    e.mock_all_auths();
    let id = c.call(&others[0], &Business::Elect(treasurer, next.seat.clone()));
    others.iter().for_each(|a| c.vote(a, &id, &true));
    e.set_auths(&[]);
    assert!(!send(&w.wallet, 50, 50), "voted out, before the notice ends");
    e.ledger().set_timestamp(e.ledger().timestamp() + 60);
    e.mock_all_auths();
    c.take_office(&id);
    e.set_auths(&[]);
    assert!(!send(&w.wallet, 50, 50));
    assert!(send(&next, 50, 50));
}
