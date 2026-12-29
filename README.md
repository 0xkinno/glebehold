<div align="center">
<img src="app/public/chair.svg" width="72" alt="">

# Glebehold

### The treasurer left. The money didn't.

A shared account on Stellar that belongs to the **office**, not the person.<br>
Members vote, the office moves, and the old key stops working.

**[Watch a handover](https://glebehold.vercel.app/handover)** · [Check your shared account](https://glebehold.vercel.app/check) · [Try to rob a club](https://glebehold.vercel.app/break) · [Proof](https://glebehold.vercel.app/proof)

[![ci](https://github.com/0xkinno/glebehold/actions/workflows/ci.yml/badge.svg)](https://github.com/0xkinno/glebehold/actions/workflows/ci.yml)
[![licence](https://img.shields.io/badge/licence-MIT-5B3DF5)](LICENSE)

<a href="https://glebehold.vercel.app"><img src="docs/img/landing.jpg" width="880" alt="The Glebehold page: an empty chair in a field of strips, and the next person walking up to it"></a>
</div>

| | |
|---|---|
| Live, with nothing to install | [glebehold.vercel.app](https://glebehold.vercel.app) |
| See a whole handover in twelve seconds, then run it live | [/handover](https://glebehold.vercel.app/handover) |
| Run a handover and ten attacks from a terminal, no keys | `npm install && npm run judge` |
| Registry, founds every club from one fixed code hash | <!--link:registry-->[`CB5IE6AF4T2HM643CFTRS3LTIBA5IQKBIXLZBD3ELMSBXQPG67MKIPHN`](https://stellar.expert/explorer/testnet/contract/CB5IE6AF4T2HM643CFTRS3LTIBA5IQKBIXLZBD3ELMSBXQPG67MKIPHN)<!--/--> |
| Grant desk, a second contract that asks for the office | <!--link:desk-->[`CDCVS4DL32XGUIQONOG5K6ZRTPRICGCYGOZ6V6TELDTLYJA3T3AJRBHC`](https://stellar.expert/explorer/testnet/contract/CDCVS4DL32XGUIQONOG5K6ZRTPRICGCYGOZ6V6TELDTLYJA3T3AJRBHC)<!--/--> |

## In twenty seconds

A 2-of-3 shared account needs two of its three signers to change who signs. Lose two, and the money stays where it is for good. Glebehold makes the signer a **seat**. People come and go. The seat, the address and the money stay.

| The treasurer stops answering | Ordinary shared account | Glebehold |
|---|---|---|
| Who can replace them | Whoever holds enough of the old keys | More than half of the members |
| What the old treasurer must sign | The change, if they hold a key it needs | **Nothing** |
| Their old key | Works until it is taken off | From the deciding vote on: <!--link:held-->[refused](https://stellar.expert/explorer/testnet/tx/7a978bffb5881c67ce97d794617ccb66f158747881ed4f5bb57095a2971355cc)<!--/--> |
| The roofer | Waits | Gets 90 USDC from the new treasurer: <!--link:paid-->[paid](https://stellar.expert/explorer/testnet/tx/ec4ddee606df7b7daf5da5fbcde59969fafb614abe7c2778b47438525821a64e)<!--/--> |
| Other apps that trusted them | Each one has to be told | Need no change: <!--link:desk_refused-->[the old one is refused](https://stellar.expert/explorer/testnet/tx/8ecd3d2ea3678948a4aee07d6bbd0119212dd95d6f0a7b18ed21d8e5f4a94c70)<!--/--> |

Every link in that last column is a real transaction on Stellar's test network. [The live page](https://glebehold.vercel.app/handover) builds both accounts in front of you and tries the same thing on each.

| | |
|---|---|
| **1. How many people can your account lose?**<br><img src="docs/img/check.jpg" alt="How many signers an ordinary account can lose before nobody can change it"> | **2. Move its money to seats**<br><img src="docs/img/move.jpg" alt="Moving a shared account's money into a club: from, to, network and amount before anyone signs"> |
| **3. The old key is refused, the new one works**<br><img src="docs/img/refused.jpg" alt="The former treasurer's key refused, then the new treasurer taking the seat"> | **4. The club carries on**<br><img src="docs/img/club.jpg" alt="A club's page: who holds each office, payments and votes"> |

## How a seat moves

Picture Lucía. It is 21:10 on a Thursday, the clinic roof is leaking, the roofer wants 90 dollars tonight, and Víctor, the only person who can sign for the club's money, has stopped answering.

1. **Members vote.** Lucía proposes Mateo. Once more than half of everyone has said yes, Víctor's seat stops signing, even while the notice still runs. If fewer people vote, Víctor can sign until Mateo accepts.
2. **The person elected accepts.** One signature from Mateo's own wallet or passkey: <!--link:accepted-->[accepted](https://stellar.expert/explorer/testnet/tx/dec6f04acf1a741276744a21a7b0c2f5de39786592a0943ed9766adf583d2f82)<!--/-->. Víctor signs nothing.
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

Because the answer is on chain, any other contract can ask it too. This is the whole integration:

```rust
office_gate::require_office(&env, &club, &symbol_short!("treasurer"));
```

[`grant-desk`](contracts/grant-desk/src/lib.rs) is a separate contract that does this, live on testnet. After the vote <!--link:desk_refused-->[the old one is refused](https://stellar.expert/explorer/testnet/tx/8ecd3d2ea3678948a4aee07d6bbd0119212dd95d6f0a7b18ed21d8e5f4a94c70)<!--/--> and <!--link:desk_drawn-->[the new treasurer draws](https://stellar.expert/explorer/testnet/tx/4418283d026ceb42f5243b0c1b2a1b1fdd73b597e12d30337f4abe7683912eb3)<!--/-->, with no change to the desk. [Use it in yours](docs/USE_THE_OFFICE.md).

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

Attempts by a treasurer after more than half had voted them out, in the scripted runs we publish: <!--fact:removed-->0 of 116<!--/--> moved money.

Each of these was sent to testnet and refused in a ledger for the reason shown: by the club's contract, by the grant desk, or for the forged signature by the network's own check.

<details>
<summary><b>Open the ten attacks, each with its reason and its failed transaction</b></summary>

<!--table:attacks-->
| Attack | Reason | On chain |
|---|---|---|
| Víctor tries to spend before the notice ends: the vote is decided, nobody has the seat yet | `SeatHeld` | [refused](https://stellar.expert/explorer/testnet/tx/5eea2b9c6e682304234d4e4b52368c770f02f8b480f9b822c66c14406b4e4ab6) |
| Víctor tries the grant desk: a separate contract that asks the club who the treasurer is | `NobodyActing` | [refused](https://stellar.expert/explorer/testnet/tx/aa1baa82306e6c70c57095f68a871cb9017b306317c895800abb4fabac178d96) |
| The former treasurer pays: signs a new payment with the key that worked this morning | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/c4ab7851188a246012702853e34493db00b49cb5f6c4095c9bae4f0a04785511) |
| A payment signed before the vote: signed while in office, sent after | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/a48e9f63a07f88bcfd6268d2f3de6c2bd659f39010d44a54e42267c1cdec1734) |
| A stranger signs: pays themself | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/14b30088abc07c8ffd3152efcb9d81f626e4f0d66a908940abad0b5d8feb8e33) |
| A forged signature: names the treasurer, signed by another key | `BadSignature` | [refused](https://stellar.expert/explorer/testnet/tx/7b760786f3adf853b28c23695b72e8f0f82d601257ea32acf632105c80b625be) |
| A co-signer is removed: signed by two, one name taken off in transit | `OverMandate` | [refused](https://stellar.expert/explorer/testnet/tx/c99cdda4f1acd8c2772268f17f3b752d976cdc246c888e130d836cb3884f323e) |
| An allowance for later: two officers approve one of them to draw money later | `StandingPower` | [refused](https://stellar.expert/explorer/testnet/tx/b3c27f051d631d91504efa63300e22536cdefb2819659c79eca8f66fed0761b7) |
| Officers rewrite the rules: two officers open a motion as the club | `NotForOfficers` | [refused](https://stellar.expert/explorer/testnet/tx/aa831153b61325597fb8e99930631d83b0eb67d808e2d9b4ca80b83d91bc68f2) |
| Someone admitted late votes: joined after the motion opened | `JoinedTooLate` | [refused](https://stellar.expert/explorer/testnet/tx/d5de381171507fb070fd2f8a8c3766dc3189387614505189ea98004ab33d77d5) |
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

That makes new accounts on testnet, runs a whole handover, sends ten attacks and compares with an ordinary multisig account. It takes about two and a half minutes. `npm run verify` re-reads every transaction and the deployed code, and takes seconds.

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
| Contract tests, one of them random histories checked against a separate model | <!--fact:contract_tests-->109<!--/--> |
| Bugs planted on purpose and caught | <!--fact:planted_bugs-->57 of 57<!--/--> |
| Small automatic changes to the contract that its tests catch | <!--fact:mutants-->438 of 447<!--/--> |
| Checks in the judge run | <!--fact:judge_checks-->25 of 25<!--/--> |
| Heaviest call, as a share of what one transaction may compute | <!--fact:cost_top-->1.8%<!--/--> |
| Founding a club of five, once | <!--fact:cost_found-->1.05 XLM<!--/--> |
| One whole handover: the call, three votes, taking the seat | <!--fact:cost_handover-->0.18 XLM<!--/--> |
| Fee for the last payment of the recorded handover | <!--fact:cost_pay-->0.0015 XLM<!--/--> |

A script also ran whole handovers one after another on 28 December: <!--fact:runs-->41 runs, 2 failed<!--/-->. Those are scripted runs, not customers. The ones that failed, and the ones on earlier versions of the contract, stay in [the log](https://glebehold.vercel.app/proof).

## The problem

| What happens to real clubs | Source |
|---|---|
| 53% of 2,416 people running UK charity accounts said changing the signatories was a problem, down from 75% in 2024 | [Charity Finance Group, 2026](https://cfg.org.uk/news/banking_administration_takes_up_12_million_hours_of_charity_time_each_year) |
| A charity founded in 1724 could not use its account for almost three years after the person who dealt with the bank died. The bank also questioned a founding document | [Civil Society, April 2024](https://civilsociety.co.uk/news/centuries-old-charity-unable-to-access-bank-account-for-three-years.html) |
| A walking association said it was locked out for over two months in the middle of changing treasurer | [JournalArta, November 2026](https://journalarta.com/en/2026/11/22/dales-way-association-virgin-money-account-access/) |

A shared wallet has the same weakness. We read <!--fact:survey_read-->200,000<!--/--> mainnet accounts set up to hold USDC. Of the <!--fact:survey_shared-->50,977<!--/--> with more than one signer, <!--fact:survey_one-->3,342 (6.6%)<!--/--> could never again change who controls them after losing the heaviest signer, and <!--fact:survey_two-->50,252 (98.6%)<!--/--> after losing the two heaviest. Most have exactly three signers, which looks like a wallet's default, and many belong to services rather than clubs.

## Who it is for

1. **First: groups that already share a Stellar account.** Project teams, grant committees, community chapters, open source groups. They already hold USDC and already depend on each other's keys. [Paste your account](https://glebehold.vercel.app/check), see how many people it can lose, and move its money to seats with the signatures you have today.
2. **Next: hometown and alumni associations** whose members live in several countries, where no single bank serves everyone.
3. **Later: ordinary local clubs.** A club that uses only local cash is not ready for this, because cashing out is still a chore.

## Would it have helped?

We wrote the rules for judging a case and committed them, and then read <!--fact:cases-->42<!--/--> published cases about clubs, charities and associations. Two of them we already knew.

- In <!--fact:cases_former-->5<!--/-->, the bank wanted a signature or agreement from someone who had died, left or stopped serving. That is the problem Glebehold removes. In all of them the bank or the committee also had a second problem, so by our rule a vote alone would have settled <!--fact:cases_vote-->0<!--/-->.
- A limit would have stopped the loss in <!--fact:cases_limit-->8<!--/-->.
- **It would not have helped in <!--fact:cases_no-->34<!--/-->.** Most were a bank's own checks, mistakes or closures.

Replaying two of them in a test also showed us something we had missed: members who have died still count towards the quorum. So an empty seat can now be filled by two members after a longer notice. [FINDINGS.md](docs/FINDINGS.md) has the rest.

## How it uses Stellar

| Feature | Where | Without it |
|---|---|---|
| Delegated authentication, Protocol 27 (CAP-71) | [`__check_auth`](contracts/glebehold/src/lib.rs), [`officers.mjs`](packages/client/src/officers.mjs) | Each officer would need a separate authorization and nonce, and every wallet and tool would have to learn how this contract does it. Here it is one entry that the network defines |
| Contract accounts holding real USDC | same | Money would sit with a person |
| Member numbers inside the club's address, Protocol 30 (CAP-84) | [`duesAddress`](packages/client/src/club.mjs) | Dues would arrive with no name on them |
| Passkey signatures checked on chain | [`contracts/passkey`](contracts/passkey/src/lib.rs) | A new treasurer would need a wallet app and a recovery phrase |
| Signed messages (SEP-53) written and checked by a contract | [`contracts/wallet-seat`](contracts/wallet-seat/src/lib.rs), [paid with Varial](https://stellar.expert/explorer/testnet/tx/8468d386cec2fdd18b645d99953b923b6cf3a5ed19b289f0df5350f78edb936a) | Varial could not sign for an office |
| A club as an officer of another club, one entry deep inside another | [`branch.mjs`](scripts/branch.mjs), by script only for now, <!--link:branch_payment-->[seen here](https://stellar.expert/explorer/testnet/tx/95f6beebf925c3f10114bb050733310de782518a8700f7e797110cfae9428360)<!--/--> | A federation would need someone's personal key in the middle |
| Failed transactions kept with their reason | [`attacks.mjs`](packages/client/src/attacks.mjs) | Refusals would be our word |

## What already exists

- **[Hats Protocol](https://www.hatsprotocol.xyz)** gives roles to accounts on Ethereum, with [a module for elections](https://github.com/Hats-Protocol/hats-elections-eligibility). It is the closest idea we know of.
- **Stellar multisig** lets several keys share an account. It has no offices, terms or votes, and when enough keys are lost nobody can change it.
- **Smart wallets with recovery** help a person get their own account back. A club needs its account to outlive the person.

Our part is narrower: on Stellar, an account whose signers are offices, checked by the network's own delegated authentication at the moment money moves.

## Fair questions

- **Why not a bank?** A bank keeps a list of people, and changing it can need the people who left. Where a bank serves your members well, keep it. Where they live in several countries, there may be no such bank.
- **Why not a multi-signer wallet?** Changing who signs takes signatures from the people who sign now. [The same story on an ordinary 2-of-3 account](https://glebehold.vercel.app/handover) ends with money nobody can move: the page builds that account and tries.
- **Why digital dollars?** The rule has to sit where the money sits. On Stellar the account itself can ask who holds the office, at the moment it pays.
- **What does it cost?** One handover costs <!--fact:cost_handover-->0.18 XLM<!--/--> in network fees, and founding costs <!--fact:cost_found-->1.05 XLM<!--/--> once. We charge nothing.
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
packages/client       everything the site and scripts share
app                   the site
scripts               deploy, judge, verify, survey, costs
tests/browser         Playwright, against testnet
data                  cases, survey, recorded runs
```

Contracts: `stellar contract build && cargo test --workspace`. Client: `npm test`. Browser: `npm run test:browser`. Same code as deployed: `scripts/verify-deployed.sh`. [MIT](LICENSE).
