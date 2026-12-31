<div align="center">
<img src="app/public/chair.svg" width="72" alt="">

# Glebehold

### The treasurer left. The money didn't.

A shared account on Stellar that belongs to the **office**, not the person.<br>
Members vote, the office moves, and the old key stops working.

**[Watch the film](https://youtu.be/dL8ZRN69lEY)** · **[Run a handover](https://glebehold.vercel.app/handover)** · [Check your shared account](https://glebehold.vercel.app/check) · [Try to rob a club](https://glebehold.vercel.app/break) · [Proof](https://glebehold.vercel.app/proof)

[![ci](https://github.com/0xkinno/glebehold/actions/workflows/ci.yml/badge.svg)](https://github.com/0xkinno/glebehold/actions/workflows/ci.yml)
[![licence](https://img.shields.io/badge/licence-MIT-5B3DF5)](LICENSE)

<a href="https://glebehold.vercel.app"><img src="docs/img/landing.jpg" width="880" alt="The Glebehold page: an empty chair in a field of strips, and the next person walking up to it"></a>
</div>

| | |
|---|---|
| Live, with nothing to install | [glebehold.vercel.app](https://glebehold.vercel.app) |
| The story in a film, 2 minutes 50 | [youtu.be/dL8ZRN69lEY](https://youtu.be/dL8ZRN69lEY) |
| One vote moves two contracts that never heard of us, 36 seconds, no sound | [hand-over-once.mp4](https://glebehold.vercel.app/hand-over-once.mp4) |
| See a whole handover in fourteen seconds, then run it live | [/handover](https://glebehold.vercel.app/handover) |
| Run a handover and twelve attacks from a terminal, no keys | `npm install && npm run judge` |
| Registry, founds every club from one fixed code hash | <!--link:registry-->[`CB5IE6AF4T2HM643CFTRS3LTIBA5IQKBIXLZBD3ELMSBXQPG67MKIPHN`](https://stellar.expert/explorer/testnet/contract/CB5IE6AF4T2HM643CFTRS3LTIBA5IQKBIXLZBD3ELMSBXQPG67MKIPHN)<!--/--> |
| One address that is an office, for contracts that never heard of us | [`office-address`](contracts/office-address/src/lib.rs), <!--link:office_code-->code hash `888714a22433472db9c0ebbb1011324455fc8cf06cea1a35ef0474cd9c4f2d23`<!--/--> |
| Grant desk, a second contract that asks for the office | <!--link:desk-->[`CDCVS4DL32XGUIQONOG5K6ZRTPRICGCYGOZ6V6TELDTLYJA3T3AJRBHC`](https://stellar.expert/explorer/testnet/contract/CDCVS4DL32XGUIQONOG5K6ZRTPRICGCYGOZ6V6TELDTLYJA3T3AJRBHC)<!--/--> |

## In twenty seconds

A 2-of-3 shared account needs two of its three signers to change who signs. Lose two, and the money stays where it is for good. Glebehold makes the signer a **seat**. People come and go. The seat, the address and the money stay.

| The treasurer stops answering | Ordinary shared account | Glebehold |
|---|---|---|
| Who can replace them | Whoever holds enough of the old keys | More than half of the members |
| What the old treasurer must sign | The change, if they hold a key it needs | **Nothing** |
| Their old key | Works until it is taken off | From the deciding vote on: <!--link:held-->[refused](https://stellar.expert/explorer/testnet/tx/569ff34423021e85bbfd2b0f929d2468f2df1b26edaf57a0c1aaab555463c556)<!--/--> |
| The roofer | Waits | Gets 90 USDC from the new treasurer: <!--link:paid-->[paid](https://stellar.expert/explorer/testnet/tx/bb45ed3022fb9ba2c6603394d7f9f2d6a14c1095a12394981c2595bcc531511c)<!--/--> |
| Other apps that trusted them | Each one has to be told | Need no change: <!--link:desk_refused-->[the old one is refused](https://stellar.expert/explorer/testnet/tx/7fe457bc886399193c1f9d6e9ca6f2697b115046b1190bc04d287ff2d1eb57fd)<!--/--> |

Every link in that last column is a real transaction on Stellar's test network. [The live page](https://glebehold.vercel.app/handover) builds both accounts in front of you and tries the same thing on each.

| | |
|---|---|
| **1. How many people can your account lose?**<br><img src="docs/img/check.jpg" alt="How many signers an ordinary account can lose before nobody can change it"> | **2. Move its money to seats**<br><img src="docs/img/move.jpg" alt="Moving a shared account's money into a club: from, to, network and amount before anyone signs"> |
| **3. The old key is refused, the new one works**<br><img src="docs/img/refused.jpg" alt="The former treasurer's key refused, then the new treasurer taking the seat"> | **4. The club carries on**<br><img src="docs/img/club.jpg" alt="A club's page: who holds each office, payments and votes"> |

## How a seat moves

Picture Lucía. It is 21:10 on a Thursday, the clinic roof is leaking, the roofer wants 90 dollars tonight, and Víctor, the only person who can sign for the club's money, has stopped answering.

1. **Members vote.** Lucía proposes Mateo. Once more than half of everyone has said yes, Víctor's seat stops signing, even while the notice still runs. If fewer people vote, Víctor can sign until Mateo accepts.
2. **The person elected accepts.** One signature from Mateo's own wallet or passkey: <!--link:accepted-->[accepted](https://stellar.expert/explorer/testnet/tx/9f6cbaae661009c2bdbb3e5d71c22747ea253f53df5050e360d9a7063859239e)<!--/-->. Víctor signs nothing.
3. **The office pays.** Small bills need one officer, larger ones two, and the largest a vote.
4. **Everything else follows.** Any app that asks for the office, and not for a person, follows by itself.

```mermaid
sequenceDiagram
  actor V as Víctor, treasurer
  actor M as Members
  actor N as Mateo, elected
  participant C as The club's account
  participant D as Grant desk
  M->>C: call a vote, vote yes
  Note over C: more than half: the seat stops signing
  V->>C: pay 1 USDC
  C--xV: SeatHeld
  V->>D: draw the grant
  D->>C: who is acting treasurer?
  C-->>D: nobody
  D--xV: NobodyActing
  Note over C: the notice runs out
  N->>C: take_office, signed by Mateo
  N->>D: draw the grant
  D->>C: who is acting treasurer?
  C-->>D: Mateo
  D->>C: 90 USDC
  N->>C: pay the roofer 90 USDC
```

## The idea: an office is a signer

Protocol 27 lets a Stellar account accept other accounts as its signers. [Stellar's own page on it](https://developers.stellar.org/docs/build/smart-contracts/example-contracts/delegate-auth) does not say who should hold that power next, or how it moves. That gap is what Glebehold fills. The club's address has no key at all. When money is about to move, the network asks the club, and the club asks one question: who holds this office *now*?

```
credentials: addressWithDelegates
├── addressCredentials
│   ├── address     the club, C…
│   └── signature   none: the club has no key
├── delegates
│   ├── G…  whoever holds the treasurer's seat   signature
│   └── C…  the chair, on a passkey              signature
└── rootInvocation
    └── transfer(club, roofer, 90 USDC)
```

### Hand over once

Most contracts will never ask. They store one address as their admin, and that is one person's key. So an office can have [an address of its own](contracts/office-address/src/lib.rs). Give it to any Stellar contract as its admin or owner. That contract is not changed, and it obeys whoever the members elect.

| Two contracts that never heard of us | The old treasurer, after the vote | The new one |
|---|---|---|
| Stellar's own token contract, its admin moved with `set_admin` | <!--link:mint_refused-->[refused](https://stellar.expert/explorer/testnet/tx/8a5682ffc707bedde62c491e33618bf3e0c1b549f856296325f68e6563d6a1a8)<!--/--> | <!--link:mint_accepted-->[Mateo issues tokens](https://stellar.expert/explorer/testnet/tx/6ea15c20efa23b15d25f4995b21a40d2e23d89c0c068f2b2d8b09b2c8fce7cef)<!--/--> |
| OpenZeppelin's Ownable example, [copied without a change](outside/ownable) | <!--link:own_refused-->[refused](https://stellar.expert/explorer/testnet/tx/6e2825a168d06222ee5570049a1bf5240bf771386d60874ee456fe2b5f806546)<!--/--> | <!--link:own_accepted-->[Mateo uses it](https://stellar.expert/explorer/testnet/tx/f308a19a349c9a2343c50e7d2d29ca611fcd485f3688745932ce6f0c0f1f1c21)<!--/--> |

The person in office cannot keep the power. The address has a short list of calls its holder may make alone, fixed when it is made. Anything else, such as `set_admin`, needs a vote on that exact call: <!--link:keep_refused-->[the treasurer tried and was refused](https://stellar.expert/explorer/testnet/tx/7846a95351afa12c3b54974fad88b6e16da74f132fb4b2cc1051b340dd0227ce)<!--/-->. The members voted for one: <!--link:once_used-->[it worked](https://stellar.expert/explorer/testnet/tx/fe011d3c71f2e05571188b6d246bb0729bc087b5d1657e81589756234bdd4fb4)<!--/-->, and <!--link:twice_refused-->[a second try was refused](https://stellar.expert/explorer/testnet/tx/8c2ff1117122082a757a016adafd76c68176b35812fe760fb1ae30a9fb9564ca)<!--/-->.

An OpenZeppelin smart account takes it as a signer too. With the treasurer's office as its only `Signer::Delegated`, <!--link:smart_old-->[the treasurer paid from it](https://stellar.expert/explorer/testnet/tx/6c4f8f8d0fae476254dfdb6ae616b8b79d41c64138fc416980e5fd5fa0b2618c)<!--/-->, and after the vote <!--link:smart_new-->[the next treasurer did](https://stellar.expert/explorer/testnet/tx/9c54ae6fe4c2841ddb5e32c7fcad46abd33b7a9c5f4ec61dc5015a402b44b05c)<!--/-->. [What we tried](docs/PLATFORM_PROBE.md), [what can go wrong](docs/RISK.md#an-address-that-is-an-office).

**Try it:** [paste a contract](https://glebehold.vercel.app/check), see how many people its admin can lose, and give that power to an office on the test network.

### Or ask for the office

A contract you are writing can ask the club itself. This is the whole integration:

```rust
office_gate::require_office(&env, &club, &symbol_short!("treasurer"));
```

[`grant-desk`](contracts/grant-desk/src/lib.rs) is a separate contract that does this, live on testnet. After the vote <!--link:desk_refused-->[the old one is refused](https://stellar.expert/explorer/testnet/tx/7fe457bc886399193c1f9d6e9ca6f2697b115046b1190bc04d287ff2d1eb57fd)<!--/--> and <!--link:desk_drawn-->[the new treasurer draws](https://stellar.expert/explorer/testnet/tx/6c6329229defe6437be110247c4fb2773e4645558b3bc1b6fda27c88106f64de)<!--/-->, with no change to the desk. [Use it in yours](docs/USE_THE_OFFICE.md).

<details>
<summary><b>Who holds which key</b></summary>

```mermaid
flowchart LR
  subgraph Browser
    K[Officer's own key or passkey] -->|signs| E[one delegated entry]
  end
  E --> T[USDC contract]
  T -->|asks| C[Club account<br>no key, no admin, no upgrade]
  C -->|who holds the office now?| S[(Seats)]
  C -->|asks each one named| K2[Officer's own account]
  G[Any contract that uses office-gate] -->|who acts for this office?| C
  R[Registry] -->|founds from one fixed hash| C
```

</details>

## What it refuses

Attempts by a treasurer after more than half had voted them out: <!--fact:removed-->0 of 120<!--/--> moved money. That counts the runs saved on 28 December, the recorded handover and the attacks in the judge run. The homepage counts only finished runs in the live log, which still grows, so its number is different.

Each of these was sent to testnet and refused in a ledger for the reason shown: by the club's contract, by the grant desk, or for the forged signature by the network's own check.

<details>
<summary><b>Open the twelve attacks, each with its reason and its failed transaction</b></summary>

<!--table:attacks-->
| Attack | Reason | On chain |
|---|---|---|
| Víctor tries to spend before the notice ends: the vote is decided, nobody has the seat yet | `SeatHeld` | [refused](https://stellar.expert/explorer/testnet/tx/ed43acd59275630bb0f3adda0e2bbabd4a72a0b751e3f059a04e7b3362e03b57) |
| Víctor tries the grant desk: a separate contract that asks the club who the treasurer is | `NobodyActing` | [refused](https://stellar.expert/explorer/testnet/tx/242be9fe22279479c99aa66b4f7647c582e098813843192214fe927aea9509e4) |
| The former treasurer pays: signs a new payment with the key that worked this morning | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/f8dcbd4933973ebc886668b70d1cd8ebbc671008fb1cda0a31e9bf5405c7b822) |
| A payment signed before the vote: signed while in office, sent after | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/ce8bcc51df1163ad843d6ceb3fdce0a8922728d351ebdec88340b80470af0613) |
| A stranger signs: pays themself | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/2486bdf233c64cfc5edd89772d42b4818fdd3afcaccb27e0aa00fd757a5e8b75) |
| A forged signature: names the treasurer, signed by another key | `BadSignature` | [refused](https://stellar.expert/explorer/testnet/tx/d82793b5f90385039e59a862fe17a0e649a137d3db4188efdd7356589e7a0b47) |
| A co-signer is removed: signed by two, one name taken off in transit | `OverMandate` | [refused](https://stellar.expert/explorer/testnet/tx/75280880525269019ba0ba438b3087b3871bc8049ef6acad1bbffae0c674ec17) |
| An allowance for later: two officers approve one of them to draw money later | `StandingPower` | [refused](https://stellar.expert/explorer/testnet/tx/24bd4b5ed3f6d533c4f49350c5a75358d230299b6bbc7738b32384e7ae5316cd) |
| Officers rewrite the rules: two officers open a motion as the club | `NotForOfficers` | [refused](https://stellar.expert/explorer/testnet/tx/b388290a4659f34b10094d1f5b91566135b02f798d6e3db8c0b2684afd3577ab) |
| Someone admitted late votes: joined after the motion opened | `JoinedTooLate` | [refused](https://stellar.expert/explorer/testnet/tx/4bc310153222148bc6d9f10226b6263ad0702acfc32268f2aa87dfb13a0dca4c) |
| Víctor tries to issue meal tokens: Stellar's own token contract, whose admin is the treasurer's office | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/271dc8e6369824393a8b21728ac118d008da19a959dd1b7b089935546278c677) |
| Víctor tries the OpenZeppelin contract: an unchanged contract whose owner is the treasurer's office | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/e90857cc9dfd63455c965b565b661d02fccb91fdf4e50bc2299e83706d56ec37) |
<!--/-->

</details>

What it does **not** stop: one person with two wallets who is voted into two offices; officers spending up to their limits; a majority that votes badly. More in [RISK.md](docs/RISK.md).

## How to run

**In the browser, nothing to install.** Open [the handover](https://glebehold.vercel.app/handover) and press "Play the recorded run" or "Run it live".

**On your machine**, with Node 22.12 or later:

```bash
npm install && npm start
```

**From a terminal, with no keys and no wallet:**

```bash
npm run judge
```

That makes new accounts on testnet, runs a whole handover, sends twelve attacks and compares with an ordinary multisig account. It takes about two and a half minutes. `npm run verify` re-reads every transaction and the deployed code, and takes seconds.

## For judges

| In the organisers' words | Where to look |
|---|---|
| "Does it build, run and do what your README says?" | `npm run judge`, `npm run verify`, [the handover](https://glebehold.vercel.app/handover) |
| "Is this new for Stellar, or a real twist on a known idea?" | [What already exists](#what-already-exists), [`__check_auth`](contracts/glebehold/src/lib.rs) |
| "Who is it for, and would they actually use it?" | [The problem](#the-problem), [the cases](https://glebehold.vercel.app/cases) |
| "Would another developer trust it and build on it?" | [ARCHITECTURE.md](docs/ARCHITECTURE.md), [EVIDENCE.md](docs/EVIDENCE.md), [what reviewers found](docs/REDTEAM_LOG.md), [`packages/client`](packages/client) with types |

## Measured

| | |
|---|---|
| Contract tests, one of them random histories checked against a separate model | <!--fact:contract_tests-->122<!--/--> |
| Bugs planted on purpose and caught | <!--fact:planted_bugs-->68 of 68<!--/--> |
| Small automatic changes to the contract that its tests catch | <!--fact:mutants-->466 of 475<!--/--> |
| Checks in the judge run | <!--fact:judge_checks-->34 of 34<!--/--> |
| Heaviest call, as a share of what one transaction may compute | <!--fact:cost_top-->1.9%<!--/--> |
| Founding a club of five, once | <!--fact:cost_found-->1.59 XLM<!--/--> |
| One whole handover: the call, three votes, taking the seat | <!--fact:cost_handover-->0.28 XLM<!--/--> |
| Fee for the last payment of the recorded handover | <!--fact:cost_pay-->0.0015 XLM<!--/--> |

A script also runs whole handovers one after another, and still does. <!--fact:runs-->By 31 December 2026: 400 runs, 6,293 transactions. 2 runs failed, and the 398 after them all finished<!--/-->. Those are scripted runs, not customers. The ones that failed, and the early ones on earlier versions of the contract, stay in [the log](https://glebehold.vercel.app/proof).

## The problem

| What happens to real clubs | Source |
|---|---|
| 53% of 2,416 people running UK charity accounts said changing the signatories was a problem, down from 75% in 2024 | [Charity Finance Group, 2026](https://cfg.org.uk/news/banking_administration_takes_up_12_million_hours_of_charity_time_each_year) |
| A charity founded in 1724 could not use its account for almost three years after the person who dealt with the bank died. The bank also questioned a founding document | [Civil Society, April 2024](https://civilsociety.co.uk/news/centuries-old-charity-unable-to-access-bank-account-for-three-years.html) |
| A walking association said it was locked out for over two months in the middle of changing treasurer | [JournalArta, November 2026](https://journalarta.com/en/2026/11/22/dales-way-association-virgin-money-account-access/) |

A shared wallet has the same weakness. We read <!--fact:survey_read-->200,000<!--/--> mainnet accounts set up to hold USDC. Of the <!--fact:survey_shared-->50,977<!--/--> with more than one signer, <!--fact:survey_one-->3,342 (6.6%)<!--/--> could never again change who controls them after losing the heaviest signer, and <!--fact:survey_two-->50,252 (98.6%)<!--/--> after losing the two heaviest. Most have exactly three signers, which looks like a wallet's default, and many belong to services rather than clubs.

## Who it is for

1. **First: teams whose Stellar contract has one admin key**, and groups that share an account. The Stellar Development Foundation tells teams: ["The convenience of a single key is not worth what it costs"](https://stellar.org/blog/ecosystem/stellar-defi-security-standards-and-best-practices) when it is compromised. [Paste your contract or account](https://glebehold.vercel.app/check) and see how many people it can lose.
2. **Next: hometown and alumni associations** whose members live in several countries, where no single bank serves everyone.
3. **Later: ordinary local clubs.** A club that uses only local cash is not ready for this, because cashing out is still a chore.

## Would it have helped?

We read <!--fact:cases-->42<!--/--> published cases about clubs, charities and associations, by rules we committed first.

- In <!--fact:cases_former-->5<!--/-->, the bank wanted a signature or agreement from someone who had died, left or stopped serving.
- In <!--fact:cases_limit-->8<!--/-->, a limit would have stopped the loss.
- In <!--fact:cases_no-->34<!--/-->, including those 5, it would not have helped. [Why, and what we learned](docs/FINDINGS.md).

## How it uses Stellar

| Feature | Where | Without it |
|---|---|---|
| Delegated authentication, Protocol 27 (CAP-71) | [`__check_auth`](contracts/glebehold/src/lib.rs), [`officers.mjs`](packages/client/src/officers.mjs) | Each officer would need a separate authorization and nonce, and every wallet and tool would have to learn how this contract does it. Here it is one entry that the network defines |
| An address that is an office: a second contract account that signs through the first | [`office-address`](contracts/office-address/src/lib.rs), [`office.mjs`](scripts/office.mjs) | Every contract with an admin would have to be changed to follow a vote |
| OpenZeppelin's contracts, v0.8.0, unchanged: Ownable, and a smart account with an office as its delegated signer | [`outside/ownable`](outside/ownable), [`smart-account.mjs`](scripts/smart-account.mjs), <!--link:smart_paid-->[paid by the new treasurer](https://stellar.expert/explorer/testnet/tx/9c54ae6fe4c2841ddb5e32c7fcad46abd33b7a9c5f4ec61dc5015a402b44b05c)<!--/--> | We would only know that it works with contracts we wrote |
| Contract accounts holding real USDC | same | Money would sit with a person |
| Member numbers inside the club's address, Protocol 30 (CAP-84) | [`duesAddress`](packages/client/src/club.mjs) | Dues would arrive with no name on them |
| Passkey signatures checked on chain | [`contracts/passkey`](contracts/passkey/src/lib.rs) | A new treasurer would need a wallet app and a recovery phrase |
| Signed messages (SEP-53) written and checked by a contract | [`contracts/wallet-seat`](contracts/wallet-seat/src/lib.rs), [paid with Varial](https://stellar.expert/explorer/testnet/tx/8468d386cec2fdd18b645d99953b923b6cf3a5ed19b289f0df5350f78edb936a) | Varial could not sign for an office |
| A club as an officer of another club, one entry deep inside another | [`branch.mjs`](scripts/branch.mjs), by script only for now, <!--link:branch_payment-->[seen here](https://stellar.expert/explorer/testnet/tx/95f6beebf925c3f10114bb050733310de782518a8700f7e797110cfae9428360)<!--/--> | A federation would need someone's personal key in the middle |
| Failed transactions kept with their reason | [`attacks.mjs`](packages/client/src/attacks.mjs) | Refusals would be our word |

## What already exists

- **[Hats Protocol](https://www.hatsprotocol.xyz)** gives roles to accounts on Ethereum, with [a module for elections](https://github.com/Hats-Protocol/hats-elections-eligibility). It also has [an account for each role](https://github.com/Hats-Protocol/hats-account), which other contracts can trust. It is the closest idea we know of. Our office address differs in three ways: one vote moves it, the network's own delegated signing checks it, and its power can be given away only by a vote on the exact call.
- **Stellar multisig** lets several keys share an account. It has no offices, terms or votes, and when enough keys are lost nobody can change it.
- **Smart wallets with recovery** help a person get their own account back. A club needs its account to outlive the person.

Our part is narrower: on Stellar, an account whose signers are offices, checked by the network's own delegated authentication at the moment money moves.

## Fair questions

- **Why not a bank?** A bank keeps a list of people, and changing it can need the people who left. Where a bank serves your members well, keep it. Where they live in several countries, there may be no such bank.
- **Why not a multi-signer wallet?** Changing who signs takes signatures from the people who sign now. [The same story on an ordinary 2-of-3 account](https://glebehold.vercel.app/handover) ends with money nobody can move: the page builds that account and tries.
- **Why digital dollars?** The rule has to sit where the money sits. On Stellar the account itself can ask who holds the office, at the moment it pays.
- **What does it cost?** One handover costs <!--fact:cost_handover-->0.28 XLM<!--/--> in network fees, and founding costs <!--fact:cost_found-->1.59 XLM<!--/--> once. We charge nothing.
- **How does it spread?** Anyone who shares an account can check it, and the same page gives it seats. A contract that asks for an office brings its users with it.
- **Who pays?** Nobody has to: it is free and open source, and nothing of ours has to stay online. A paid service for federations with many branches is a possible later step, not a plan we rely on.
- **Can you change the rules?** No. There is no admin, pause or upgrade. `npm run verify` reads the deployed code and lists every function it has.

## What is real and what is not

- **Real:** the contracts, every transaction linked here, Circle's own testnet USDC, the survey of mainnet, the cases.
- **Test money:** everything runs on testnet. Notices last 30 seconds or more so you can watch one. The `mainnet` build of the contract requires three days.
- **In the Stellar Registry, on testnet:** the club contract is [published as `unverified/glebehold`](https://stellar.expert/explorer/testnet/tx/c890114821ff83e648e056c39d42f76e1367ede93c182ab3f8ec5fae84460849), with the same hash as the deployed code.
- **Not published:** `office-gate` and the client are used from this repository. There is no package on crates.io or npm.
- **Run by hand:** Kinnoski and a friend ran it on a real phone and on desktop.
- **Example:** Lucía, Víctor and Club San Miguel stand for the people we built this for.
- **Reused:** no code from earlier projects.

## Layout

```
contracts/glebehold   the club's account
contracts/registry    founds clubs from one fixed code hash
contracts/passkey     an account that is a passkey
contracts/wallet-seat an account that a wallet app signs for
contracts/office-gate one line for any contract: ask for the office
contracts/grant-desk  a contract that does
contracts/office-address an address that is an office, for contracts that never ask
outside/ownable       OpenZeppelin's example, unchanged, to show it with
packages/client       everything the site and scripts share
app                   the site
scripts               deploy, judge, verify, survey, costs
tests/browser         Playwright, against testnet
data                  cases, survey, recorded runs
```

Contracts: `stellar contract build && cargo test --workspace`. Client: `npm test`. Browser: `npm run test:browser`. Same code as deployed: `scripts/verify-deployed.sh`. <!--link:verifier-->A public verifier run by 57Blocks also rebuilt the code and got the same hashes: [club](https://sv.blocksmith.co/api/verification/v1/wasms/4451299bd37036d57bf88cd6336f25e874acb48d6c51a8fa6f87bb19b020b387.json), [office address](https://sv.blocksmith.co/api/verification/v1/wasms/888714a22433472db9c0ebbb1011324455fc8cf06cea1a35ef0474cd9c4f2d23.json), [registry](https://sv.blocksmith.co/api/verification/v1/wasms/cf1b3991ddc4a139385896ee15a081284d0c5565cbfcb9670ce429e83a67f2c3.json), [grant desk](https://sv.blocksmith.co/api/verification/v1/wasms/8963bc6b26745a930d7a767bdf27c926fc2ac747ae69b40b91eaeeda18a0e92b.json).<!--/--> [MIT](LICENSE).
