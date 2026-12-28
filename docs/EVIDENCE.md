# How we tested it

## Contract tests

<!--fact:contract_tests-->70<!--/--> tests, run with `stellar contract build && cargo test --workspace`. Signatures in them are real ed25519 and secp256r1 signatures over the same bytes a wallet signs. One test builds random histories of payments, elections, resignations and waiting, and compares every answer with a separate, simpler model of the rules.

## Bugs planted by hand

`scripts/plant-bugs.py` breaks the contract in one way at a time, such as "a term never ends", and requires a test to fail. Result: <!--fact:planted_bugs-->25 of 25<!--/-->.

## Bugs planted by machine

cargo-mutants made 303 small changes to the club contract. 22 did not compile. Of the other 281, the tests catch <!--fact:mutants-->277 of 281<!--/-->. Four of those are caught because a test then never ends. Every change and its result is in [`data/mutants.json`](../data/mutants.json).

An earlier run missed 46. We wrote `contracts/glebehold/src/edges.rs` for those. What is left:

| Change | Why no test can see it |
|---|---|
| `members`: `<` to `<=` in the loop's page test | Reads one page past the end, which is empty. Same answer |
| `members`: `<` to `<=` in the loop's length test | Reads one more page and takes nothing from it. Same answer |
| `take_office`: `>` to `>=` when asking whether a newer vote expelled the person | An election and an expulsion are different motions, so their numbers are never equal. Same answer |
| `enact`: `<` to `<=` when an expulsion asks whether a newer vote gave out the seat | The same: the two numbers are never equal. Same answer |

## What each call uses

Read from the transactions themselves. One transaction may use 400 M instructions, 400 entries and 132,096 written bytes. The heaviest call here uses <!--fact:cost_top-->1.7%<!--/--> of the instructions.

<!--table:costs-->
| Call | Instructions | Entries | Bytes written | Fee, XLM |
|---|---|---|---|---|
| The club is founded | 4.6 M | 15 | 4,072 | 0.9701 |
| Money goes in | 0.3 M | 4 | 340 | 0.0149 |
| Víctor pays the clinic's supplier | 2.4 M | 11 | 588 | 0.0455 |
| Lucía calls a vote: Mateo for treasurer | 1.1 M | 4 | 1,260 | 0.0807 |
| Inés votes yes | 1.1 M | 5 | 460 | 0.0028 |
| Lucía votes yes | 1.1 M | 5 | 460 | 0.0028 |
| Daniel votes yes | 1.1 M | 5 | 460 | 0.0028 |
| Mateo takes the treasurer's seat | 1.2 M | 6 | 660 | 0.0289 |
| Víctor's key tries to pay | 2.4 M | 11 | 588 | 0.0012 |
| The payment Víctor signed earlier is sent | 2.4 M | 11 | 588 | 0.0012 |
| Mateo pays the roofer | 2.4 M | 11 | 588 | 0.0014 |
| Two officers on separate devices pay 120 USDC, more than either may send alone | 3.4 M | 12 | 572 | 0.0417 |
| The members vote to let two officers use the registry | 1.1 M | 4 | 1,456 | 0.0558 |
| Two officers of the club found a branch, with the club as its treasurer | 6.8 M | 19 | 3,156 | 0.7230 |
| The club sends its branch 30 USDC | 2.5 M | 12 | 696 | 0.0596 |
| The club's members agree to serve in the branch | 1.2 M | 4 | 1,536 | 0.0558 |
| The branch pays 10 USDC, signed by the club's own treasurer for the club | 3.6 M | 15 | 588 | 0.0457 |
<!--/-->

Fees differ because whoever first uses a record pays its rent for the coming months. The shared code is renewed apart from any payment: see finding 8. A later payment from the same office costs <!--fact:cost_pay-->0.0014 XLM<!--/-->.

## In a browser

Playwright, against testnet, in `tests/browser`: the whole handover, the handover with a passkey (Chromium's virtual authenticator), all eight attacks, and every action on a club's page, including a payment signed on two separate devices and a spend approved by vote. Nine pages at widths of 360, 390, 768, 1024, 1440 and 1920 pixels: no sideways scroll, no text under 13 pixels, no button, field or link in a list under 44 pixels high, and no axe violations.

A real phone's passkey is not in this list, because no script can test one.
