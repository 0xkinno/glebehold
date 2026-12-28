//! One line for any Stellar contract: ask for the office, not the person.
//!
//! ```ignore
//! let who = office_gate::require_office(&env, &club, &symbol_short!("treasurer"));
//! ```
//!
//! Your contract stores the club's address and the name of the office. When the
//! members elect someone else, nothing in your contract has to change.
#![no_std]
use soroban_sdk::{contractclient, contracterror, panic_with_error, Address, Env, Symbol};

#[contractclient(name = "BodyClient")]
pub trait Body {
    /// Who may act for this office right now. None if the seat is empty, its
    /// term is over, or its holder has already lost the vote.
    fn acting(env: Env, office: Symbol) -> Option<Address>;
}

/// A high number, so it does not meet the calling contract's own error codes.
#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum GateError {
    NobodyActing = 7_100,
}

/// The holder of the office today must have signed. Returns who it was.
/// Refuses the whole transaction if nobody can act.
///
/// `body` must be an address you already trust: a contract that is not a
/// Glebehold can answer whatever it likes.
pub fn require_office(env: &Env, body: &Address, office: &Symbol) -> Address {
    let Some(who) = BodyClient::new(env, body).acting(office) else { panic_with_error!(env, GateError::NobodyActing) };
    who.require_auth();
    who
}
