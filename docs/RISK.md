# Who can lose what

Nobody outside our team has reviewed this code. Do not keep real money in it.

| Who | The most they can do | What stops the rest |
|---|---|---|
| The last treasurer | Nothing | Every payment asks who holds the seat at that moment |
| The treasurer, dishonest | Send their own limit until the period ends | `per_payment`, `per_period`. Members can empty the seat, but the notice runs first |
| Two officers together | Send the joint limit until the period ends | `joint_limit`. They cannot approve allowances, change rules or call unknown contracts |
| One person voted into two seats | Act as one person | Officers are counted by address, not by seat |
| One person with **two wallets** in two seats | Act as two people | Nothing in the code. Members must know whom they elect |
| A member who gathers most votes | Anything a vote can do, including spending everything | The notice, so the others see it coming |
| Someone who lets friends in to win a vote | Nothing on motions already open | People who join after a motion opens cannot vote on it |
| Whoever submits a signed payment | Remove a name, delay it, or drop it | Fewer names means less power. Signatures expire |
| A contract the members permitted | Whatever two officers sign for it | Members choose which contracts, by vote |
| Us | Nothing | No admin, no upgrade. The registry cannot change the code it founds |
| Circle | Freeze or claw back USDC | Nothing here. That is a property of USDC |

## When a club can still get stuck

- Too few living members to reach the quorum. Members who have died count until they are voted out.
- Records unused for months are archived by the network. Anyone can pay to bring them back or call `extend` beforehand; nothing is lost.
- A body never goes below three members, so a vote cannot leave one person in charge.

## Short notices

The testnet build accepts a notice of 30 seconds so that a handover can be watched. In a real club that would let a few people act before the rest look. The `mainnet` feature sets the least to three days.
