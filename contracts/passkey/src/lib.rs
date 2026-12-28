//! A person's account opened with a passkey: the fingerprint, face or PIN on
//! their own phone or laptop. It can vote, hold an office and accept a seat.
//!
//! The browser signs the network's payload as a WebAuthn challenge. This
//! contract checks that signature with the network's own secp256r1 function.
#![no_std]

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractimpl, contracttype,
    crypto::Hash,
    symbol_short, Bytes, BytesN, Env, Symbol, Vec,
};

mod test;

const DAY: u32 = 17_280;
const KEY: Symbol = symbol_short!("key");
const SITE: Symbol = symbol_short!("site");

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The passkey signed something other than this request.
    WrongChallenge = 1,
    /// The device did not confirm that a person was there.
    NobodyThere = 2,
    /// The passkey belongs to another website.
    WrongSite = 3,
    Malformed = 4,
}

/// What a browser returns from `navigator.credentials.get`.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Assertion {
    pub authenticator_data: Bytes,
    pub client_data: Bytes,
    /// r and s, with s in the lower half of the curve order.
    pub signature: BytesN<64>,
}

#[contract]
pub struct Passkey;

#[contractimpl]
impl Passkey {
    /// `key` is the uncompressed public key, `site` the SHA-256 of the domain.
    pub fn __constructor(env: Env, key: BytesN<65>, site: BytesN<32>) {
        env.storage().instance().set(&KEY, &key);
        env.storage().instance().set(&SITE, &site);
    }
    pub fn key(env: Env) -> BytesN<65> {
        env.storage().instance().get(&KEY).unwrap()
    }
}

#[contractimpl]
impl CustomAccountInterface for Passkey {
    type Signature = Assertion;
    type Error = Error;

    fn __check_auth(env: Env, payload: Hash<32>, a: Assertion, _c: Vec<Context>) -> Result<(), Error> {
        // Browsers write these two fields first and in this order (WebAuthn
        // level 2, section 5.8.1.1), so an exact prefix is enough and no
        // JSON parser is needed.
        let mut want = Bytes::from_slice(&env, br#"{"type":"webauthn.get","challenge":""#);
        want.extend_from_array(&base64url(&payload.to_array()));
        want.push_back(b'"');
        if a.client_data.len() < want.len() || a.client_data.slice(..want.len()) != want {
            return Err(Error::WrongChallenge);
        }
        if a.authenticator_data.len() < 37 {
            return Err(Error::Malformed);
        }
        let site: BytesN<32> = env.storage().instance().get(&SITE).unwrap();
        if a.authenticator_data.slice(..32) != site.into() {
            return Err(Error::WrongSite);
        }
        // Bit 0: a person was present. Bit 2: the device checked who.
        if a.authenticator_data.get_unchecked(32) & 0b101 != 0b101 {
            return Err(Error::NobodyThere);
        }
        let mut signed = a.authenticator_data;
        signed.append(&env.crypto().sha256(&a.client_data).into());
        let digest = env.crypto().sha256(&signed);
        env.crypto().secp256r1_verify(&Self::key(env.clone()), &digest, &a.signature);
        // Its own record only. The code is shared, so it is renewed apart from any payment.
        let me = env.current_contract_address();
        env.deployer().extend_ttl_for_contract_instance(me, 30 * DAY, 120 * DAY);
        Ok(())
    }
}

/// 32 bytes as 43 characters, no padding.
fn base64url(b: &[u8; 32]) -> [u8; 43] {
    const ABC: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = [0u8; 43];
    for (i, c) in out.iter_mut().enumerate() {
        let bit = i * 6;
        let hi = b[bit / 8] as u16;
        let lo = if bit / 8 + 1 < 32 { b[bit / 8 + 1] as u16 } else { 0 };
        *c = ABC[(((hi << 8 | lo) >> (10 - bit % 8)) & 63) as usize];
    }
    out
}
