# Claims and proof

`npm run verify` asks the network about every transaction on this page. All of it is on testnet.

| Claim | Proof |
|---|---|
| The deployed code is the code in this repository | `scripts/verify-deployed.sh`, run in CI. Club code hash <!--link:club_code-->`11cd45b397c2e972d3a0a9e08dc9e7611ae6a87b128c4dfcd331f1ab3e93e99f`<!--/--> |
| Every club runs that code | The registry <!--link:registry-->[`CDRVHK2TDWTBZGKJDYBTPGGMOSKUCIVTLKE6P7CWXLZA3EGF765U5VOT`](https://stellar.expert/explorer/testnet/contract/CDRVHK2TDWTBZGKJDYBTPGGMOSKUCIVTLKE6P7CWXLZA3EGF765U5VOT)<!--/--> stores the hash at deployment and has no way to change it |
| The treasurer stops signing when the vote is decided, before the notice ends | "Víctor tries to spend before the notice ends" below |
| A contract nobody told about the vote refuses them too | "Víctor tries the grant desk" below. The desk: <!--link:desk-->[`CADGZPHEAMXNKVCK3IJQIZYMQBEMYR3O7SISJ6ZUDRFKBCXLGUY7HG62`](https://stellar.expert/explorer/testnet/contract/CADGZPHEAMXNKVCK3IJQIZYMQBEMYR3O7SISJ6ZUDRFKBCXLGUY7HG62)<!--/--> |
| A former treasurer's key stays refused after the handover | "The former treasurer pays" under the attacks |
| So does a payment signed before the vote | "A payment signed before the vote" under the attacks |
| Nobody asked Víctor for anything | After the vote, the only transactions Víctor signs are the refused ones |
| No admin, no pause and no upgrade | `npm run verify` downloads the deployed code, lists every function it has, and checks that it never calls the network's upgrade function |
| Nothing of ours has to stay online | The browser test finishes a live handover with our own site cut off. `npm run judge` never touches the site |
| The case rules came before the cases | `git log --stat -- data/CODING_RULES.md data/cases.json` |

## One recorded handover, club <!--link:recorded_club-->`CDZPXMRBMEJPKQE7IKSQS2BJH5KIYA4PEKNBOCMCTVEPSG6JZWOSIG5I`<!--/-->

<!--table:handover-->
| Step | Result | On chain |
|---|---|---|
| Five members and two suppliers get accounts | done | [transaction](https://stellar.expert/explorer/testnet/tx/d05871b7379e9959c18d0c44098bb596cf791dad75f5840fa1eb0cfc357a8338) |
| The club is founded | done | [transaction](https://stellar.expert/explorer/testnet/tx/196949f4041cd92c6bd8599fc788770941d71bd6a824133dba3cd5e3a1a28f1c) |
| Money goes in | done | [transaction](https://stellar.expert/explorer/testnet/tx/574787ea6f1de93bab64db0049f85a60a0c6c3000bf960778e4df21225503592) |
| A donor sets money aside for the roof | done | [transaction](https://stellar.expert/explorer/testnet/tx/90ced5c47db7dab34ad82f2afbe818c205bf65d92c12745443207ff719da67f8) |
| Víctor pays the clinic's supplier | done | [transaction](https://stellar.expert/explorer/testnet/tx/d6c984145fda4533998133b7cb961c4313f9d0304a461f99d3c8bacf8002d54c) |
| Lucía calls a vote: Mateo for treasurer | done | [transaction](https://stellar.expert/explorer/testnet/tx/239865a5d71faee195e21666ad367f3619a006a63764fe3418988d3d45b73880) |
| Lucía votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/5fc711787ac13185d7f9238522548d9d070c546bd9ceddbaf18c8a0f87231287) |
| Daniel votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/c47f3450502552757315c15e9a5949fb68f4e305f7a69664f0e2c71431639a12) |
| Inés votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/c2bdbb654e9f999c0e2e70d27dd0f2cbac894097245c7b94354ca207795bc09e) |
| Víctor tries to spend before the notice ends | refused, `SeatHeld` | [transaction](https://stellar.expert/explorer/testnet/tx/4f5b1e56c3d2bc3e99626141172b99eed52148663a052182af0e083d91fa1171) |
| Víctor tries the grant desk | refused, `NobodyActing` | [transaction](https://stellar.expert/explorer/testnet/tx/9f6c803a06865c8b68877e4dd6a6d155b20de29d9bec73217f6cc8443af3fd62) |
| Mateo takes the treasurer's seat | done | [transaction](https://stellar.expert/explorer/testnet/tx/95ccff61e124dbe74e359580457fe22428f3d39ce002451b414946d10c9de45b) |
| Mateo draws the grant into the club's account | done | [transaction](https://stellar.expert/explorer/testnet/tx/05203e50673f370296199a26796ecad8ccf24855bdc7d39c111d2bbce75bef24) |
| Mateo pays the roofer | done | [transaction](https://stellar.expert/explorer/testnet/tx/98f910071664137ca972be8fae32ba788d4322f8791e249e0c16224b87067616) |
<!--/-->

## Attacks

<!--table:attacks-->
| Attack | Reason | On chain |
|---|---|---|
| Víctor tries to spend before the notice ends: the vote is decided, nobody has the seat yet | `SeatHeld` | [refused](https://stellar.expert/explorer/testnet/tx/db1c1b5d686dc084a13a0f732d003ff54cb99a98a35d58bc4079bb5ea6ec19fb) |
| Víctor tries the grant desk: a separate contract that asks the club who the treasurer is | `NobodyActing` | [refused](https://stellar.expert/explorer/testnet/tx/6ddfa4b8ecf946b28df15d328cadea13993083d47ecbbf2f42d9e6cdea0c8d8d) |
| The former treasurer pays: signs a new payment with the key that worked this morning | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/79872d20df24805c1da08eb7ed4f2e7695c31a4c9fa1a162720b32646fb11aba) |
| A payment signed before the vote: signed while in office, sent after | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/20c0ca6111515eb210518ad97f48f5cb1a7852935b273c7a1afacad051694959) |
| A stranger signs: pays themself | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/ad7ea61018e3bb5e161b14dceed1989e8b628f4f24d40d3543595648d223be9f) |
| A forged signature: names the treasurer, signed by another key | `BadSignature` | [refused](https://stellar.expert/explorer/testnet/tx/c25db5d7055f248e715b80aa24fcb2fc1308541a12293dbc25ea42ff0f00d009) |
| A co-signer is removed: signed by two, one name taken off in transit | `OverMandate` | [refused](https://stellar.expert/explorer/testnet/tx/7ae68ba9da3404a1038e340c8590e4f47b28e4e2a88d4bc7900263d052dbf369) |
| An allowance for later: two officers approve one of them to draw money later | `StandingPower` | [refused](https://stellar.expert/explorer/testnet/tx/917944ad9ad9b5ff1aa2b3ed06cbab70f5f0508bed8b6fb2cf1f7fe3bc7acee8) |
| Officers rewrite the rules: two officers open a motion as the club | `NotForOfficers` | [refused](https://stellar.expert/explorer/testnet/tx/a28d550673b75456dd745e744d9a845bbaa1c4f4938003257b4945fa2cd3ae77) |
| Someone admitted late votes: joined after the motion opened | `JoinedTooLate` | [refused](https://stellar.expert/explorer/testnet/tx/03caa0525277fc5f2f75ced60f120d00284844115c3cd1a7138a713b9c5b903c) |
<!--/-->

## Two devices, a permitted contract, and a club inside a club

<!--table:branch-->
| Step | On chain |
|---|---|
| Two officers on separate devices pay 120 USDC, more than either may send alone | [transaction](https://stellar.expert/explorer/testnet/tx/d3d40806dde9cb73b68b237b38f14189c366ca4a106f3334e0576c1f2b65fb52) |
| The members vote to let two officers use the registry | [transaction](https://stellar.expert/explorer/testnet/tx/9de2ca194561b79453fcdec0f59dbd1340d9708f20de2d5f85e6090824b2aedb) |
| Two officers of the club found a branch, with the club as its treasurer | [transaction](https://stellar.expert/explorer/testnet/tx/2b4c5f398aba98d1ab8e04f1429ade465ca5db6aef339213ecce40df4eece59c) |
| The club sends its branch 30 USDC | [transaction](https://stellar.expert/explorer/testnet/tx/fa17e5f9a3880d780e2790f8692f263295ada23925a6945eaf09e2706608205c) |
| The club's members agree to serve in the branch | [transaction](https://stellar.expert/explorer/testnet/tx/433e9a1cb256cb06e025425836e47eeaba96532123e19b8ab1e87455188ec8ab) |
| The branch pays 10 USDC, signed by the club's own treasurer for the club | [transaction](https://stellar.expert/explorer/testnet/tx/1fdd92f969dedaaca31378b9332d669f8522610548bbf47a597f60858aa77d84) |
<!--/-->

## Deployment

<!--table:deployment-->
| Step | On chain |
|---|---|
| upload glebehold | [transaction](https://stellar.expert/explorer/testnet/tx/d5eb2be35e0799e02829708c07120ba91783311ab49dd55fc4ebebe5a40daaa9) |
| upload registry | [transaction](https://stellar.expert/explorer/testnet/tx/9ec066564c11fd5097a3dc58a3545bc4cfb91114a75a4967a5bb549d504d78a4) |
| upload passkey | [transaction](https://stellar.expert/explorer/testnet/tx/b02b86ef8764d6e7eb730c7910586c0935114b04c2bea1e335b7cb7398ca64d1) |
| upload grant_desk | [transaction](https://stellar.expert/explorer/testnet/tx/4ad945d92df741998780ee841dc8af5af91bb2d54b5841d65956504c9983fbb7) |
| renew glebehold | [transaction](https://stellar.expert/explorer/testnet/tx/348d8df8bfa9f783b395eb422e102e76c2be5452538c8a7f780c34f939761efd) |
| renew registry | [transaction](https://stellar.expert/explorer/testnet/tx/96e6454931a807d6c95d336dc20f0128cd2ecdbbafd4c9026a7bd3e0269d8954) |
| renew passkey | [transaction](https://stellar.expert/explorer/testnet/tx/fe1bd8a17f9a99adbce54652a79fdb8190a9d7255daeda1e4a9e1594484efad9) |
| renew grant_desk | [transaction](https://stellar.expert/explorer/testnet/tx/3ef25a6ed23dbb4f9f367dcc08b3807074009e1873585514722d572226467327) |
| deploy registry | [transaction](https://stellar.expert/explorer/testnet/tx/320c0509c632e6fe048060c62bd88f9dbaa8ac8c66c83a426683b8c1aa3fd804) |
| deploy grant desk | [transaction](https://stellar.expert/explorer/testnet/tx/9a6755d1c4af2de7c59a9b0351d5b3c1fd111097523f19019cc6822d1945df74) |
<!--/-->
