#![cfg(test)]
extern crate std;
use super::*;
use p256::ecdsa::{signature::hazmat::PrehashSigner, Signature, SigningKey};
use soroban_sdk::{testutils::BytesN as _, vec, IntoVal};
use std::{format, string::String, vec::Vec as Std};

struct Device {
    key: SigningKey,
    site: [u8; 32],
}

fn setup(n: u8) -> (Env, soroban_sdk::Address, Device) {
    let env = Env::default();
    let key = SigningKey::from_bytes(&[n; 32].into()).unwrap();
    let site = env.crypto().sha256(&Bytes::from_slice(&env, b"glebehold.test")).to_array();
    let public: [u8; 65] = key.verifying_key().to_encoded_point(false).as_bytes().try_into().unwrap();
    let id = env.register(Passkey, (BytesN::from_array(&env, &public), BytesN::from_array(&env, &site)));
    (env, id, Device { key, site })
}

impl Device {
    fn sign(&self, env: &Env, challenge: &[u8; 32], flags: u8, kind: &str) -> Assertion {
        let text = String::from_utf8(base64url(challenge).to_vec()).unwrap();
        let client = format!(
            r#"{{"type":"{kind}","challenge":"{text}","origin":"https://glebehold.test","crossOrigin":false}}"#
        );
        let mut data: Std<u8> = self.site.to_vec();
        data.push(flags);
        data.extend([0, 0, 0, 7]);
        let client_data = Bytes::from_slice(env, client.as_bytes());
        let mut signed = Bytes::from_slice(env, &data);
        signed.append(&env.crypto().sha256(&client_data).into());
        let digest = env.crypto().sha256(&signed).to_array();
        let s: Signature = self.key.sign_prehash(&digest).unwrap();
        let s = s.normalize_s().unwrap_or(s);
        Assertion {
            authenticator_data: Bytes::from_slice(env, &data),
            client_data,
            signature: BytesN::from_array(env, &s.to_bytes().into()),
        }
    }
}

type Outcome = Result<(), Result<Error, soroban_sdk::InvokeError>>;
fn check(env: &Env, id: &soroban_sdk::Address, payload: &BytesN<32>, a: &Assertion) -> Outcome {
    env.try_invoke_contract_check_auth::<Error>(id, payload, a.into_val(env), &vec![env])
}

#[test]
fn a_fingerprint_on_this_request_is_accepted() {
    let (env, id, d) = setup(1);
    for _ in 0..20 {
        let p = BytesN::<32>::random(&env);
        assert_eq!(check(&env, &id, &p, &d.sign(&env, &p.to_array(), 0b101, "webauthn.get")), Ok(()));
    }
}

#[test]
fn a_signature_for_another_request_is_refused() {
    let (env, id, d) = setup(1);
    let p = BytesN::from_array(&env, &[5; 32]);
    let a = d.sign(&env, &[6; 32], 0b101, "webauthn.get");
    assert_eq!(check(&env, &id, &p, &a), Err(Ok(Error::WrongChallenge)));
    let made = d.sign(&env, &[5; 32], 0b101, "webauthn.create");
    assert_eq!(check(&env, &id, &p, &made), Err(Ok(Error::WrongChallenge)));
}

#[test]
fn another_key_and_a_changed_record_are_refused() {
    let (env, id, d) = setup(1);
    let p = BytesN::from_array(&env, &[5; 32]);
    let other = Device { key: SigningKey::from_bytes(&[2; 32].into()).unwrap(), site: d.site };
    assert!(check(&env, &id, &p, &other.sign(&env, &[5; 32], 0b101, "webauthn.get")).is_err());
    let mut a = d.sign(&env, &[5; 32], 0b101, "webauthn.get");
    a.authenticator_data.set(36, 9);
    assert!(check(&env, &id, &p, &a).is_err());
}

#[test]
fn the_device_must_confirm_a_person() {
    let (env, id, d) = setup(1);
    let p = BytesN::from_array(&env, &[5; 32]);
    for flags in [0b000, 0b001, 0b100] {
        let a = d.sign(&env, &[5; 32], flags, "webauthn.get");
        assert_eq!(check(&env, &id, &p, &a), Err(Ok(Error::NobodyThere)));
    }
}

#[test]
fn a_passkey_for_another_site_and_short_data_are_refused() {
    let (env, id, d) = setup(1);
    let p = BytesN::from_array(&env, &[5; 32]);
    let far = Device { key: d.key.clone(), site: [9; 32] };
    assert_eq!(check(&env, &id, &p, &far.sign(&env, &[5; 32], 0b101, "webauthn.get")), Err(Ok(Error::WrongSite)));
    let mut a = d.sign(&env, &[5; 32], 0b101, "webauthn.get");
    a.authenticator_data = a.authenticator_data.slice(..36);
    assert_eq!(check(&env, &id, &p, &a), Err(Ok(Error::Malformed)));
}

#[test]
fn base64url_matches_known_values() {
    let mut b = [0u8; 32];
    for (i, x) in b.iter_mut().enumerate() {
        *x = i as u8;
    }
    assert_eq!(&base64url(&b), b"AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8");
    assert_eq!(&base64url(&[255; 32]), b"__________________________________________8");
}
