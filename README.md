<div align="center">
<img src="app/public/chair.svg" width="72" alt="">

# Glebehold

[![ci](https://github.com/0xkinno/glebehold/actions/workflows/ci.yml/badge.svg)](https://github.com/0xkinno/glebehold/actions/workflows/ci.yml)
[![licence](https://img.shields.io/badge/licence-MIT-5B3DF5)](LICENSE)

**The treasurer left. The money didn't.**

A shared account that belongs to the office, not the person. Members vote, the office moves, and the old key stops working.

<img src="docs/img/landing.jpg" width="860" alt="The Glebehold page: an empty chair in a field, and an outline of someone walking away from it">
</div>

| | |
|---|---|
| Try it | https://glebehold.vercel.app |
| A finished handover, playable at once. Then run it live, no wallet needed | https://glebehold.vercel.app/handover |
| Bring a shared account and move its money in | https://glebehold.vercel.app/check |
| Try to rob a club | https://glebehold.vercel.app/break |
| Registry on testnet | <!--link:registry-->[`CBULQFP4DZ5LZIGZSAHW77CNCJJURRMRRN2AAS4YUXHWGGKPJCPMOGBL`](https://stellar.expert/explorer/testnet/contract/CBULQFP4DZ5LZIGZSAHW77CNCJJURRMRRN2AAS4YUXHWGGKPJCPMOGBL)<!--/--> |
| Grant desk on testnet, a second contract that asks for the office | <!--link:desk-->[`CCLJGFQYZLFXPPEKD2GRRCNGMEERG6A26OUPKJ6WI73DXNXZV3AEHYXU`](https://stellar.expert/explorer/testnet/contract/CCLJGFQYZLFXPPEKD2GRRCNGMEERG6A26OUPKJ6WI73DXNXZV3AEHYXU)<!--/--> |
| The main claims and their proof | [docs/PROOF.md](docs/PROOF.md) |

| | |
|---|---|
| <img src="docs/img/handover.jpg" alt="The handover, waiting for members to vote"> | <img src="docs/img/refused.jpg" alt="The former treasurer's key refused by the network"> |
| <img src="docs/img/club.jpg" alt="A club's page: who holds each office, payments and votes"> | <img src="docs/img/check.jpg" alt="How many signers an ordinary account can lose"> |
| <img src="docs/img/move.jpg" alt="Moving a shared account's money into a club: from, to, network and amount before anyone signs"> | |

## The problem

Picture Lucía. It is 21:10 on a Thursday. The clinic roof is leaking, the roofer wants 90 dollars tonight, and the only person who can sign for the club's money has stopped answering.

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

We have no users yet.

## Three lines

- **The gap.** Protocol 27 lets an account accept other accounts as its signers. It does not say who should hold that power next, or how it moves. [Stellar's own page on it](https://developers.stellar.org/docs/build/smart-contracts/example-contracts/delegate-auth).
- **One line to add to your contract.** `office_gate::require_office(&env, &club, &symbol_short!("treasurer"))`. [How to use it](docs/USE_THE_OFFICE.md).
- **A contract that already uses it.** [`grant-desk`](contracts/grant-desk/src/lib.rs), live on testnet: <!--link:desk-->[`CCLJGFQYZLFXPPEKD2GRRCNGMEERG6A26OUPKJ6WI73DXNXZV3AEHYXU`](https://stellar.expert/explorer/testnet/contract/CCLJGFQYZLFXPPEKD2GRRCNGMEERG6A26OUPKJ6WI73DXNXZV3AEHYXU)<!--/-->. After the vote <!--link:desk_refused-->[the old one is refused](https://stellar.expert/explorer/testnet/tx/dd05b1de43ab659dcbf84a2f1565801369a472eadd492efbfcbe3e7258dd8629)<!--/--> and <!--link:desk_drawn-->[the new treasurer draws](https://stellar.expert/explorer/testnet/tx/4ff8e64df8d91454e1ce42d1640af8586eb43e8f506833822b57e3c0ca7cdade)<!--/-->, with no change to the desk.

Without our code, the network can still check a signature, but nothing says who holds the office.

## What it does

1. **Members vote.** Any member can propose a new treasurer. Once more than half of everyone has said yes, the old one stops signing, <!--link:held-->[refused](https://stellar.expert/explorer/testnet/tx/0a463dc51263d18c1b622aaee57cc87b64531cf4618c82fb8bb24400ea8ac60c)<!--/--> even while the notice still runs. If fewer people vote, the old one can sign until the new one accepts.
2. **The person elected accepts.** One signature from their own wallet or passkey, and the seat is theirs, <!--link:accepted-->[accepted](https://stellar.expert/explorer/testnet/tx/9df7fbdc7344750b02d882c31fc8fc0868a1a5fdd28f12d20105de0f218d2f9e)<!--/-->. The last holder signs nothing.
3. **The office pays.** Small bills need one officer, larger ones two, and the largest a vote. The roofer is <!--link:paid-->[paid](https://stellar.expert/explorer/testnet/tx/477b35cdc5c1a7f310ada8c5e7a0cffc7df336901102da6ee15f6361a344f238)<!--/-->. Signatures needed from the last treasurer: 0.
4. **Everything else follows.** Hand over the office once, and every app that asks for the office follows.

## How to run

In the browser, with nothing to install: open [the handover](https://glebehold.vercel.app/handover) and press "Play the recorded run" or "Run it live". Or run the site yourself, with Node 22.12 or later:

```bash
npm install && npm start
```

To check everything from a terminal, with no keys and no wallet:

```bash
npm run judge
```

That makes new accounts on testnet, runs a whole handover, sends ten attacks and compares with an ordinary multisig account. It takes about two and a half minutes. `npm run verify` re-reads every transaction and the deployed code, and takes seconds.

## How a seat moves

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

Who holds which key:

```mermaid
flowchart LR
  subgraph Browser
    K[Officer's wallet or passkey] -->|signs| E[one delegated entry]
  end
  E --> T[USDC contract]
  T -->|asks| C[Club account<br>no key, no admin, no upgrade]
  C -->|who holds the office now?| S[(Seats)]
  C -->|asks each one named| K2[Officer's own account]
  G[Any contract that uses office-gate] -->|who acts for this office?| C
  R[Registry] -->|founds from one fixed hash| C
```

One delegated entry, as the network sees it:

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

## How it uses Stellar

| Feature | Where | Without it |
|---|---|---|
| Delegated authentication, Protocol 27 (CAP-71) | [`__check_auth`](contracts/glebehold/src/lib.rs), [`officers.mjs`](packages/client/src/officers.mjs) | Each officer would need a separate authorization and nonce, and every wallet and tool would have to learn how this contract does it. Here it is one entry that the network defines |
| Contract accounts holding real USDC | same | Money would sit with a person |
| Member numbers inside the club's address, Protocol 30 (CAP-84) | [`duesAddress`](packages/client/src/club.mjs) | Dues would arrive with no name on them |
| Passkey signatures checked on chain | [`contracts/passkey`](contracts/passkey/src/lib.rs) | A new treasurer would need a wallet app and a recovery phrase |
| A club as an officer of another club, one entry deep inside another | [`branch.mjs`](scripts/branch.mjs), by script only for now, <!--link:branch_payment-->[seen here](https://stellar.expert/explorer/testnet/tx/db7f9b2d8b7192d92020eb7b8c945e7f8f39cd2a2d2b8fb222ee6d25e616a97b)<!--/--> | A federation would need someone's personal key in the middle |
| Failed transactions kept with their reason | [`attacks.mjs`](packages/client/src/attacks.mjs) | Refusals would be our word |

## What it refuses

Attempts by a treasurer after more than half had voted them out, in the scripted runs we publish: <!--fact:removed-->0 of 104<!--/--> moved money.

Each of these was sent to testnet and refused in a ledger for the reason shown: by the club's contract, by the grant desk, or for the forged signature by the network's own check.

<!--table:attacks-->
| Attack | Reason | On chain |
|---|---|---|
| Víctor tries to spend before the notice ends: the vote is decided, nobody has the seat yet | `SeatHeld` | [refused](https://stellar.expert/explorer/testnet/tx/44d7ea2d1c78be44164ee898eb10d49ba3ee2c3dbb71a3ace2de9341cea4deb5) |
| Víctor tries the grant desk: a separate contract that asks the club who the treasurer is | `NobodyActing` | [refused](https://stellar.expert/explorer/testnet/tx/a191ce50ffaf01ae3a5da884249bd278f7983c53a125205f6a1543d1478ecf32) |
| The former treasurer pays: signs a new payment with the key that worked this morning | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/6237c9fb8a9aca67d593d170d9986bc500f98c72e3a33bb0b213b163123b08c5) |
| A payment signed before the vote: signed while in office, sent after | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/f2cbdbfdec690a531a2668faa35f84fd7a261ca1928cdf05109b6bce68f4cb82) |
| A stranger signs: pays themself | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/e710020bc9d4c3516a98e10f972755b06a0fd55016fc2bb8dba522db50ab6950) |
| A forged signature: names the treasurer, signed by another key | `BadSignature` | [refused](https://stellar.expert/explorer/testnet/tx/487c254266bc3fc86842ae88dd6179311ef21798af255efcbef14451733c544c) |
| A co-signer is removed: signed by two, one name taken off in transit | `OverMandate` | [refused](https://stellar.expert/explorer/testnet/tx/eebbbdc453010dfe0bf4e4f5692c16aadbab7db4d9a46b3c33cd4f4eaaffb4a3) |
| An allowance for later: two officers approve one of them to draw money later | `StandingPower` | [refused](https://stellar.expert/explorer/testnet/tx/2bc1ad3cd8b344c81bb7f1b051a3208a388e2c2ee319f4fc2eba65c6822a9061) |
| Officers rewrite the rules: two officers open a motion as the club | `NotForOfficers` | [refused](https://stellar.expert/explorer/testnet/tx/171e05a01fef7a8bd9be0d6c3fa4af15769feff79c938aa12a20a5992823e361) |
| Someone admitted late votes: joined after the motion opened | `JoinedTooLate` | [refused](https://stellar.expert/explorer/testnet/tx/ed6400d26aa94c5c86695f494dd81e11f70bbecb66d98bcad3ac95bacfd7407b) |
<!--/-->

What it does **not** stop: one person with two wallets who is voted into two offices; officers spending up to their limits; a majority that votes badly. More in [RISK.md](docs/RISK.md).

## Measured

| | |
|---|---|
| Contract tests, one of them random histories checked against a separate model | <!--fact:contract_tests-->95<!--/--> |
| Bugs planted on purpose and caught | <!--fact:planted_bugs-->41 of 41<!--/--> |
| Small automatic changes to the contract that its tests catch | <!--fact:mutants-->360 of 368<!--/--> |
| Checks in the judge run | <!--fact:judge_checks-->25 of 25<!--/--> |
| Heaviest call, as a share of what one transaction may compute | <!--fact:cost_top-->1.8%<!--/--> |
| Founding a club of five, once | <!--fact:cost_found-->0.98 XLM<!--/--> |
| One whole handover: the call, three votes, taking the seat | <!--fact:cost_handover-->0.17 XLM<!--/--> |
| Fee for the last payment of the recorded handover | <!--fact:cost_pay-->0.0015 XLM<!--/--> |

A script also runs a whole handover, about every ten minutes since 28 December: <!--fact:runs-->38 runs, 2 failed<!--/-->. Those are scripted runs, not customers. The ones that failed, and the ones on earlier versions of the contract, stay in [the log](https://glebehold.vercel.app/proof).

## Fair questions

- **Why not a bank?** A bank keeps a list of people, and changing it can need the people who left. Where a bank serves your members well, keep it. Where they live in several countries, there may be no such bank.
- **Why not a multi-signer wallet?** Changing who signs takes signatures from the people who sign now. [The same story on an ordinary 2-of-3 account](https://glebehold.vercel.app/handover) ends with money nobody can move: the page builds that account and tries.
- **Why digital dollars?** The rule has to sit where the money sits. On Stellar the account itself can ask who holds the office, at the moment it pays.
- **What does it cost?** One handover costs <!--fact:cost_handover-->0.17 XLM<!--/--> in network fees, and founding costs <!--fact:cost_found-->0.98 XLM<!--/--> once. We charge nothing.
- **How does it spread?** Anyone who shares an account can check it, and the same page gives it seats. A contract that asks for an office brings its users with it.
- **Who pays?** Nobody has to: it is free and open source, and nothing of ours has to stay online. A paid service for federations with many branches is a possible later step, not a plan we rely on.
- **Can you change the rules?** No. There is no admin, pause or upgrade. `npm run verify` reads the deployed code and lists every function it has.

## Would it have helped?

We wrote the rules for judging a case and committed them, and then read <!--fact:cases-->42<!--/--> published cases about clubs, charities and associations. Two of them we already knew.

- In <!--fact:cases_former-->5<!--/-->, the bank wanted a signature or agreement from someone who had died, left or stopped serving. That is the problem Glebehold removes. In all of them the bank or the committee also had a second problem, so by our rule a vote alone would have settled <!--fact:cases_vote-->0<!--/-->.
- A limit would have stopped the loss in <!--fact:cases_limit-->8<!--/-->.
- **It would not have helped in <!--fact:cases_no-->34<!--/-->.** Most were a bank's own checks, mistakes or closures.

Replaying two of them in a test also showed us something we had missed: members who have died still count towards the quorum. So an empty seat can now be filled by two members after a longer notice. [FINDINGS.md](docs/FINDINGS.md) has the rest.

## What already exists

- **[Hats Protocol](https://www.hatsprotocol.xyz)** gives roles to accounts on Ethereum, with [a module for elections](https://github.com/Hats-Protocol/hats-elections-eligibility). It is the closest idea we know of.
- **Stellar multisig** lets several keys share an account. It has no offices, terms or votes, and when enough keys are lost nobody can change it.
- **Smart wallets with recovery** help a person get their own account back. A club needs its account to outlive the person.

Our part is narrower: on Stellar, an account whose signers are offices, checked by the network's own delegated authentication at the moment money moves.

## Judging criteria

| In the organisers' words | Where to look |
|---|---|
| "Does it build, run and do what your README says?" | `npm run judge`, `npm run verify`, [the handover](https://glebehold.vercel.app/handover) |
| "Is this new for Stellar, or a real twist on a known idea?" | [What already exists](#what-already-exists), [`__check_auth`](contracts/glebehold/src/lib.rs) |
| "Who is it for, and would they actually use it?" | [The problem](#the-problem), [the cases](https://glebehold.vercel.app/cases) |
| "Would another developer trust it and build on it?" | [ARCHITECTURE.md](docs/ARCHITECTURE.md), [EVIDENCE.md](docs/EVIDENCE.md), [what reviewers found](docs/REDTEAM_LOG.md), [`packages/client`](packages/client) with types |

## What is real and what is not

- **Real:** the contracts, every transaction linked here, Circle's own testnet USDC, the survey of mainnet, the cases.
- **Test money:** everything runs on testnet. Notices last 30 seconds or more so you can watch one. The `mainnet` build of the contract requires three days.
- **Not published:** `office-gate` and the client are used from this repository. There is no package on crates.io or npm.
- **Example:** Lucía, Víctor and Club San Miguel stand for the people we built this for.
- **Not done:** nobody outside our team has reviewed the contracts. We have no users. We have not found a wallet app that accepts member addresses (`W…`) yet, so the site pays one for you. We do not know yet which wallet apps can sign as an officer; a passkey and the in-page wallet both can.
- **Reused:** no code from earlier projects.

## Layout

```
contracts/glebehold   the club's account
contracts/registry    founds clubs from one fixed code hash
contracts/passkey     an account that is a passkey
contracts/office-gate one line for any contract: ask for the office
contracts/grant-desk  a contract that does
packages/client       everything the site and scripts share
app                   the site
scripts               deploy, judge, verify, survey, costs
tests/browser         Playwright, against testnet
data                  cases, survey, recorded runs
```

Contracts: `stellar contract build && cargo test --workspace`. Client: `npm test`. Browser: `npm run test:browser`. Same code as deployed: `scripts/verify-deployed.sh`. [MIT](LICENSE).
