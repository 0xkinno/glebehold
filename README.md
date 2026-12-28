<div align="center">
<img src="app/public/chair.svg" width="72" alt="">

# Glebehold

[![ci](https://github.com/0xkinno/glebehold/actions/workflows/ci.yml/badge.svg)](https://github.com/0xkinno/glebehold/actions/workflows/ci.yml)
[![licence](https://img.shields.io/badge/licence-MIT-5B3DF5)](LICENSE)

**The treasurer left. The money didn't.**

A shared account that belongs to the office, not the person. Members vote, the office moves, and the last key stops working.

<img src="docs/img/landing.jpg" width="860" alt="The Glebehold page: an empty chair in a field, and an outline of someone walking away from it">
</div>

| | |
|---|---|
| Try it | https://glebehold.vercel.app |
| Two-minute handover, no wallet needed | https://glebehold.vercel.app/handover |
| Try to rob a club | https://glebehold.vercel.app/break |
| Registry on testnet | [`CCXOV6…FILVSZ`](https://stellar.expert/explorer/testnet/contract/CCXOV6FNR4HPUAD5TFZXFOVVIZ4UOD2CI7RXLQYFHDBXBZKU36FILVSZ) |
| Every claim and its proof | [docs/PROOF.md](docs/PROOF.md) |

| | |
|---|---|
| <img src="docs/img/handover.jpg" alt="The handover, waiting for members to vote"> | <img src="docs/img/refused.jpg" alt="The last treasurer's key refused by the network"> |
| <img src="docs/img/club.jpg" alt="A club's page: who holds each office, payments and votes"> | <img src="docs/img/check.jpg" alt="How many signers an ordinary account can lose"> |

## The problem

Picture Lucía. It is 21:10 on a Thursday. The clinic roof is leaking, the roofer wants 90 dollars tonight, and the only person who can sign for the club's money has stopped answering.

| What happens to real clubs | Source |
|---|---|
| 53% of 2,416 people running UK charity accounts said changing the signatories was a problem | [Charity Finance Group, 2026](https://cfg.org.uk/news/banking_administration_takes_up_12_million_hours_of_charity_time_each_year) |
| A charity founded in 1724 could not use its account for almost three years after the person who dealt with the bank died | [Civil Society, April 2024](https://civilsociety.co.uk/news/centuries-old-charity-unable-to-access-bank-account-for-three-years.html) |
| A walking association was locked out for over two months in the middle of changing treasurer | [JournalArta, November 2026](https://journalarta.com/en/2026/11/22/dales-way-association-virgin-money-account-access/) |

A shared wallet has the same weakness. We read <!--fact:survey_read-->200,000<!--/--> mainnet accounts set up to hold USDC. Of the <!--fact:survey_shared-->50,977<!--/--> with more than one signer, <!--fact:survey_one-->3,342 (6.6%)<!--/--> could never again change who controls them after losing one signer, and <!--fact:survey_two-->50,252 (98.6%)<!--/--> after losing two.

**Who it is for.** First, hometown and alumni associations whose members live in several countries, open source and grant committees already paid in USDC, and Stellar community chapters. Ordinary local clubs come later, when cashing out is easy. We have no users yet.

## What it does

1. **Members vote.** Any member can propose a new treasurer. A notice runs first, so nobody is replaced in secret.
2. **The person elected accepts.** One signature from their own wallet or passkey, and the seat is theirs. The last holder signs nothing.
3. **The office pays.** Small bills need one officer, larger ones two, and the largest a vote. The last key is refused, even for a payment signed before the vote.

## Try it

In the browser: open [the handover](https://glebehold.vercel.app/handover) and press the buttons. Or run the site yourself:

```bash
npm install && npm start
```

To check everything from a terminal, with no keys and no wallet:

```bash
npm run judge
```

That makes new accounts on testnet, runs a whole handover, sends eight attacks and compares with an ordinary multisig account. It takes about two and a half minutes. `npm run verify` re-reads every transaction and the deployed code, and takes seconds.

## How a seat moves

```mermaid
sequenceDiagram
  actor V as Víctor, treasurer
  actor M as Members
  actor N as Mateo, elected
  participant C as The club's account
  participant U as USDC
  V->>C: signs 40 USDC and keeps it
  M->>C: call a vote, vote yes
  Note over C: the notice runs out
  N->>C: take_office, signed by Mateo
  Note over C: same transaction: Mateo in, Víctor out
  V-->>U: sends the kept payment
  U-->>C: may this leave?
  C--xV: NotInOffice
  N->>U: pays the roofer 90 USDC
  U->>C: may this leave?
  C->>N: did Mateo sign?
  C-->>U: yes, the treasurer signed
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
| Delegated authentication, Protocol 27 (CAP-71) | [`__check_auth`](contracts/glebehold/src/lib.rs), [`officers.mjs`](packages/client/src/officers.mjs) | The club would need a key of its own, and that key could be lost |
| Contract accounts holding real USDC | same | Money would sit with a person |
| Member numbers inside the club's address, Protocol 30 (CAP-84) | [`duesAddress`](packages/client/src/club.mjs) | Dues would arrive with no name on them |
| Passkey signatures checked on chain | [`contracts/passkey`](contracts/passkey/src/lib.rs) | A new treasurer would need a wallet app and a recovery phrase |
| A club as an officer of another club, one entry deep inside another | [`branch.mjs`](scripts/branch.mjs), [seen here](https://stellar.expert/explorer/testnet/tx/17275dbf9a8cd3b9ec200c8a2f66ac4d93719981311f1f473c04d10e3004e433) | A federation would need someone's personal key in the middle |
| Failed transactions kept with their reason | [`attacks.mjs`](packages/client/src/attacks.mjs) | Refusals would be our word |

## What it refuses

Each of these was sent to testnet and refused in a ledger, by the contract, for the reason shown.

| Attack | Reason | On chain |
|---|---|---|
| The last treasurer pays: signs a new payment with the key that worked this morning | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/4dabeb52bfef791c2d6d5ca1257cf8265d803d3d6022219a556f0e20b1f00666) |
| A payment signed before the vote: was signed while in office, sent after | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/acba20bdd7f88302fa1f4352758fbe1acd5f785d1ad3663d21c9fbf102388717) |
| A stranger signs: pays themself | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/e1463911a2a56e8b6d6b17a027e5ab031a09678d7c36079caa13313dd600901f) |
| A forged signature: names the treasurer, signed by another key | `BadSignature` | [refused](https://stellar.expert/explorer/testnet/tx/caad44bd2745cd9e3df93e07836d1254601ff4498161dfd9db9376ddcecef7f5) |
| A co-signer is removed: 150 USDC signed by two, one name taken off in transit | `OverMandate` | [refused](https://stellar.expert/explorer/testnet/tx/28042588905f57260bd35e5e3b97304374272f4a18450fde2d0eb85df7dfe89c) |
| An allowance for later: two officers approve one of them to draw money later | `StandingPower` | [refused](https://stellar.expert/explorer/testnet/tx/202c2974a8a2211f1071723ecd5f348c200ad20342e75f517058ff78a903e233) |
| Officers rewrite the rules: two officers open a motion as the club | `NotForOfficers` | [refused](https://stellar.expert/explorer/testnet/tx/da0d90dfc9b6136d4defc3e3588f3215db8c17317d426ade961d33ea7f85a5c5) |
| Someone admitted late votes: joined after the motion opened | `JoinedTooLate` | [refused](https://stellar.expert/explorer/testnet/tx/0ad6b9e8fc2c6ccde0433cae3e673d669be9976ea45c1a762678a22a0dd623e5) |

What it does **not** stop: one person with two wallets who is voted into two offices; a treasurer spending up to their own limit; a majority that votes badly. More in [RISK.md](docs/RISK.md).

## Measured

| | |
|---|---|
| Contract tests, one of them random histories checked against a separate model | <!--fact:contract_tests-->54<!--/--> |
| Bugs planted on purpose and caught | <!--fact:planted_bugs-->18 of 18<!--/--> |
| Small automatic changes to the contract that its tests catch | <!--fact:mutants-->258 of 261<!--/--> |
| Checks in the judge run | <!--fact:judge_checks-->21 of 21<!--/--> |
| Heaviest call, as a share of what one transaction may compute | <!--fact:cost_top-->1.6%<!--/--> |
| Fee for the last payment of a handover | <!--fact:cost_pay-->0.0014 XLM<!--/--> |

A script also runs a whole handover about every ten minutes. Those are scripted runs, not customers, and the ones that fail stay in [the log](https://glebehold.vercel.app/proof).

## Would it have helped?

We wrote the rules for judging a case, committed them, and then read <!--fact:cases-->42<!--/--> published cases about clubs, charities and associations.

- A vote would have restored control in <!--fact:cases_vote-->2<!--/-->.
- A limit would have stopped the loss in <!--fact:cases_limit-->8<!--/-->.
- **It would not have helped in <!--fact:cases_no-->32<!--/-->.** Most were a bank's own checks, mistakes or closures.

Replaying them also showed us something we had missed: members who have died still count towards the quorum. A club that expects to lose touch with people should choose the lower one. [FINDINGS.md](docs/FINDINGS.md) has the rest.

## What already exists

- **[Hats Protocol](https://www.hatsprotocol.xyz)** gives roles to accounts on Ethereum, elections included. It is the closest idea we know of.
- **Stellar multisig** lets several keys share an account. It has no offices, terms or votes, and when enough keys are lost nobody can change it.
- **Smart wallets with recovery** help a person get their own account back. A club needs its account to outlive the person.

Our part is narrower: on Stellar, an account whose signers are offices, checked by the network's own delegated authentication at the moment money moves.

## Judging criteria

| In the organisers' words | Where to look |
|---|---|
| "Does it build, run and do what your README says?" | `npm run judge`, `npm run verify`, [the handover](https://glebehold.vercel.app/handover) |
| "Is this new for Stellar, or a real twist on a known idea?" | [What already exists](#what-already-exists), [`__check_auth`](contracts/glebehold/src/lib.rs) |
| "Who is it for, and would they actually use it?" | [The problem](#the-problem), [the cases](https://glebehold.vercel.app/cases) |
| "Would another developer trust it and build on it?" | [ARCHITECTURE.md](docs/ARCHITECTURE.md), [EVIDENCE.md](docs/EVIDENCE.md), [`packages/client`](packages/client) with types |

## What is real and what is not

- **Real:** the contracts, every transaction linked here, Circle's own testnet USDC, the survey of mainnet, the cases.
- **Test money:** everything runs on testnet. Notices last 30 seconds or more so you can watch one. The `mainnet` build of the contract requires three days.
- **Example:** Lucía, Víctor and Club San Miguel stand for the people we built this for.
- **Not done:** nobody outside our team has reviewed the contracts. We have no users. Few wallets accept member addresses (`W…`) yet, so the site pays one for you. Which wallet apps can sign as an officer is listed in [PLATFORM_PROBE.md](docs/PLATFORM_PROBE.md); a passkey and the in-page wallet both can.
- **Reused:** no code from earlier projects.

## Layout

```
contracts/glebehold   the club's account
contracts/registry    founds clubs from one fixed code hash
contracts/passkey     an account that is a passkey
packages/client       everything the site and scripts share
app                   the site
scripts               deploy, judge, verify, survey, costs
data                  cases, survey, recorded runs
```

Contracts: `cargo test --workspace`. Client: `npm test`. Same code as deployed: `scripts/verify-deployed.sh`. [MIT](LICENSE).
