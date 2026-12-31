# Claims and proof

`npm run verify` asks the network about every transaction on this page. All of it is on testnet.

| Claim | Proof |
|---|---|
| The deployed code is the code in this repository | `scripts/verify-deployed.sh`, run in CI. <!--link:verifier-->A public verifier run by 57Blocks also rebuilt the code and got the same hashes: [club](https://sv.blocksmith.co/api/verification/v1/wasms/4451299bd37036d57bf88cd6336f25e874acb48d6c51a8fa6f87bb19b020b387.json), [office address](https://sv.blocksmith.co/api/verification/v1/wasms/888714a22433472db9c0ebbb1011324455fc8cf06cea1a35ef0474cd9c4f2d23.json), [registry](https://sv.blocksmith.co/api/verification/v1/wasms/cf1b3991ddc4a139385896ee15a081284d0c5565cbfcb9670ce429e83a67f2c3.json), [grant desk](https://sv.blocksmith.co/api/verification/v1/wasms/8963bc6b26745a930d7a767bdf27c926fc2ac747ae69b40b91eaeeda18a0e92b.json).<!--/--> Club code hash <!--link:club_code-->`4451299bd37036d57bf88cd6336f25e874acb48d6c51a8fa6f87bb19b020b387`<!--/--> |
| Every club runs that code | The registry <!--link:registry-->[`CB5IE6AF4T2HM643CFTRS3LTIBA5IQKBIXLZBD3ELMSBXQPG67MKIPHN`](https://stellar.expert/explorer/testnet/contract/CB5IE6AF4T2HM643CFTRS3LTIBA5IQKBIXLZBD3ELMSBXQPG67MKIPHN)<!--/--> stores the hash at deployment and has no way to change it |
| The treasurer stops signing when the vote is decided, before the notice ends | "Víctor tries to spend before the notice ends" below |
| A contract nobody told about the vote refuses them too | "Víctor tries the grant desk" below. The desk: <!--link:desk-->[`CDCVS4DL32XGUIQONOG5K6ZRTPRICGCYGOZ6V6TELDTLYJA3T3AJRBHC`](https://stellar.expert/explorer/testnet/contract/CDCVS4DL32XGUIQONOG5K6ZRTPRICGCYGOZ6V6TELDTLYJA3T3AJRBHC)<!--/--> |
| A former treasurer's key stays refused after the handover | "The former treasurer pays" under the attacks |
| So does a payment signed before the vote | "A payment signed before the vote" under the attacks |
| Nobody asked Víctor for anything | After the vote, the only transactions Víctor signs are the refused ones |
| No admin, no pause and no upgrade | `npm run verify` downloads the deployed code, lists every function it has, and checks that it never calls the network's upgrade function |
| Nothing of ours has to stay online | The browser test finishes a live handover with our own site cut off. `npm run judge` never touches the site |
| The case rules came before the cases | `git log --stat -- data/CODING_RULES.md data/cases.json` |

## One recorded handover, club <!--link:recorded_club-->`CDGOQ3RA6YXKBWS7R6YQ2BCB5IGPIZN4UXFVHHMJSJYI3WAGUESKVDWM`<!--/-->

<!--table:handover-->
| Step | Result | On chain |
|---|---|---|
| Five members and two suppliers get accounts | done | [transaction](https://stellar.expert/explorer/testnet/tx/391f0961267b8ba0a578163b1f2bde54ba93a19f62682b017732ff874b118cdd) |
| The club is founded | done | [transaction](https://stellar.expert/explorer/testnet/tx/08633db2475427df553995a1390bfb50d90bc0cae99afa9414deb6e854a04918) |
| Money goes in | done | [transaction](https://stellar.expert/explorer/testnet/tx/fc2b2f2ea5f4ab4a424f5015da55dc95dab913c333d1c320d9e76cbbd5387240) |
| The treasurer's office gets an address of its own | done | [transaction](https://stellar.expert/explorer/testnet/tx/0d0f6f7b6068618981955c692e214ba528993a34c112ce201512ad8900717628) |
| An OpenZeppelin contract gets it as its owner | done | [transaction](https://stellar.expert/explorer/testnet/tx/d19f76732bd9789fe456d800e82e8affd3d1bc6d5be950a2c13470ad45d2eadc) |
| A donor sets money aside for the roof | done | [transaction](https://stellar.expert/explorer/testnet/tx/d9a4b5e593455f84a35f05cbd2c697dac7410cdaf5046012385d6958bc6ddd1c) |
| A token for meals gets that address as its admin | done | [transaction](https://stellar.expert/explorer/testnet/tx/ee25c6e58d6d6ef8cea3611c7d239c5a8543d4f8cc0b8807181ae7d7e064be5c) |
| Víctor uses the OpenZeppelin contract | done | [transaction](https://stellar.expert/explorer/testnet/tx/4d6f99519225309870576f5d3706ad35fb146749513c645019b2ad48281fc41d) |
| Víctor issues 5 meal tokens | done | [transaction](https://stellar.expert/explorer/testnet/tx/c52afa4de7317c2c360c4f5468beb9a72815d4df1e5234c91c8c10615d179bc9) |
| Víctor pays the clinic's supplier | done | [transaction](https://stellar.expert/explorer/testnet/tx/09054b878506a0d4540d1b41c141f84fb34daa8b7c1f70ac405c7b6c80094802) |
| Lucía calls a vote: Mateo for treasurer | done | [transaction](https://stellar.expert/explorer/testnet/tx/b7e84b5288a74d788f634b672032055b497c7cdc980bb39d6066b1014c6ab3de) |
| Lucía votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/6a9bf7a9c6ba1bda1ba2cdaf0bd588cec42bdc852af858173bf76aa623e52c5b) |
| Daniel votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/723422beeb4636820b2d71266382f95f196a44784f9cbfa5e172f175c3cefacd) |
| Inés votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/a2df02ad30bf21675004b6afd913bf52c2016aa55bc3bad5e80864c636d3f8b9) |
| Víctor tries to spend before the notice ends | refused, `SeatHeld` | [transaction](https://stellar.expert/explorer/testnet/tx/569ff34423021e85bbfd2b0f929d2468f2df1b26edaf57a0c1aaab555463c556) |
| Víctor tries the grant desk | refused, `NobodyActing` | [transaction](https://stellar.expert/explorer/testnet/tx/7fe457bc886399193c1f9d6e9ca6f2697b115046b1190bc04d287ff2d1eb57fd) |
| Mateo takes the treasurer's seat | done | [transaction](https://stellar.expert/explorer/testnet/tx/9f6cbaae661009c2bdbb3e5d71c22747ea253f53df5050e360d9a7063859239e) |
| Mateo draws the grant into the club's account | done | [transaction](https://stellar.expert/explorer/testnet/tx/6c6329229defe6437be110247c4fb2773e4645558b3bc1b6fda27c88106f64de) |
| Víctor tries to issue meal tokens | refused, `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/e033e528174b365812f52e65e678651d3ccd938b6a2d5b5c835bf8207183ae14) |
| Víctor tries the OpenZeppelin contract | refused, `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/cb8da141a461f0a792139e1915c829330a8d9a2d5d6ceb9bd42f6a34c1e36255) |
| Mateo uses the OpenZeppelin contract | done | [transaction](https://stellar.expert/explorer/testnet/tx/2605c192da0d2cd06efc8e8e7659b8ea991a12c7da9f859ef4435fb7d945deb0) |
| Mateo issues 5 meal tokens | done | [transaction](https://stellar.expert/explorer/testnet/tx/cdc4b4b49820f3238b718a6db8a51220e68dc874cfad65b1cdbbc1610653cd54) |
| Mateo pays the roofer | done | [transaction](https://stellar.expert/explorer/testnet/tx/bb45ed3022fb9ba2c6603394d7f9f2d6a14c1095a12394981c2595bcc531511c) |
<!--/-->

## An address that is an office

By script, `node scripts/office.mjs`. The token is Stellar's own token contract. The other is OpenZeppelin's.

<!--table:office-->
| Step | Result | On chain |
|---|---|---|
| Five members and two suppliers get accounts | done | [transaction](https://stellar.expert/explorer/testnet/tx/e4a24bce4cde23305ddb98402d805a62a51eeb59b49f5869e9677a0f8f824858) |
| The club is founded | done | [transaction](https://stellar.expert/explorer/testnet/tx/98c6aa69f9aa067521aebeb65377d4a5aa6f40f1ea9c082656c57628c1e7758d) |
| Money goes in | done | [transaction](https://stellar.expert/explorer/testnet/tx/24883fcad6df19424ab97b1efe0547d416ba98d14e2aafaecb9584f03ced005b) |
| The treasurer's office gets an address of its own | done | [transaction](https://stellar.expert/explorer/testnet/tx/a09f72f61b3842ada3aa603b06245a3fbcaa12cb749c62fe5d174c0f3723620a) |
| An OpenZeppelin contract gets it as its owner | done | [transaction](https://stellar.expert/explorer/testnet/tx/af03ce336f349c70aef896c40601ae1f8e2bdb59ebf7878e315ea16dc611c00e) |
| A donor sets money aside for the roof | done | [transaction](https://stellar.expert/explorer/testnet/tx/cf8a0ff8e9556f13ec14036b0d4dbf32893c42cb2bc9e24b62848bcabfc20eec) |
| A token for meals gets that address as its admin | done | [transaction](https://stellar.expert/explorer/testnet/tx/fe7de69d3a51fc616426282a7149812246e3a5cac20c54c811ac37ea401e76d2) |
| Víctor uses the OpenZeppelin contract | done | [transaction](https://stellar.expert/explorer/testnet/tx/7fe50c75cb8ecd8fc70314817181a07f24a9a3db753a22cc9aa860e4fa207af0) |
| Víctor issues 5 meal tokens | done | [transaction](https://stellar.expert/explorer/testnet/tx/bc4a75dc8408b9a7169f532bdea86e1a534f94d570dbde26283191e15f264180) |
| Víctor pays the clinic's supplier | done | [transaction](https://stellar.expert/explorer/testnet/tx/f6b55146505113b7c1220a887f12a8b3dd3733ca1c7e803ab4027c2c1abf8f47) |
| Víctor, still treasurer, tries to take the token for good | refused, `NeedsAVote` | [transaction](https://stellar.expert/explorer/testnet/tx/7846a95351afa12c3b54974fad88b6e16da74f132fb4b2cc1051b340dd0227ce) |
| Lucía calls a vote: Mateo for treasurer | done | [transaction](https://stellar.expert/explorer/testnet/tx/68f9b6aac87a1d65261a13d1be3a89e6b2d573797124580be95bf869049b1f94) |
| Lucía votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/3e50363003385881d8309bcd17ed46f5694471e3393cd7393454acae4dc280a4) |
| Daniel votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/0d13280495f021f027ec892b1aa9495b4ad860edc814d576e424f49c5db0a7e8) |
| Inés votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/c01ed173e127e7ae677b30d9fe0fdfbe0218d88bf42112bf12beca5d65283e13) |
| Víctor tries the OpenZeppelin contract | refused, `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/6e2825a168d06222ee5570049a1bf5240bf771386d60874ee456fe2b5f806546) |
| Víctor tries to issue meal tokens | refused, `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/8a5682ffc707bedde62c491e33618bf3e0c1b549f856296325f68e6563d6a1a8) |
| Mateo takes the treasurer's seat | done | [transaction](https://stellar.expert/explorer/testnet/tx/3bb942f5df322c4651b31eb19d03b30fde4cdc11760b6a5757b721f6995a7785) |
| Mateo issues 5 meal tokens | done | [transaction](https://stellar.expert/explorer/testnet/tx/6ea15c20efa23b15d25f4995b21a40d2e23d89c0c068f2b2d8b09b2c8fce7cef) |
| Mateo uses the OpenZeppelin contract | done | [transaction](https://stellar.expert/explorer/testnet/tx/f308a19a349c9a2343c50e7d2d29ca611fcd485f3688745932ce6f0c0f1f1c21) |
| The call is written down, so that members can read it | done | [transaction](https://stellar.expert/explorer/testnet/tx/fbdcb00f42084327d3dabccfe0ff478c2f164fcd5c16446f364296d36029cf50) |
| The members vote for that exact call | done | [transaction](https://stellar.expert/explorer/testnet/tx/e8fbdf95934bd135597b9d14c118213c53d3bbbf46aa9918b6af86432e660cea) |
| Mateo makes Lucía the token's admin, as the members voted | done | [transaction](https://stellar.expert/explorer/testnet/tx/fe011d3c71f2e05571188b6d246bb0729bc087b5d1657e81589756234bdd4fb4) |
| Lucía gives the token back to the office | done | [transaction](https://stellar.expert/explorer/testnet/tx/7a115c4b6ecedefa0847b760316d57264fe1fd8ce9210853171c6d8ec3fa56a7) |
| Mateo tries the same call a second time | refused, `NeedsAVote` | [transaction](https://stellar.expert/explorer/testnet/tx/8c2ff1117122082a757a016adafd76c68176b35812fe760fb1ae30a9fb9564ca) |
<!--/-->

## An office as the signer of an OpenZeppelin smart account

By script, `node scripts/smart-account.mjs`.

<!--table:smart-->
| Step | Result | On chain |
|---|---|---|
| The treasurer's office gets an address that may approve for one smart account | done | [transaction](https://stellar.expert/explorer/testnet/tx/4221d51bc08522fa51082fdc4b932ec47a00a057d13ff152bf50c97258da37c7) |
| OpenZeppelin's smart account is made, with the office as its only signer | done | [transaction](https://stellar.expert/explorer/testnet/tx/f851e092159e07f2d7984170aa90db57a4e7d25a4595a8615a0115ff77c76f69) |
| The club gives it 5 USDC | done | [transaction](https://stellar.expert/explorer/testnet/tx/13ecf16e82b73ddd4cfd7b4723135af97132cdbd11ba16b9e198d7220693a164) |
| Víctor, as treasurer, pays 1 USDC from the smart account | done | [transaction](https://stellar.expert/explorer/testnet/tx/6c4f8f8d0fae476254dfdb6ae616b8b79d41c64138fc416980e5fd5fa0b2618c) |
| Mateo, the new treasurer, pays 1 USDC from the same smart account | done | [transaction](https://stellar.expert/explorer/testnet/tx/9c54ae6fe4c2841ddb5e32c7fcad46abd33b7a9c5f4ec61dc5015a402b44b05c) |
<!--/-->

## Attacks

<!--table:attacks-->
| Attack | Reason | On chain |
|---|---|---|
| Víctor tries to spend before the notice ends: the vote is decided, nobody has the seat yet | `SeatHeld` | [refused](https://stellar.expert/explorer/testnet/tx/ed43acd59275630bb0f3adda0e2bbabd4a72a0b751e3f059a04e7b3362e03b57) |
| Víctor tries the grant desk: a separate contract that asks the club who the treasurer is | `NobodyActing` | [refused](https://stellar.expert/explorer/testnet/tx/242be9fe22279479c99aa66b4f7647c582e098813843192214fe927aea9509e4) |
| The former treasurer pays: signs a new payment with the key that worked this morning | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/f8dcbd4933973ebc886668b70d1cd8ebbc671008fb1cda0a31e9bf5405c7b822) |
| A payment signed before the vote: signed while in office, sent after | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/ce8bcc51df1163ad843d6ceb3fdce0a8922728d351ebdec88340b80470af0613) |
| A stranger signs: pays themself | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/2486bdf233c64cfc5edd89772d42b4818fdd3afcaccb27e0aa00fd757a5e8b75) |
| A forged signature: names the treasurer, signed by another key | `BadSignature` | [refused](https://stellar.expert/explorer/testnet/tx/d82793b5f90385039e59a862fe17a0e649a137d3db4188efdd7356589e7a0b47) |
| A co-signer is removed: signed by two, one name taken off in transit | `OverMandate` | [refused](https://stellar.expert/explorer/testnet/tx/75280880525269019ba0ba438b3087b3871bc8049ef6acad1bbffae0c674ec17) |
| An allowance for later: two officers approve one of them to draw money later | `StandingPower` | [refused](https://stellar.expert/explorer/testnet/tx/24bd4b5ed3f6d533c4f49350c5a75358d230299b6bbc7738b32384e7ae5316cd) |
| Officers rewrite the rules: two officers open a motion as the club | `NotForOfficers` | [refused](https://stellar.expert/explorer/testnet/tx/b388290a4659f34b10094d1f5b91566135b02f798d6e3db8c0b2684afd3577ab) |
| Someone admitted late votes: joined after the motion opened | `JoinedTooLate` | [refused](https://stellar.expert/explorer/testnet/tx/4bc310153222148bc6d9f10226b6263ad0702acfc32268f2aa87dfb13a0dca4c) |
| Víctor tries to issue meal tokens: Stellar's own token contract, whose admin is the treasurer's office | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/271dc8e6369824393a8b21728ac118d008da19a959dd1b7b089935546278c677) |
| Víctor tries the OpenZeppelin contract: an unchanged contract whose owner is the treasurer's office | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/e90857cc9dfd63455c965b565b661d02fccb91fdf4e50bc2299e83706d56ec37) |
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
| upload office_address | [transaction](https://stellar.expert/explorer/testnet/tx/b13cc1a8278333f7d3acb9e8de8ba3121044773a9a7d0c9923a9729538bf173d) |
| renew office_address | [transaction](https://stellar.expert/explorer/testnet/tx/75bdb11ec76289cb6b8aef878410eb6b2a1c72869a6f9f666fdbd8b9778f6302) |
| upload OpenZeppelin ownable | [transaction](https://stellar.expert/explorer/testnet/tx/d4ee898df026df32b0179d27747d406184c7fa697252e2cd25546351982a70df) |
| renew OpenZeppelin ownable | [transaction](https://stellar.expert/explorer/testnet/tx/837049c7ae09faf5a9b4178e7bafe58c179061d01434a3fe08b39057fe6e1f0f) |
<!--/-->
