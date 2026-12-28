# How it fits together

## Contracts

**`glebehold`** is the club. It is an account: USDC sits at its address. It holds the rules, offices, seats, members and motions. It has no key. When a token asks "may this leave?", the network calls `__check_auth`, which:

1. reads the people named on the entry with `get_delegated_signers`;
2. looks up which seats they hold **now**, and refuses if any of them holds none;
3. checks what is being asked. Only a `transfer` of the club's coin, or a call to a contract the members permitted. Never the club itself, never `approve`;
4. checks the amount against one officer's limit, or the joint limit if two different people signed. A club that signs never counts as one of the two, because the same person may be signing for it;
5. calls `delegate_auth` for each, so the network checks their signatures.

Members act by calling the contract directly: `call`, `vote`, `take_office`, `enact`, `resign`. A person elected must accept, so nobody is put in office by mistake.

**`registry`** founds clubs from one code hash, fixed when it was deployed, and remembers which addresses are real.

**`passkey`** is an account whose only signer is a passkey. It checks the challenge, the signature and that the person was present.

## Client

`packages/client` is used unchanged by the site, `npm run judge` and the unattended script.

| File | Does |
|---|---|
| `chain.mjs` | Talks to the network, sends, waits, reads refusals |
| `officers.mjs` | Builds one entry with delegates, and signs it for each officer |
| `club.mjs` | Every action a club has. Before anyone signs, checks that the entry holds only the call or transfer they asked for |
| `handover.mjs`, `attacks.mjs` | The two scenarios |
| `fragility.mjs` | How many signers an ordinary account can lose |
| `passkey.mjs` | Browser passkeys |

```js
import { Chain, Club, units } from "glebehold-client";
const club = new Club(new Chain(), "C…");
await club.pay("G…roofer", units("90"), [treasurer], feePayer);
```

## Why it is built this way

- **Offices are looked up when money moves, not when it is signed.** That is what makes a former officer's signature worthless.
- **A payment renews only the club's own record.** The code is shared by every club, so its rent is paid apart, at deployment.
- **A club may serve in another club.** Its members must first permit that club, and one officer alone may do no more there than at home.
- **No server.** The browser reads and writes the network directly. If the site vanished, `npm start` would replace it.
- **A refusal is sent on purpose.** Wallets normally stop a payment that would fail. We send it anyway, borrowing the resources of an honest one, so the refusal is public.
- **No shared executables (CAP-85).** Whoever owns one can change the code of every contract that uses it.
