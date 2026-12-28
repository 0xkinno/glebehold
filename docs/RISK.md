# Who can lose what

Nobody outside our team has reviewed this code. Do not keep real money in it.

| Who | The most they can do | What stops the rest |
|---|---|---|
| A former treasurer | Nothing | Every payment asks who holds the seat at that moment |
| The treasurer, dishonest | Send their own limit, every period, until they are replaced or the term ends | `per_payment`, `per_period`. Members can empty the seat, but the notice runs first |
| Two officers together | Send the joint limit and, on top of it, what each may send alone, every period | `joint_limit` and each `per_period`, counted apart. They cannot approve allowances, change rules or call unknown contracts |
| One person voted into two seats, or into one seat and also signing for a club in another | Act as one person, but use the single limits of both seats | Officers are counted by address, and a club never counts as a second person |
| One person with **two wallets** in two seats | Act as two people | Nothing in the code. Members must know whom they elect |
| Members who win a vote: most of the votes cast, by at least two people, once enough members vote | Anything a vote can do, including spending everything | The notice, so the others see it coming |
| Someone who lets friends in to win a vote | Nothing on motions already open | People who join after a motion opens cannot vote on it |
| Whoever submits a signed payment | Remove a name, delay it, or drop it | What is left can do only what the remaining officers may do by themselves. Signatures expire |
| A contract the members permitted | Whatever two officers sign for it | Members choose which contracts, by vote |
| One officer, for another club that this club serves | A payment no larger than they may send alone here, as often as that club's own limits allow | Members of both clubs vote for it first |
| Us | Nothing | No admin, no upgrade. The registry cannot change the code it founds |
| Circle | Freeze or claw back USDC | Nothing here. That is a property of USDC |

## When a club can still get stuck

- Too few living members to reach the quorum. Members who have died count until they are voted out.
- Records unused for about four months are archived by the network. Whoever next uses one pays to bring it back; nothing is lost. Anyone can call `extend` beforehand for the account, its offices and its roll.
- The contract's code is shared by every club and has its own rent. If nobody renews it, the next person to use any club pays, about 43 XLM on testnet. We renewed it when we deployed.
- A body never goes below three members, and no vote carries on one yes. A club that sets a very low quorum can still be run by two members.

## Things to know

- A period starts with its first payment. Someone can send a full limit at the end of one and another at the start of the next.
- For offices, limits, members and permits the newest vote wins. An older one that was carried but never used cannot undo it.
- A payment by vote cannot be called back. Once it has carried, anyone can send it until its window ends, even if members have changed their minds.
- A payment signed by a treasurer who loses the seat and is later elected again works again, until its signature expires. The site's own signatures last a day at most.
- Expelling someone also empties their seat, unless a newer vote gave it to them.
- An officer need not be a member. Members may elect an accountant, or another club.
- A passkey account checks the site a signature was made for, but not the exact page address the browser reports.
- The site's wallet library brings packages with published security warnings. We found none of them in the code the site ships, but we did not write or review that library.

## Short notices

The testnet build accepts a notice of 30 seconds so that a handover can be watched. In a real club that would let a few people act before the rest look. The `mainnet` feature sets the least to three days.
