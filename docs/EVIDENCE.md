# How we tested it

## Contract tests

<!--fact:contract_tests-->122<!--/--> tests, run with `stellar contract build && cargo test --workspace`. Signatures in them are real ed25519 and secp256r1 signatures over the same bytes a wallet signs. One test builds random histories of payments, elections, resignations and waiting, and compares every answer with a separate, simpler model of the rules.

## Bugs planted by hand

`scripts/plant-bugs.py` breaks the club, the wallet seat or the office address in one way at a time, such as "a term never ends" or "the wallet is not shown the receiver", and requires a test to fail. Result: <!--fact:planted_bugs-->68 of 68<!--/-->.

## Bugs planted by machine

cargo-mutants made 515 small changes to the club contract, the grant desk, the wallet seat and the office address. 40 did not compile. Of the other 475, the tests catch <!--fact:mutants-->466 of 475<!--/-->. Three of those are caught because a test then never ends. The results are in [`data/mutants.json`](../data/mutants.json).

Earlier runs missed more, two of them in the wallet seat and six in the office address. We wrote `contracts/glebehold/src/edges.rs` and part of the grant desk's tests for those. What is left:

| Change | Why no test can see it |
|---|---|
| `members`: `<` to `<=` in the loop's page test | Reads one page past the end, which is empty. Same answer |
| `members`: `<` to `<=` in the loop's length test | Reads one more page and takes nothing from it. Same answer |
| `take_office`: `>` to `>=` when asking whether a newer vote expelled the person | An election and an expulsion are different motions, so their numbers are never equal. Same answer |
| `enact`: `<` to `<=` when an expulsion asks whether a newer vote gave out the seat | The same: the two numbers are never equal. Same answer |
| `enact`: `<` to `<=` when an expulsion asks whether an election that chose the person is older | The same: the two numbers are never equal. Same answer |
| `held`: `>` to `>=` when asking whether the vote has already been used | A used vote either seated the person it names, whom the hold never touches, or left the seat empty. Same answer |
| `MIN_ADJOURNED`: `+ 1` to `- 1` or `* 1`, testnet build only | The longer notice must already be longer than the notice, which has its own minimum. Same answer |
| Grant desk, `take_back`: `>` to `>=` before returning what is left | Sends nothing, as a transfer of zero. Same balances |

## What each call uses

Read from the transactions themselves. One transaction may use 400 M instructions, 400 entries and 132,096 written bytes. The heaviest call here uses <!--fact:cost_top-->1.9%<!--/--> of the instructions.

<!--table:costs-->
| Call | Instructions | Entries | Bytes written | Fee, XLM |
|---|---|---|---|---|
| The club is founded | 4.7 M | 15 | 4,108 | 1.5908 |
| Money goes in | 0.3 M | 4 | 340 | 0.0236 |
| The treasurer's office gets an address of its own | 0.9 M | 2 | 416 | 0.0105 |
| An OpenZeppelin contract gets it as its owner | 0.8 M | 2 | 212 | 0.0055 |
| A donor sets money aside for the roof | 0.8 M | 6 | 848 | 0.1492 |
| A token for meals gets that address as its admin | 0.2 M | 1 | 484 | 0.0004 |
| Víctor uses the OpenZeppelin contract | 2.8 M | 12 | 284 | 0.1604 |
| Víctor issues 5 meal tokens | 2.5 M | 13 | 296 | 0.1835 |
| Víctor pays the clinic's supplier | 2.6 M | 14 | 588 | 0.0732 |
| Lucía calls a vote: Mateo for treasurer | 1.1 M | 4 | 1,296 | 0.1309 |
| Lucía votes yes | 1.3 M | 6 | 676 | 0.0922 |
| Daniel votes yes | 1.3 M | 6 | 676 | 0.0042 |
| Inés votes yes | 1.3 M | 6 | 676 | 0.0042 |
| Víctor tries to spend before the notice ends | 2.7 M | 14 | 588 | 0.0012 |
| Víctor tries the grant desk | 1.8 M | 12 | 812 | 0.0008 |
| Mateo takes the treasurer's seat | 1.3 M | 6 | 660 | 0.0464 |
| Mateo draws the grant into the club's account | 1.8 M | 12 | 812 | 0.0009 |
| Víctor tries to issue meal tokens | 2.5 M | 15 | 296 | 0.0011 |
| Víctor tries the OpenZeppelin contract | 2.8 M | 14 | 284 | 0.0009 |
| Mateo uses the OpenZeppelin contract | 2.8 M | 12 | 284 | 0.0010 |
| Mateo issues 5 meal tokens | 2.6 M | 12 | 296 | 0.0010 |
| Mateo pays the roofer | 2.7 M | 14 | 588 | 0.0015 |
| Two officers on separate devices pay 120 USDC, more than either may send alone | 3.9 M | 18 | 572 | 0.0426 |
| The members vote to let two officers use the registry | 1.2 M | 4 | 1,492 | 0.0568 |
| Two officers of the club found a branch, with the club as its treasurer | 7.4 M | 25 | 3,192 | 0.7452 |
| The club sends its branch 30 USDC | 2.7 M | 15 | 696 | 0.0608 |
| The club's members agree to serve in the branch | 1.2 M | 4 | 1,572 | 0.0568 |
| The branch pays 10 USDC, signed by the club's own treasurer for the club | 4.0 M | 20 | 588 | 0.0466 |
| Víctor, still treasurer, tries to take the token for good | 2.5 M | 14 | 296 | 0.0009 |
| The call is written down, so that members can read it | 0.6 M | 4 | 264 | 0.1077 |
| The members vote for that exact call | 1.2 M | 4 | 1,492 | 0.0902 |
| Mateo makes Lucía the token's admin, as the members voted | 3.2 M | 12 | 664 | 0.0437 |
| Lucía gives the token back to the office | 0.2 M | 1 | 484 | 0.0004 |
| Mateo tries the same call a second time | 3.2 M | 12 | 664 | 0.0010 |
<!--/-->

Fees differ because whoever first uses a record pays its rent for the coming months. The shared code is renewed apart from any payment: see finding 8. A later payment from the same office costs <!--fact:cost_pay-->0.0015 XLM<!--/-->.

## In a browser

Playwright, against testnet, in `tests/browser`: the whole handover, the handover with a passkey (Chromium's virtual authenticator), the handover and a treasurer's payment with a stand-in wallet that signs messages, the eight attacks on `/break`, moving a real 2-of-3 account into a club, and every action on a club's page, including a payment signed on two separate devices and a spend approved by vote. Eight pages and the not-found page at widths of 360, 390, 768, 1024, 1440 and 1920 pixels: no sideways scroll, no text under 13 pixels, no button, field or link in a list under 44 pixels high, and no axe violations. The club page and the page that moves money are checked the same way on a phone width, inside their own tests.

A real phone's passkey is not in this list, because no script can test one. It was done by hand on an Android phone: [the seat taken](https://stellar.expert/explorer/testnet/tx/3f202b579715ca320d144b0a9f94de446f055b95586a37a902472aab947eb437) and [the bill paid](https://stellar.expert/explorer/testnet/tx/560f107cc822c5c6969346e7757677b76d6c3a1bd8e94c0b1543ac9d6c02d328).

The real Varial extension, 5.55.0 built from its public code, was driven by a script on the live site: [the seat taken](https://stellar.expert/explorer/testnet/tx/7e9f3a3f0983ab234891d97024fc5c65ddf8a261d2de8a454fe18d86bb3cfe36), [2 USDC paid as treasurer](https://stellar.expert/explorer/testnet/tx/8468d386cec2fdd18b645d99953b923b6cf3a5ed19b289f0df5350f78edb936a) and [1.5 USDC paid by a vote](https://stellar.expert/explorer/testnet/tx/b0e09fb09ab735a1b056d4985436387916a030bd0ade5e8af11f263e068d709f). It needs a build of the extension, so it is not among the automatic tests.
