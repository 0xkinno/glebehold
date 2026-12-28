# Ask for the office, not the person

Your contract stores a club's address and the name of an office. When the members elect someone else, nothing in your contract changes.

```toml
[dependencies]
office-gate = { git = "https://github.com/0xkinno/glebehold" }
```

```rust
pub fn release(env: Env, club: Address, amount: i128) {
    let treasurer = office_gate::require_office(&env, &club, &symbol_short!("treasurer"));
    // `treasurer` holds the office now and has signed. If nobody can act, the call has already failed.
}
```

Only to show who it is, from a page: `await new Club(new Chain(), "C…").read("acting", { office: "treasurer" })`.

**Trust the club first.** A contract that is not a club can answer whatever it likes. Store an address you already know, or ask our registry: `is_glebehold(club)`.

A working example is [`grant-desk`](../contracts/grant-desk/src/lib.rs), about 100 lines of logic. Error 7100, `NobodyActing`: the seat is empty, its term is over, or the vote to replace its holder is decided.
