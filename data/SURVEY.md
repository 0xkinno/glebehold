# Mainnet survey: the question, written before the run

**Question.** Of the Stellar mainnet accounts that hold Circle's USDC and have more than one signer
with weight above zero, what share could no longer change their own signers after losing one
signer? After losing two?

**Source.** Horizon, `GET /accounts?asset=USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`,
in the order Horizon returns them, which is by account address. Addresses are public keys, so this
order has nothing to do with who owns an account or how old it is.

**Sample.** From the first address onward until 200,000 accounts have been read, or the list ends,
or 40 minutes have passed. The number read is published whichever comes first.

**Method.** For each account, take the signers with weight above zero. Remove the heaviest ones
first, since losing those does the most harm. The answer for `n` losses is yes when the weight left
is below the account's high threshold, which is what changing signers needs. A threshold of zero
is met by any one valid signature, so it is treated as 1. Accounts that cannot change signers even
with everybody present are counted apart, and are not counted as fragile.

**What it cannot show.** Many of these accounts belong to exchanges, wallets and services, not to
clubs. A second signer may be a recovery service or a hash. One person may hold several keys. The
result is about how accounts are set up, not about who has lost money.
