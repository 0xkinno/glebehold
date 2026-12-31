# Follow the office, not the person

There are two ways. A contract that already exists, with an admin or an owner, needs no change. A contract you are writing can ask.

## 1. Give an office the power over a contract you have

An office can have an address of its own. Use it wherever a contract wants one address: admin, owner, minter.

On the site: [check the contract](https://glebehold.vercel.app/check), then "Give this power to an office". From code:

```js
const { seat } = await makeOfficeAddress(chain, payer, {
  body: "C…", // the club
  office: "treasurer",
  locks: [{ contract: "C…", call: "mint" }], // what its holder may do alone, for ever
});
```

Then the present admin calls `set_admin` (or `transfer_ownership`) with `seat.address`. After that:

- The holder makes a listed call with `seat.use(op, officer, payer)`.
- Anything else needs a vote. `seat.ask(call, payer)` writes the call down and returns the address to vote on with `motion.permit`. Once the vote is in effect, the holder can make that call, once.

Keep calls that give power away off the list. [What else can go wrong](RISK.md#an-address-that-is-an-office).

## 2. Ask the club from a contract you are writing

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
