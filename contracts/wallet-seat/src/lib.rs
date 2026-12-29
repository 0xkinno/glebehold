//! An account for someone whose key is in a wallet app. It can vote, accept a
//! seat and sign as an officer, with any wallet that signs messages (SEP-53).
//!
//! Wallet apps cannot yet sign an authorization that belongs to another
//! account, and an officer's always belongs to the club. They can sign a
//! message. So this contract writes the message itself, from the call the
//! network is asking about, and accepts a signature on those exact words.
//! A page that shows one payment and sends another gets nothing.
#![no_std]

use soroban_sdk::{
    auth::{Context, ContractContext, CustomAccountInterface},
    contract, contracterror, contractimpl,
    crypto::Hash,
    symbol_short, Address, Bytes, BytesN, Env, Map, String, Symbol, SymbolStr, TryFromVal, Val, Vec,
};

mod test;

const DAY: u32 = 17_280;
const KEY: Symbol = symbol_short!("key");
const COIN: Symbol = symbol_short!("coin");

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// This request cannot be put into words, so nobody can agree to it here.
    NoWords = 1,
}

#[contract]
pub struct WalletSeat;

#[contractimpl]
impl WalletSeat {
    /// `key` is the wallet's own public key. `coin` is the USDC contract, the
    /// only token this account will call by that name.
    pub fn __constructor(env: Env, key: BytesN<32>, coin: Address) {
        env.storage().instance().set(&KEY, &key);
        env.storage().instance().set(&COIN, &coin);
    }
    pub fn key(env: Env) -> BytesN<32> {
        env.storage().instance().get(&KEY).unwrap()
    }
    pub fn coin(env: Env) -> Address {
        env.storage().instance().get(&COIN).unwrap()
    }
    /// The words the wallet has to sign for this request.
    pub fn words(env: Env, payload: BytesN<32>, calls: Vec<Context>) -> Result<String, Error> {
        Ok(write(&env, &payload, &calls)?.to_string())
    }
}

#[contractimpl]
impl CustomAccountInterface for WalletSeat {
    type Signature = BytesN<64>;
    type Error = Error;

    fn __check_auth(env: Env, payload: Hash<32>, signature: BytesN<64>, calls: Vec<Context>) -> Result<(), Error> {
        // SEP-53: the wallet signs the hash of this heading and the message.
        let mut signed = Bytes::from_slice(&env, b"Stellar Signed Message:\n");
        signed.append(&write(&env, &payload.to_bytes(), &calls)?);
        let digest: Bytes = env.crypto().sha256(&signed).into();
        env.crypto().ed25519_verify(&Self::key(env.clone()), &digest, &signature);
        // Its own record only. The code is shared, so it is renewed apart from any payment.
        let me = env.current_contract_address();
        env.deployer().extend_ttl_for_contract_instance(me, 30 * DAY, 120 * DAY);
        Ok(())
    }
}

fn write(env: &Env, payload: &BytesN<32>, calls: &Vec<Context>) -> Result<Bytes, Error> {
    let mut out = Bytes::from_slice(env, b"Glebehold\n\n");
    if calls.is_empty() {
        return Err(Error::NoWords);
    }
    for call in calls.iter() {
        match call {
            Context::Contract(c) => write_call(env, &mut out, c)?,
            _ => return Err(Error::NoWords),
        }
        out.extend_from_slice(b"\n\n");
    }
    // Which account signs, so that one signature never counts for two.
    out.extend_from_slice(b"Signed by seat\n");
    address(&mut out, &env.current_contract_address());
    out.extend_from_slice(b"\nCode ");
    hex(&mut out, &payload.to_array());
    Ok(out)
}

fn write_call(env: &Env, out: &mut Bytes, c: ContractContext) -> Result<(), Error> {
    if c.contract == WalletSeat::coin(env.clone()) && c.fn_name == symbol_short!("transfer") && c.args.len() == 3 {
        let get = |i| c.args.get_unchecked(i);
        if let (Ok(from), Ok(to), Ok(amount)) =
            (Address::try_from_val(env, &get(0)), Address::try_from_val(env, &get(1)), i128::try_from_val(env, &get(2)))
        {
            out.extend_from_slice(b"Pay ");
            money(out, amount);
            out.extend_from_slice(b" USDC\nto ");
            address(out, &to);
            out.extend_from_slice(b"\nfrom ");
            address(out, &from);
            return Ok(());
        }
    }
    symbol(env, out, &c.fn_name);
    for arg in c.args.iter() {
        out.push_back(b'\n');
        value(env, out, arg)?;
    }
    out.extend_from_slice(b"\non ");
    address(out, &c.contract);
    Ok(())
}

/// One argument in plain characters. Anything without a plain form is refused.
fn value(env: &Env, out: &mut Bytes, v: Val) -> Result<(), Error> {
    if v.is_void() {
        out.extend_from_slice(b"none");
    } else if let Ok(b) = bool::try_from_val(env, &v) {
        out.extend_from_slice(if b { b"yes" } else { b"no" });
    } else if let Ok(n) = u32::try_from_val(env, &v) {
        number(out, n as u128);
    } else if let Ok(n) = u64::try_from_val(env, &v) {
        number(out, n as u128);
    } else if let Ok(n) = i128::try_from_val(env, &v) {
        // Most tokens here count in ten-millionths, but not all, so say both.
        sign(out, n);
        number(out, n.unsigned_abs());
        out.extend_from_slice(b" (");
        money(out, n);
        out.extend_from_slice(b" with 7 decimals)");
    } else if let Ok(s) = Symbol::try_from_val(env, &v) {
        symbol(env, out, &s);
    } else if let Ok(a) = Address::try_from_val(env, &v) {
        address(out, &a);
    } else if let Ok(s) = String::try_from_val(env, &v) {
        out.push_back(b'"');
        // A name must not be able to add a line that looks like ours.
        for b in s.to_bytes().iter() {
            out.push_back(if (b' '..=b'~').contains(&b) && b != b'"' { b } else { b'?' });
        }
        out.push_back(b'"');
    } else if let Ok(list) = Vec::<Val>::try_from_val(env, &v) {
        for (i, x) in list.iter().enumerate() {
            if i > 0 {
                out.push_back(b' ');
            }
            value(env, out, x)?;
        }
    } else if let Ok(map) = Map::<Val, Val>::try_from_val(env, &v) {
        for (i, (k, x)) in map.iter().enumerate() {
            if i > 0 {
                out.extend_from_slice(b", ");
            }
            value(env, out, k)?;
            out.extend_from_slice(b": ");
            value(env, out, x)?;
        }
    } else {
        return Err(Error::NoWords);
    }
    Ok(())
}

fn symbol(env: &Env, out: &mut Bytes, s: &Symbol) {
    let text = SymbolStr::try_from_val(env, &s.to_symbol_val()).unwrap();
    out.extend_from_slice(AsRef::<str>::as_ref(&text).as_bytes());
}

fn address(out: &mut Bytes, a: &Address) {
    out.append(&a.to_string().to_bytes());
}

fn hex(out: &mut Bytes, bytes: &[u8; 32]) {
    for b in bytes {
        for n in [b >> 4, b & 15] {
            out.push_back(if n < 10 { b'0' + n } else { b'a' + n - 10 });
        }
    }
}

fn sign(out: &mut Bytes, n: i128) {
    if n < 0 {
        out.push_back(b'-');
    }
}

fn number(out: &mut Bytes, mut n: u128) {
    let mut digits = [0u8; 39];
    let mut at = digits.len();
    loop {
        at -= 1;
        digits[at] = b'0' + (n % 10) as u8;
        n /= 10;
        if n == 0 {
            break;
        }
    }
    out.extend_from_slice(&digits[at..]);
}

/// Seven decimals, without the zeros at the end.
fn money(out: &mut Bytes, amount: i128) {
    sign(out, amount);
    let whole = amount.unsigned_abs();
    number(out, whole / 10_000_000);
    let mut rest = (whole % 10_000_000) as u32;
    if rest == 0 {
        return;
    }
    out.push_back(b'.');
    let mut unit = 1_000_000;
    while rest > 0 {
        out.push_back(b'0' + (rest / unit) as u8);
        rest %= unit;
        unit /= 10;
    }
}
