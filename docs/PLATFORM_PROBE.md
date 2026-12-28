# What the platform really does

Questions we had to answer with real calls before relying on a feature.

| Question | Answer |
|---|---|
| Can an account with no key pay USDC through a delegated officer? | Yes. [transaction](https://stellar.expert/explorer/testnet/tx/53afada22df333f5e968875761d26c52c061ef06704722486c2799265c7e7018), [transaction](https://stellar.expert/explorer/testnet/tx/ddc07a77e9f898a9fe102934cf6912994adfe2c5fee51448141dfa8da2b619e9) |
| Does a dues payment carry the member's number? | Yes, in the transfer event. [transaction](https://stellar.expert/explorer/testnet/tx/7523c0af2bc802b1998dd019624b34994ef4ded1f8bd9f699133f2e64314f960) |
| Can test XLM buy Circle's test USDC on the testnet market? | Yes. Every run does it |
| Can the club contract be published in the Stellar Registry? | Yes, on testnet, as `unverified/glebehold` 0.1.0: [transaction](https://stellar.expert/explorer/testnet/tx/c890114821ff83e648e056c39d42f76e1367ede93c182ab3f8ec5fae84460849). The registry returns the same hash as the deployed code. The main list needs its managers to approve |
| Can officers use another contract? | Yes, after the members permit it. Two officers founded a branch through the registry: <!--link:branch_founded-->[transaction](https://stellar.expert/explorer/testnet/tx/4d7e11bea6f3cb3ba7b52758e254276db9fc1821614b32093edb8135025d6151)<!--/--> |
| Can they use a Blend pool? | Not tried. Its official testnet pool does not list Circle's USDC, so we claim nothing |
| Can a passkey hold a seat? | Yes, with our own small `passkey` contract. On a real Android phone, 28 December 2026: [the seat taken](https://stellar.expert/explorer/testnet/tx/3f202b579715ca320d144b0a9f94de446f055b95586a37a902472aab947eb437), then [90 USDC paid](https://stellar.expert/explorer/testnet/tx/560f107cc822c5c6969346e7757677b76d6c3a1bd8e94c0b1543ac9d6c02d328). Also in Chromium with a virtual authenticator, in the browser tests. We did not try Smart Account Kit's accounts |
| Can Varial sign as an officer? | **Not yet.** Tried by hand on 28 December 2026: Varial [founded a club](https://stellar.expert/explorer/testnet/tx/01b9b794dd2243d997ae1a39daf643c22a0a607db5044955574312440f5c8828), then declined to sign its treasurer's payment. [Its code](https://github.com/stellar/freighter/blob/5a67fd84b55d79dbef43d8d4649eca59b5a9fd0a/extension/src/popup/views/SignAuthEntry/index.tsx) (version 5.55.0) only signs an authorization bound to the open account, and an officer's is bound to the club. So an officer pays with a passkey, or with the key made in the page. Founding is an ordinary transaction, and so are voting and taking a seat. We have not tried other wallet apps |
