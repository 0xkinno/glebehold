# Who can lose what

Nobody outside our team has reviewed this code. Do not keep real money in it.

| Who | The most they can do | What stops the rest |
|---|---|---|
| A former treasurer | Nothing | Every payment asks who holds the seat at that moment |
| The treasurer, dishonest | Send their own limit, every period, until a vote is decided or the term ends | `per_payment`, `per_period`. Once more than half of all members have voted to replace them, the seat stops signing, before the notice ends |
| Two officers together | Send the joint limit and, on top of it, what each may send alone, every period | `joint_limit` and each `per_period`, counted apart. They cannot approve allowances, change rules or call unknown contracts |
| One person voted into two seats, or into one seat and also signing for a club in another | Act as one person, but use the single limits of both seats | Officers are counted by address, and a club never counts as a second person |
| One person with **two wallets** in two seats | Act as two people | Nothing in the code. Members must know whom they elect |
| More than half of all members | Anything a vote can do, including spending everything | The notice, so the others see it coming. With exactly three members, more than half means two |
| Fewer than half of the members, when others do not answer | Choose who sits, if at least a third of everyone votes, at least two say yes and more say yes than no | Money, members, limits and permits always need more than half of everyone |
| Any two members, when a seat is empty and nobody else answers | Fill that seat, with its limits | A longer notice, thirty days at least in the `mainnet` build. The members can still remove that officer by a normal vote |
| Someone who lets friends in to win a vote | Nothing on motions already open | People who join after a motion opens cannot vote on it |
| Whoever submits a signed payment | Remove a name, delay it, or drop it | What is left can do only what the remaining officers may do by themselves. Signatures expire |
| A contract the members permitted | Whatever two officers sign for it | Members choose which contracts, by vote |
| One officer, for another club that this club serves | A payment no larger than they may send alone here, as often as that club's own limits allow | Members of both clubs vote for it first |
| The holder of an office that has an address of its own | Use every call on that address's list, as much as they like, while in office. `mint` on the list means unlimited minting | The list is short and fixed. Calls that give the power away are left off it by the site, and then need a vote on the exact call. Once the vote to replace the holder is decided, the address refuses them |
| Us | Nothing | No admin, no upgrade. The registry cannot change the code it founds |
| Circle | Freeze or claw back USDC | Nothing here. That is a property of USDC |

## When a club can still get stuck

- Members who have died count until they are voted out. An empty seat can still be filled by two members after the longer notice. Moving money by vote, or removing the people who have died, needs more than half of everyone, so a club that has lost half its members can fill seats and pay within limits but not change itself.
- Records unused for about four months are archived by the network. Whoever next uses one pays to bring it back; nothing is lost. Anyone can call `extend` beforehand for the account, its offices and its roll.
- The contract's code is shared by every club and has its own rent. If nobody renews it, the next person to use any club pays, about 43 XLM on testnet. We renewed it when we deployed.
- If the person elected is expelled by a newer vote, the sitting officer can sign again, even if an older vote for somebody else also carried. That other person can take the seat at once.
- A body never goes below three members, so with three a vote to expel cannot be called. Emptying that person's seat can. No vote carries on one yes.

## An address that is an office

- **The list cannot be changed later.** To change it, make a new address and have the members vote to hand the power over.
- **A listed power is a whole power.** There are no limits on amounts, as there are for payments. List only what one person may do without asking.
- **The contract does not check the list for you.** The site will not add `set_admin`, `set_owner`, `transfer_ownership`, `upgrade`, `approve`, `grant_role` and others like them. Somebody who makes the address another way can add them, and names we do not know can do the same harm. Read the list before you trust an address.
- **A vote for one exact call stays allowed until it is used**, or until the members vote to forbid it. It works once. The same call again needs another vote.
- **Members vote on an address, not on words.** The site shows the words only if they were written down and lead to that same address. If it says nobody has said what a vote allows, vote no.
- **If the club can never vote again, the power stays with the office.** Whoever sits there keeps the listed calls until the term ends, and nothing else can be done with it.
- **As the signer of a smart account**, the list needs one entry: `__check_auth` on that account. It lets the holder approve anything that account's own rule allows, so that rule has to be narrow.
- **OpenZeppelin's Ownable moves in two steps.** The office has to accept, so `accept_ownership` is on the list. It can only take power in, never give it away.

## Things to know

- A period starts with its first payment and ends at a fixed time. Up to twice a limit can leave around that moment.
- A new treasurer inherits what the last one used in the period.
- When a vote is decided but nobody takes the seat, the old officer can sign again once the motion's window has ended, if their term has not.
- The founder names the first officers, who do not sign for it. Later ones must accept.
- A contract that asks for an office must already trust the club's address. A false club can answer whatever it likes. `is_glebehold` in our registry is the check.
- For offices, limits, members and permits the newest vote wins. An older one that was carried but never used cannot undo it.
- A payment by vote cannot be called back. Once it has carried, anyone can send it until its window ends, even if members have changed their minds.
- A payment signed by a treasurer who loses the seat and is later elected again works again, until its signature expires. The site's own signatures last a day at most.
- Expelling someone also empties their seat, unless a newer vote gave it to them.
- An officer need not be a member. Members may elect an accountant, or another club.
- A passkey account checks the site a signature was made for, but not the exact page address the browser reports.
- A wallet shows an officer's payment as a message, not on its usual payment screen, and may run the lines together. The amount, the receiver and the club are written in it.
- A wallet's seat account trusts the page that opens it for one thing: which coin is called USDC. Anyone can read it back with `coin`.
- The site's wallet library brings packages with published security warnings. We found none of them in the code the site ships, but we did not write or review that library.

## Short notices

The testnet build accepts a notice of 30 seconds so that a handover can be watched. In a real club that would let a few people act before the rest look. The `mainnet` feature sets the least to three days, and to thirty for filling an empty seat.
