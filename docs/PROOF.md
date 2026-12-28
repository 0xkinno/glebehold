# Claims and proof

`npm run verify` asks the network about every transaction on this page. All of it is on testnet.

| Claim | Proof |
|---|---|
| The deployed code is the code in this repository | `scripts/verify-deployed.sh`, run in CI. Club code hash <!--link:club_code-->`d7e83d484b54f237798850eaf0e3a6c9839a3ab756c69b01a403b780920d7e40`<!--/--> |
| Every club runs that code | The registry <!--link:registry-->[`CBULQFP4DZ5LZIGZSAHW77CNCJJURRMRRN2AAS4YUXHWGGKPJCPMOGBL`](https://stellar.expert/explorer/testnet/contract/CBULQFP4DZ5LZIGZSAHW77CNCJJURRMRRN2AAS4YUXHWGGKPJCPMOGBL)<!--/--> stores the hash at deployment and has no way to change it |
| The treasurer stops signing when the vote is decided, before the notice ends | "Víctor tries to spend before the notice ends" below |
| A contract nobody told about the vote refuses them too | "Víctor tries the grant desk" below. The desk: <!--link:desk-->[`CCLJGFQYZLFXPPEKD2GRRCNGMEERG6A26OUPKJ6WI73DXNXZV3AEHYXU`](https://stellar.expert/explorer/testnet/contract/CCLJGFQYZLFXPPEKD2GRRCNGMEERG6A26OUPKJ6WI73DXNXZV3AEHYXU)<!--/--> |
| A former treasurer's key stays refused after the handover | "The former treasurer pays" under the attacks |
| So does a payment signed before the vote | "A payment signed before the vote" under the attacks |
| Nobody asked Víctor for anything | After the vote, the only transactions Víctor signs are the refused ones |
| No admin, no pause and no upgrade | `npm run verify` downloads the deployed code, lists every function it has, and checks that it never calls the network's upgrade function |
| Nothing of ours has to stay online | The browser test finishes a live handover with our own site cut off. `npm run judge` never touches the site |
| The case rules came before the cases | `git log --stat -- data/CODING_RULES.md data/cases.json` |

## One recorded handover, club <!--link:recorded_club-->`CCYRTF4DZTFA7YP3BHIXMFMVBFEEKKBU66YSTOA5VJFBCHFDRBAQ2TPQ`<!--/-->

<!--table:handover-->
| Step | Result | On chain |
|---|---|---|
| Five members and two suppliers get accounts | done | [transaction](https://stellar.expert/explorer/testnet/tx/d917521fb77eb670a508b03e2edc2787ed52e5f8646d4e7fe64709504f1aae4f) |
| The club is founded | done | [transaction](https://stellar.expert/explorer/testnet/tx/4ea4a2970c33113eda04d682fa68ce2c5cda464e9ff40f83303eea2cee06ab4b) |
| Money goes in | done | [transaction](https://stellar.expert/explorer/testnet/tx/e39051af51a372c42be1490420de220996f54433efa6970dfb0d7b8851c8aa3d) |
| A donor sets money aside for the roof | done | [transaction](https://stellar.expert/explorer/testnet/tx/5c09c33fadeb357e1dca52ab515af4036dd34ec04a9a55702f97084e633041ab) |
| Víctor pays the clinic's supplier | done | [transaction](https://stellar.expert/explorer/testnet/tx/66527a03369ca15f54367e26b60440958049632d1e6d815703c00d5d57517e29) |
| Lucía calls a vote: Mateo for treasurer | done | [transaction](https://stellar.expert/explorer/testnet/tx/6780e48b90c89802ea3585a8c74d15713d4e4b677a884e3f8698801c5dbea9f3) |
| Lucía votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/873b9c000623ca15ac00d0cc6ade96d368b677309af855bbbec1ef62c1d61142) |
| Inés votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/c73e20df0c92761b0ffec58229dfd5f8151579ea976747b42e32f7899c9936ef) |
| Daniel votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/19e493520833f87b884097956292db75ffc08b17b54dc0a13d0faea8f305bd94) |
| Víctor tries to spend before the notice ends | refused, `SeatHeld` | [transaction](https://stellar.expert/explorer/testnet/tx/0a463dc51263d18c1b622aaee57cc87b64531cf4618c82fb8bb24400ea8ac60c) |
| Víctor tries the grant desk | refused, `NobodyActing` | [transaction](https://stellar.expert/explorer/testnet/tx/dd05b1de43ab659dcbf84a2f1565801369a472eadd492efbfcbe3e7258dd8629) |
| Mateo takes the treasurer's seat | done | [transaction](https://stellar.expert/explorer/testnet/tx/9df7fbdc7344750b02d882c31fc8fc0868a1a5fdd28f12d20105de0f218d2f9e) |
| Mateo draws the grant into the club's account | done | [transaction](https://stellar.expert/explorer/testnet/tx/4ff8e64df8d91454e1ce42d1640af8586eb43e8f506833822b57e3c0ca7cdade) |
| Mateo pays the roofer | done | [transaction](https://stellar.expert/explorer/testnet/tx/477b35cdc5c1a7f310ada8c5e7a0cffc7df336901102da6ee15f6361a344f238) |
<!--/-->

## Attacks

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

## Two devices, a permitted contract, and a club inside a club

<!--table:branch-->
| Step | On chain |
|---|---|
| Two officers on separate devices pay 120 USDC, more than either may send alone | [transaction](https://stellar.expert/explorer/testnet/tx/b9f32b75cdb38329d816c190982018bc255e58acd8b3c973962064b98fd80536) |
| The members vote to let two officers use the registry | [transaction](https://stellar.expert/explorer/testnet/tx/139c510ec4ef6e13081e441870481ea62a95f70112a1acdcf2ef76c0a7c91fb3) |
| Two officers of the club found a branch, with the club as its treasurer | [transaction](https://stellar.expert/explorer/testnet/tx/843560ed6918a692a3ee7177da3123220bb8729fdbc9739a3dd7ad7b9ef412b3) |
| The club sends its branch 30 USDC | [transaction](https://stellar.expert/explorer/testnet/tx/f099617af583a6d633b29c7eadcf6d9292ef5275e7783e3d68ca99430faeceaa) |
| The club's members agree to serve in the branch | [transaction](https://stellar.expert/explorer/testnet/tx/d096a7a4ad05e29574b47a9dfd16b0eef85523eadb8cb98863095dae5b05610f) |
| The branch pays 10 USDC, signed by the club's own treasurer for the club | [transaction](https://stellar.expert/explorer/testnet/tx/db7f9b2d8b7192d92020eb7b8c945e7f8f39cd2a2d2b8fb222ee6d25e616a97b) |
<!--/-->

## Deployment

<!--table:deployment-->
| Step | On chain |
|---|---|
| upload glebehold | [transaction](https://stellar.expert/explorer/testnet/tx/9ffff981997d90f8c205e440176953bc71c06f02298de4c532c81cf2bf91a3b7) |
| upload registry | [transaction](https://stellar.expert/explorer/testnet/tx/976d024c4ddfe0e6c0be7f0186ca07b0305445bc0db8d5206a720a50a7ad0d98) |
| upload passkey | [transaction](https://stellar.expert/explorer/testnet/tx/2b3df867f33eb38531435ad542786c0b99b6f98ab69942889bae5c14e027e4ab) |
| upload grant_desk | [transaction](https://stellar.expert/explorer/testnet/tx/c25fd0e8e1bf47de538a62049c5975f3997430c2c9c089f23e549985713c19a4) |
| renew glebehold | [transaction](https://stellar.expert/explorer/testnet/tx/2e4b3fc8c7eb54da8db634bc5446f6e98792fc5d6b4f99ee358b68cbc91d5d64) |
| renew registry | [transaction](https://stellar.expert/explorer/testnet/tx/8a9835f3d20d750b72841d19300c9909aeb7ff81d2f90d726bdfea4757ea04b7) |
| renew passkey | [transaction](https://stellar.expert/explorer/testnet/tx/0b719222a285ad77a95b4a60358d259adbc6477ac3944ca58e64770791c1bcbe) |
| renew grant_desk | [transaction](https://stellar.expert/explorer/testnet/tx/6ee1e970e30707d052f2d388f5d049f4c78a3ad3679297b6b6ec320037d11570) |
| deploy registry | [transaction](https://stellar.expert/explorer/testnet/tx/47d8470e44adfa79528e9f6c825bc3dce73f98ecd0cb38fc5419478a2ca6e95f) |
| deploy grant desk | [transaction](https://stellar.expert/explorer/testnet/tx/9a6a30b8b7b6af31989f8b579112966736a9a3261c660b3c615e99fa688d4b19) |
<!--/-->
