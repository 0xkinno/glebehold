# What we found

**1. Losing two people is almost always fatal for a shared Stellar account.** We read <!--fact:survey_read-->200,000<!--/--> mainnet accounts set up to hold USDC. <!--fact:survey_shared-->50,977<!--/--> have more than one signer. <!--fact:survey_one-->3,342 (6.6%)<!--/--> could never change their signers again after losing the heaviest one, <!--fact:survey_two-->50,252 (98.6%)<!--/--> after losing two. Most have exactly three signers, which looks like a wallet's default setup, not a committee. The question was committed before the run: `data/SURVEY.md`.

**2. Most clubs that lose their bank account would not have been helped by this.** Of <!--fact:cases-->42<!--/--> published cases, a vote would have restored control in <!--fact:cases_vote-->2<!--/-->, a limit would have stopped the loss in <!--fact:cases_limit-->8<!--/-->, and neither would have helped in <!--fact:cases_no-->32<!--/-->. Banks' own checks, errors and closures are the largest group. The rules were committed first: `data/CODING_RULES.md`. This is not a random sample.

**3. The dead still count.** In DRN-4309758 three of four signatories had died and the fourth was too ill to act. We replayed it with three living trustees. If the club had asked for half its members to vote, three of seven would have failed and the money would still be stuck. At 34% they succeed. Test: `three_deaths_and_an_illness_depend_on_the_quorum` in `contracts/glebehold/src/cases.rs`. The page for starting a club now says this next to the choice.

**4. The names on a delegated entry are not protected by the signatures on it.** Whoever submits a payment signed by two officers can remove one of them, and what is left is still valid. So a contract must never read "who is named" as "who agreed". Here, fewer names always means less power. Test: `two_officers_go_further_and_a_stripped_name_does_not`. On chain: [a two-officer payment with one name taken off, refused](https://stellar.expert/explorer/testnet/tx/28042588905f57260bd35e5e3b97304374272f4a18450fde2d0eb85df7dfe89c).

**5. A club that serves in another club needs its members' consent.** Our own script for a branch was refused until the parent club's members had voted to allow it. Without that rule, one officer could spend a second club's money in the first club's name.

**6. Two clubs founded in the same few seconds can collide.** The registry numbers them in order, so the slower one fails and has to ask again. The client does that now, and four at once all succeed.
