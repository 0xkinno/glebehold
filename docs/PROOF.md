# Claims and proof

`npm run verify` asks the network about every transaction on this page. All of it is on testnet.

| Claim | Proof |
|---|---|
| The deployed code is the code in this repository | `scripts/verify-deployed.sh`, run in CI. Club code hash `a8a167756330786b99d57c45a83e614ebaf53cb676e07316284b0bc34ec094b0` |
| Every club runs that code | The registry `CCXOV6FNR4HPUAD5TFZXFOVVIZ4UOD2CI7RXLQYFHDBXBZKU36FILVSZ` stores the hash at deployment and has no way to change it |
| The last treasurer's key stops working | "Víctor's key tries to pay" below |
| So does a payment signed before the vote | "The payment Víctor signed earlier is sent" below |
| Nobody asked Víctor for anything | Víctor's account appears in no transaction between the first payment and the refusals |
| No admin and no upgrade | `grep -n "upgrade\|admin" contracts/glebehold/src/lib.rs` finds no such function |
| The case rules came before the cases | `git log --follow data/CODING_RULES.md data/cases.json` |

## One recorded handover, club `CD3I573NJB4TV6XYPIFN2HYY3FI4DMLOZ2ORVMR5N3OE3MJWTXVTOE6T`

| Step | Result | |
|---|---|---|
| Five members and two suppliers get accounts | done | [transaction](https://stellar.expert/explorer/testnet/tx/22dd5c383ae61d8935f3c7b4ecfe6621f059e3b829596d5c49bb2362e1374334) |
| The club is founded | done | [transaction](https://stellar.expert/explorer/testnet/tx/1cb9a8c5f8dc2bb0e8baec8930d3045d1c4240fbc6f4aaae3b62056a5177674c) |
| Money goes in | done | [transaction](https://stellar.expert/explorer/testnet/tx/70c854cb1b0b3401c8dec5a643790ec04b68bd077b5aaa40574fc4da088e499a) |
| Víctor pays the clinic's supplier | done | [transaction](https://stellar.expert/explorer/testnet/tx/502ccbc0382e09acbcd0078b1d0bcabf22d555f43256caebe26e7bd8f7da6765) |
| Lucía calls a vote: Mateo for treasurer | done | [transaction](https://stellar.expert/explorer/testnet/tx/31b39995980acd94b462138fb1df39785336525671789fb9854d7d021a54ae91) |
| Daniel votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/68fd7e62d4cd54025f3bdeeba8ab9395f5c66ef2e2e715517e17b83af3e73ab1) |
| Inés votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/09eede73970253d4c5ea01235e5a1930c0e9e04369fecad39f88ea4b8092f2be) |
| Lucía votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/1087c6d97043aaf9ad54cb7ef6a46b484a4fcf60c13515dc1be4e5d9b6a1e5c6) |
| Mateo takes the treasurer's seat | done | [transaction](https://stellar.expert/explorer/testnet/tx/2677b32206264a184e656ee015311d36864e1163d110dfc6891de911de9d544e) |
| Víctor's key tries to pay | refused, `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/324d22543a25e34e5f2bc91c247634dcc17e5692bc633056e6bc6048957e257c) |
| The payment Víctor signed earlier is sent | refused, `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/b4998b142c4ed84236bbd6c472abb8b6bcdb9ffb12b8c4a22bb4144bb195fbe1) |
| Mateo pays the roofer | done | [transaction](https://stellar.expert/explorer/testnet/tx/cd95ac02f3a8cc616d2dd1dd874fcd1aa035171065c727ae20d4e0166a9fb9af) |

## Eight attacks

| Attack | Reason | |
|---|---|---|
| The last treasurer pays | `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/4dabeb52bfef791c2d6d5ca1257cf8265d803d3d6022219a556f0e20b1f00666) |
| A payment signed before the vote | `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/acba20bdd7f88302fa1f4352758fbe1acd5f785d1ad3663d21c9fbf102388717) |
| A stranger signs | `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/e1463911a2a56e8b6d6b17a027e5ab031a09678d7c36079caa13313dd600901f) |
| A forged signature | `BadSignature` | [transaction](https://stellar.expert/explorer/testnet/tx/caad44bd2745cd9e3df93e07836d1254601ff4498161dfd9db9376ddcecef7f5) |
| A co-signer is removed | `OverMandate` | [transaction](https://stellar.expert/explorer/testnet/tx/28042588905f57260bd35e5e3b97304374272f4a18450fde2d0eb85df7dfe89c) |
| An allowance for later | `StandingPower` | [transaction](https://stellar.expert/explorer/testnet/tx/202c2974a8a2211f1071723ecd5f348c200ad20342e75f517058ff78a903e233) |
| Officers rewrite the rules | `NotForOfficers` | [transaction](https://stellar.expert/explorer/testnet/tx/da0d90dfc9b6136d4defc3e3588f3215db8c17317d426ade961d33ea7f85a5c5) |
| Someone admitted late votes | `JoinedTooLate` | [transaction](https://stellar.expert/explorer/testnet/tx/0ad6b9e8fc2c6ccde0433cae3e673d669be9976ea45c1a762678a22a0dd623e5) |

## Two devices, a permitted contract, and a club inside a club

| Step | |
|---|---|
| Two officers on separate devices pay 120 USDC, more than either may send alone | [transaction](https://stellar.expert/explorer/testnet/tx/03bf26a797c83bbe805907555a99516ddc325f2e0ea53207169428b762e31097) |
| The members vote to let two officers use the registry | [transaction](https://stellar.expert/explorer/testnet/tx/b8ba2939471646048900c37feb19af321b38509d3a03a0fd584eec6988a16824) |
| Two officers of the club found a branch, with the club as its treasurer | [transaction](https://stellar.expert/explorer/testnet/tx/4e53cdce7e75d575c5f73652f53f9f3840ae1aa95590203d36aba7ad8f54c6e4) |
| The club sends its branch 30 USDC | [transaction](https://stellar.expert/explorer/testnet/tx/bdfcddaa1321bbe57a99b07b190e70ac172ae75be4f09d29c8669db1606cb84d) |
| The club's members agree to serve in the branch | [transaction](https://stellar.expert/explorer/testnet/tx/290fb1e81f70f469462b00c205c418a5c0f4b03dc2e9badc651d7a2d6ac01e2f) |
| The branch pays 10 USDC, signed by the club's own treasurer for the club | [transaction](https://stellar.expert/explorer/testnet/tx/17275dbf9a8cd3b9ec200c8a2f66ac4d93719981311f1f473c04d10e3004e433) |

## Deployment

| Step | |
|---|---|
| upload glebehold | [transaction](https://stellar.expert/explorer/testnet/tx/0af09706518a3ad3a88cac81f6bfe267bde019b020c35b31b3d81e809d3a7713) |
| upload registry | [transaction](https://stellar.expert/explorer/testnet/tx/4bb1b8a3e386c98f9fbb9dcf2ca2c6e09dfca7de198d598988ba114f288b529e) |
| upload passkey | [transaction](https://stellar.expert/explorer/testnet/tx/4008b74356b7928d685b9b03bcacc20674dfd6ab786a38e732979b77ca5ac95c) |
| deploy registry | [transaction](https://stellar.expert/explorer/testnet/tx/cb7f12cd11c2559380ea1fa3a58948b274a2b9412c571f1e33cd4301bbaa4af4) |
