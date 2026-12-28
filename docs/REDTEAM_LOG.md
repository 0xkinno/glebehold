# What reviewers found, and what we did

These are our own reviews, done with AI agents that had not seen the code, each with one role. They are not an audit.

## Round 1, 28 December

| Found | Done |
|---|---|
| A vote carried but never used could be used later and undo a newer one | The newest vote wins, for offices, limits, members and permits |
| An expelled officer kept the seat | Expelling empties it |
| A club could be founded with no time to use a vote | A window of at least a minute, a day in the `mainnet` build |
| The site signed whatever the simulation returned | It refuses anything but the call on the screen |
| A passkey was lost on disconnect | It is kept, and offered again |
| A dropped transaction could be paid twice after a retry | The client waits until the first one can no longer land |

## Round 2, 28 December

| Found | Done |
|---|---|
| One person could pass as two by also signing for a club in another seat | A club never counts as a second person |
| Any officer of a club that serves another could spend that club's whole limit alone | No more there than they may send alone at home |
| One payment was billed 42.86 XLM for code every club shares | A payment renews only its own club's record |
| Expelling the old treasurer, or admitting the new one, could cancel the new one's election | It no longer does |
| With a tiny quorum one person could carry a vote | At least two must vote yes |
| Using another contract could start a new spending period | It does not. We had wrongly listed this as making no difference |
| A member could push an open vote off the page with many new ones | The page reads back to the oldest open vote |
| A payment shared between devices never finished if an officer was itself a club | Fixed |
| Signing a shared payment did not show how long it stays valid | Shown, and refused if longer than a day |
| Our comparison account was not really stuck: the next step of the demo changed its signers | Two separate accounts. The stuck one stays stuck |
| A published case we counted as "a vote would restore control" broke our own rule | Recoded. By our rule the count is now zero |
| A quotation in another case had been withdrawn later in the same decision | Replaced |
| The README said delegation needs Protocol 27 | Corrected: it was possible before, contract by contract |

A visitor with ten minutes and no help:

| Found | Done |
|---|---|
| The result of a payment showed further up the page, out of view | Every result appears at the foot of the window, wherever you are |
| Raw errors such as "HostError: Error(Contract, #13)" | The coin's own refusals are now in plain words too |
| Once dues were paid, the club page was wider than a phone | Fixed, and a browser test pays dues and then checks |
| A club could be founded with every office empty, or with one payment above the monthly total | Both are stopped, next to the field |
| Leaving the handover for another page lost it | It carries on. What you type when founding a club survives a reload |
| "The same loss" compared one person gone with two | The text now says what each account lost |

## Round 3, 28 December

Five reviewers, after the hold and the grant desk were added. We redeployed the contract for the first two.

| Found | Done |
|---|---|
| With a quorum above half, a vote still short of it already stopped the officer | The seat is held only when enough have voted for the result to be certain |
| With three members, a vote to expel stopped the officer but could never take effect | It cannot be called. Emptying the seat can |
| If the network's answer to a payment was lost, the page called it a failure, and someone could pay twice | Only the network's own record, or the transaction's time limit, decides |
| After the last payment of a handover, a failed read made the button pay again | What was sent is remembered. Only the read is repeated |
| Moving a shared account's money: one signature too many and the network refused it all | Only valid signatures from listed signers are sent, and only as many as it takes |
| Signatures being collected for a move were lost on a reload | They are kept on the device |
| A shared account's own key became a member that could not vote or pay alone | The page says so and asks for an address of that person's own |
| "Before and now" suggested a three-member club can lose more people than it can | It says how many, and when that is no better than before |
| The grant desk's own errors were explained with the club's words | It has its own |
| The example for other sites did not pass a type check | Fixed, and a test compares every export with its type |
| Some of our sentences claimed more than the evidence | Reworded in the README, the site and the evidence files |

Found by us in the same round:

- Two members voting at the same moment could make one vote fail. Every vote now writes the same records.
- When we restarted the unattended log for a new contract, we left out the earlier runs, two of which had failed. They are back, marked as earlier.

Known and left as they are: see [RISK.md](RISK.md).
