# Claims and proof

`npm run verify` asks the network about every transaction on this page. All of it is on testnet.

| Claim | Proof |
|---|---|
| The deployed code is the code in this repository | `scripts/verify-deployed.sh`, run in CI. Club code hash <!--link:club_code-->`4451299bd37036d57bf88cd6336f25e874acb48d6c51a8fa6f87bb19b020b387`<!--/--> |
| Every club runs that code | The registry <!--link:registry-->[`CB5IE6AF4T2HM643CFTRS3LTIBA5IQKBIXLZBD3ELMSBXQPG67MKIPHN`](https://stellar.expert/explorer/testnet/contract/CB5IE6AF4T2HM643CFTRS3LTIBA5IQKBIXLZBD3ELMSBXQPG67MKIPHN)<!--/--> stores the hash at deployment and has no way to change it |
| The treasurer stops signing when the vote is decided, before the notice ends | "Víctor tries to spend before the notice ends" below |
| A contract nobody told about the vote refuses them too | "Víctor tries the grant desk" below. The desk: <!--link:desk-->[`CDCVS4DL32XGUIQONOG5K6ZRTPRICGCYGOZ6V6TELDTLYJA3T3AJRBHC`](https://stellar.expert/explorer/testnet/contract/CDCVS4DL32XGUIQONOG5K6ZRTPRICGCYGOZ6V6TELDTLYJA3T3AJRBHC)<!--/--> |
| A former treasurer's key stays refused after the handover | "The former treasurer pays" under the attacks |
| So does a payment signed before the vote | "A payment signed before the vote" under the attacks |
| Nobody asked Víctor for anything | After the vote, the only transactions Víctor signs are the refused ones |
| No admin, no pause and no upgrade | `npm run verify` downloads the deployed code, lists every function it has, and checks that it never calls the network's upgrade function |
| Nothing of ours has to stay online | The browser test finishes a live handover with our own site cut off. `npm run judge` never touches the site |
| The case rules came before the cases | `git log --stat -- data/CODING_RULES.md data/cases.json` |

## One recorded handover, club <!--link:recorded_club-->`CCPEWP7IWBOYVUIKVDV4TLGLQAMJVY7RFKJVNAXH6PQ5DQPSUNGMKRLT`<!--/-->

<!--table:handover-->
| Step | Result | On chain |
|---|---|---|
| Five members and two suppliers get accounts | done | [transaction](https://stellar.expert/explorer/testnet/tx/e05653cdf2e16a6eabb0b82cbad57364ca5d528f4476133bdf915e384abeec9d) |
| The club is founded | done | [transaction](https://stellar.expert/explorer/testnet/tx/f9b260d59ef9ee28ae76213d55063a0ff20109047e74b73b3bafbc9d44a14441) |
| Money goes in | done | [transaction](https://stellar.expert/explorer/testnet/tx/e7c12559ee32cee84f8fc5ae1a99c685fbce6c37a975f4f3d0a57448f7f6e684) |
| A donor sets money aside for the roof | done | [transaction](https://stellar.expert/explorer/testnet/tx/c45fd9ec9f2e48d42828132efe56104be814fb1f9a1327da72cd26e07f6b0693) |
| Víctor pays the clinic's supplier | done | [transaction](https://stellar.expert/explorer/testnet/tx/175ab6aefe49001ddb78b08fca2217d3cecfc51273a663d0d9a143b8d4dd9213) |
| Lucía calls a vote: Mateo for treasurer | done | [transaction](https://stellar.expert/explorer/testnet/tx/ae98e1caccf00cb4f50acc0601af1da25ea8049e71f3e580920182d77da9ae06) |
| Lucía votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/3bb22fe972dbc21d20840c920757f04bb64f7d4d28edfad05fef3d4fbb3dc815) |
| Daniel votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/3238d96a46835e99f0893def37259f0924938e22b363530207fa8521e6f22aaa) |
| Inés votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/565a5bfee836fc47b219f1ec71f52c495c908ea0129ace4d30deb5bda8f7d4e0) |
| Víctor tries to spend before the notice ends | refused, `SeatHeld` | [transaction](https://stellar.expert/explorer/testnet/tx/7a978bffb5881c67ce97d794617ccb66f158747881ed4f5bb57095a2971355cc) |
| Víctor tries the grant desk | refused, `NobodyActing` | [transaction](https://stellar.expert/explorer/testnet/tx/8ecd3d2ea3678948a4aee07d6bbd0119212dd95d6f0a7b18ed21d8e5f4a94c70) |
| Mateo takes the treasurer's seat | done | [transaction](https://stellar.expert/explorer/testnet/tx/dec6f04acf1a741276744a21a7b0c2f5de39786592a0943ed9766adf583d2f82) |
| Mateo draws the grant into the club's account | done | [transaction](https://stellar.expert/explorer/testnet/tx/4418283d026ceb42f5243b0c1b2a1b1fdd73b597e12d30337f4abe7683912eb3) |
| Mateo pays the roofer | done | [transaction](https://stellar.expert/explorer/testnet/tx/ec4ddee606df7b7daf5da5fbcde59969fafb614abe7c2778b47438525821a64e) |
<!--/-->

## Attacks

<!--table:attacks-->
| Attack | Reason | On chain |
|---|---|---|
| Víctor tries to spend before the notice ends: the vote is decided, nobody has the seat yet | `SeatHeld` | [refused](https://stellar.expert/explorer/testnet/tx/5eea2b9c6e682304234d4e4b52368c770f02f8b480f9b822c66c14406b4e4ab6) |
| Víctor tries the grant desk: a separate contract that asks the club who the treasurer is | `NobodyActing` | [refused](https://stellar.expert/explorer/testnet/tx/aa1baa82306e6c70c57095f68a871cb9017b306317c895800abb4fabac178d96) |
| The former treasurer pays: signs a new payment with the key that worked this morning | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/c4ab7851188a246012702853e34493db00b49cb5f6c4095c9bae4f0a04785511) |
| A payment signed before the vote: signed while in office, sent after | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/a48e9f63a07f88bcfd6268d2f3de6c2bd659f39010d44a54e42267c1cdec1734) |
| A stranger signs: pays themself | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/14b30088abc07c8ffd3152efcb9d81f626e4f0d66a908940abad0b5d8feb8e33) |
| A forged signature: names the treasurer, signed by another key | `BadSignature` | [refused](https://stellar.expert/explorer/testnet/tx/7b760786f3adf853b28c23695b72e8f0f82d601257ea32acf632105c80b625be) |
| A co-signer is removed: signed by two, one name taken off in transit | `OverMandate` | [refused](https://stellar.expert/explorer/testnet/tx/c99cdda4f1acd8c2772268f17f3b752d976cdc246c888e130d836cb3884f323e) |
| An allowance for later: two officers approve one of them to draw money later | `StandingPower` | [refused](https://stellar.expert/explorer/testnet/tx/b3c27f051d631d91504efa63300e22536cdefb2819659c79eca8f66fed0761b7) |
| Officers rewrite the rules: two officers open a motion as the club | `NotForOfficers` | [refused](https://stellar.expert/explorer/testnet/tx/aa831153b61325597fb8e99930631d83b0eb67d808e2d9b4ca80b83d91bc68f2) |
| Someone admitted late votes: joined after the motion opened | `JoinedTooLate` | [refused](https://stellar.expert/explorer/testnet/tx/d5de381171507fb070fd2f8a8c3766dc3189387614505189ea98004ab33d77d5) |
<!--/-->

## Two devices, a permitted contract, and a club inside a club

<!--table:branch-->
| Step | On chain |
|---|---|
| Two officers on separate devices pay 120 USDC, more than either may send alone | [transaction](https://stellar.expert/explorer/testnet/tx/8041d9677cc0c24a1c327f94bd93d5220730de8b9536a73629a597ddb8add83d) |
| The members vote to let two officers use the registry | [transaction](https://stellar.expert/explorer/testnet/tx/658f7b13dfad5063e384bb3701f6c833a85aee2824f214bd80423279ca947297) |
| Two officers of the club found a branch, with the club as its treasurer | [transaction](https://stellar.expert/explorer/testnet/tx/4d7e11bea6f3cb3ba7b52758e254276db9fc1821614b32093edb8135025d6151) |
| The club sends its branch 30 USDC | [transaction](https://stellar.expert/explorer/testnet/tx/614e2e18900c3753485de9b23b36e69cefb7445adb6633c5b7c50d12d422d089) |
| The club's members agree to serve in the branch | [transaction](https://stellar.expert/explorer/testnet/tx/e37f2d73570088bffc4119195ff41f01b4ab192d67c602dfc0fa36af9bd82bb3) |
| The branch pays 10 USDC, signed by the club's own treasurer for the club | [transaction](https://stellar.expert/explorer/testnet/tx/95f6beebf925c3f10114bb050733310de782518a8700f7e797110cfae9428360) |
<!--/-->

## Deployment

<!--table:deployment-->
| Step | On chain |
|---|---|
| upload glebehold | [transaction](https://stellar.expert/explorer/testnet/tx/5ac6de6233c7a212499f2be536d261ecb2a094b619f26151294cad6f6b6f5261) |
| upload registry | [transaction](https://stellar.expert/explorer/testnet/tx/983481e9fb8375eb4272973b09b1e10b5b44f8fbe5a52f6722c7b8634588b8ea) |
| upload passkey | [transaction](https://stellar.expert/explorer/testnet/tx/c9edfa2f770e24abd317b23d6f38842f2ffe3dea85760e805bc6454f30138401) |
| upload wallet_seat | [transaction](https://stellar.expert/explorer/testnet/tx/f41b38ef95b0283c18e8fe20a29c4d1df1ae3072a7f689defc2913215b5a06ec) |
| upload grant_desk | [transaction](https://stellar.expert/explorer/testnet/tx/8b7305bfd28c865c710591ba839dc23794e04defbfff6d55265955c9ea6dd260) |
| renew glebehold | [transaction](https://stellar.expert/explorer/testnet/tx/ad9a99d1db1491d750026ce93014ef6c6a3e14ee7fe766c6a2598c3e0e374b72) |
| renew registry | [transaction](https://stellar.expert/explorer/testnet/tx/841c0d05ed2cca270d931866201f65a44cf3df4ad344b837791162350a015e63) |
| renew passkey | [transaction](https://stellar.expert/explorer/testnet/tx/8da9f402c9d11f6856b595a75d96d6b76b5903ea843c7adbd3b8e6aa1d2da841) |
| renew wallet_seat | [transaction](https://stellar.expert/explorer/testnet/tx/7818bed9032b8fa1edf53387f1204afaf87e0ba021e74347c2121f043d7e6f35) |
| renew grant_desk | [transaction](https://stellar.expert/explorer/testnet/tx/23d8ed70204cd3555b271a0e7c96f0f1ebe9b35a9c04a7c1d279fccbaa617cb8) |
| deploy registry | [transaction](https://stellar.expert/explorer/testnet/tx/4a5a1b42dd6702989fdca85d6b60b95dbf208f859290472f66e21494e8ec19b2) |
| deploy grant desk | [transaction](https://stellar.expert/explorer/testnet/tx/53acbf0305a1aa4a55db2fadb10bc4a4fb34e8e98c12efc879b7fb7b80f8cd18) |
<!--/-->
