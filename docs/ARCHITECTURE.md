# How it fits together

## Contracts

**`glebehold`** is the club. It is an account: USDC sits at its address. It holds the rules, offices, seats, members and motions. It has no key. When a token asks "may this leave?", the network calls `__check_auth`, which:

1. reads the people named on the entry with `get_delegated_signers`;
2. looks up which seats they hold **now**, and refuses if any of them holds none;
3. checks what is being asked. Only a `transfer` of the club's coin, or a call to a contract the members permitted. Never the club itself, never `approve`;
4. checks the amount against one officer's limit, or the joint limit if two different people signed. A club that signs never counts as one of the two, because the same person may be signing for it;
5. calls `delegate_auth` for each, so the network checks their signatures.

`acting(office)` answers one question for anyone: who may act for this office now. It is nobody while the seat is empty, its term is over, or the vote to replace its holder is decided.

Members act by calling the contract directly: `call`, `vote`, `take_office`, `enact`, `resign`. A person elected must accept, so nobody is put in office by mistake.

**`registry`** founds clubs from one code hash, fixed when it was deployed, and remembers which addresses are real.

**`passkey`** is an account whose only signer is a passkey. It checks the challenge, the signature and that the person was present.

**`wallet-seat`** is an account for someone whose key is in a wallet app. Wallet apps cannot yet sign an authorization that belongs to another account, and an officer's belongs to the club. Many can sign a message. So this contract writes the message from the call the network is asking about, and accepts a signature on those exact words:

```
Glebehold

Pay 2 USDC
to CDMP…LTLME
from CCHP…2RMJ

Signed by seat
CA3W…3KSO
Code 259e8710…
```

A page that shows one payment and sends another gets nothing, because the network writes its own copy. The code at the end is the network's name for this one request, so a signature works once. Only the coin given when the account was opened is called USDC, and a request with no plain wording is refused. Its address follows from the wallet's, so the same wallet finds its seat on any device.

**`office-gate`** is a library, not a contract: `require_office(env, club, office)` asks `acting` and requires that person's signature.

**`grant-desk`** uses it. A donor sets money aside for an office of a club; whoever holds that office may draw it, into the club's account only.

## Client

`packages/client` is used unchanged by the site, `npm run judge` and the unattended script.

| File | Does |
|---|---|
| `chain.mjs` | Talks to the network, sends, waits, reads refusals |
| `officers.mjs` | Builds one entry with delegates, and signs it for each officer |
| `club.mjs` | Every action a club has. Before anyone signs, checks that the entry holds only the call or transfer they asked for |
| `desk.mjs` | The grant desk |
| `move.mjs` | Moves an ordinary shared account's money into a club, and collects its signatures |
| `handover.mjs`, `attacks.mjs` | The two scenarios |
| `fragility.mjs` | How many signers an ordinary account can lose |
| `passkey.mjs` | Browser passkeys |
| `wallet-seat.mjs` | Opens a wallet's seat account, and signs through the wallet's messages |

```js
import { Chain, Club, units } from "glebehold-client";
const club = new Club(new Chain(), "C…");
await club.pay("G…roofer", units("90"), [treasurer], feePayer);
```

## How votes are counted

| Business | Carries with |
|---|---|
| Who sits in an office | the quorum (at least a third of everyone), two yes votes, more yes than no |
| Money, members, limits, permits | more than half of everyone |
| An empty seat, when too few answer | two yes votes and more yes than no, after a longer notice |

## Why it is built this way

- **The seat stops when the vote is decided, not when the notice ends.** Votes cannot be changed, so once more than half of everyone has said yes, and enough have voted for the quorum, the result is known. Otherwise the notice would be a warning to spend first.
- **Every vote writes the same records.** Members vote at the same moment, and each transaction names in advance what it will write. When only the deciding vote wrote the hold, two votes landing together made one of them fail on testnet.

- **Offices are looked up when money moves, not when it is signed.** That is what makes a former officer's signature worthless.
- **A payment renews only the club's own record.** The code is shared by every club, so its rent is paid apart, at deployment.
- **A club may serve in another club.** Its members must first permit that club, and one officer alone may do no more there than at home.
- **No server.** The browser reads and writes the network directly. If the site vanished, `npm start` would replace it.
- **A refusal is sent on purpose.** Wallets normally stop a payment that would fail. We send it anyway, borrowing the resources of an honest one, so the refusal is public.
- **No shared executables (CAP-85).** Whoever owns one can change the code of every contract that uses it.
