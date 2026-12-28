# How we tested it

## Contract tests

<!--fact:contract_tests-->62<!--/--> tests, run with `stellar contract build && cargo test --workspace`. Signatures in them are real ed25519 and secp256r1 signatures over the same bytes a wallet signs. One test builds random histories of payments, elections, resignations and waiting, and compares every answer with a separate, simpler model of the rules.

## Bugs planted by hand

`scripts/plant-bugs.py` breaks the contract in one way at a time, such as "a term never ends", and requires a test to fail. Result: <!--fact:planted_bugs-->21 of 21<!--/-->.

## Bugs planted by machine

cargo-mutants made 290 small changes to the club contract. 22 did not compile. Of the other 268, the tests catch <!--fact:mutants-->264 of 268<!--/-->. Four of those are caught because a test then never ends. Every change and its result is in [`data/mutants.json`](../data/mutants.json).

An earlier run missed 46. We wrote `contracts/glebehold/src/edges.rs` for those. What is left:

| Change | Why no test can see it |
|---|---|
| `members`: `<` to `<=` in the loop's page test | Reads one page past the end, which is empty. Same answer |
| `members`: `<` to `<=` in the loop's length test | Reads one more page and takes nothing from it. Same answer |
| `__check_auth`: `total > 0` to `total >= 0` | Writes a running total of zero when two officers use another contract. Same answer |
| `take_office`: `>` to `>=` when asking whether a newer vote expelled the person | An election and an expulsion are different motions, so their numbers are never equal. Same answer |

## What each call uses

Read from the transactions themselves. One transaction may use 400 M instructions, 400 entries and 132,096 written bytes. The heaviest call here uses <!--fact:cost_top-->1.6%<!--/--> of the instructions.

<!--table:costs-->
| Call | Instructions | Entries | Bytes written | Fee, XLM |
|---|---|---|---|---|
| The club is founded | 4.2 M | 15 | 4,072 | 0.2934 |
| Money goes in | 0.3 M | 4 | 340 | 0.0132 |
| Víctor pays the clinic's supplier | 2.4 M | 11 | 588 | 42.8637 |
| Lucía calls a vote: Mateo for treasurer | 1.1 M | 4 | 1,260 | 0.1244 |
| Lucía votes yes | 1.1 M | 5 | 460 | 0.0025 |
| Daniel votes yes | 1.1 M | 5 | 460 | 0.0553 |
| Inés votes yes | 1.1 M | 5 | 460 | 0.0553 |
| Mateo takes the treasurer's seat | 1.2 M | 6 | 660 | 0.0257 |
| Víctor's key tries to pay | 2.4 M | 11 | 588 | 0.0012 |
| The payment Víctor signed earlier is sent | 2.4 M | 11 | 588 | 0.0012 |
| Mateo pays the roofer | 2.4 M | 11 | 588 | 0.0014 |
| Two officers on separate devices pay 120 USDC, more than either may send alone | 3.3 M | 12 | 572 | 0.2336 |
| The members vote to let two officers use the registry | 1.1 M | 4 | 1,456 | 0.0496 |
| Two officers of the club found a branch, with the club as its treasurer | 6.5 M | 19 | 3,156 | 0.1894 |
| The club sends its branch 30 USDC | 2.4 M | 12 | 696 | 0.0531 |
| The club's members agree to serve in the branch | 1.1 M | 4 | 1,536 | 0.0496 |
| The branch pays 10 USDC, signed by the club's own treasurer for the club | 3.5 M | 15 | 588 | 0.2387 |
<!--/-->

Fees differ because the first use of an entry pays its rent for the coming months. A later payment from the same office costs <!--fact:cost_pay-->0.0014 XLM<!--/-->.

## In a browser

Playwright, against testnet, in `tests/browser`: the whole handover, the handover with a passkey (Chromium's virtual authenticator), all eight attacks, and every action on a club's page, including a payment signed on two separate devices and a spend approved by vote. Nine pages at widths of 360, 390, 768, 1024, 1440 and 1920 pixels: no sideways scroll, no text under 13 pixels, no button, field or link in a list under 44 pixels high, and no axe violations.

A real phone's passkey is not in this list, because no script can test one.
