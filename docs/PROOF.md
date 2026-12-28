# Claims and proof

`npm run verify` asks the network about every transaction on this page. All of it is on testnet.

| Claim | Proof |
|---|---|
| The deployed code is the code in this repository | `scripts/verify-deployed.sh`, run in CI. Club code hash <!--link:club_code-->`f2ad1436601e35cdf822529888ec890a20da28bbf90756e9d1681dbd70436b11`<!--/--> |
| Every club runs that code | The registry <!--link:registry-->[`CCIB5NRFMQYLKYUQWYYWTMPJLM23ZQHS4BH7RNBYWRUZSG2BA72RPBVU`](https://stellar.expert/explorer/testnet/contract/CCIB5NRFMQYLKYUQWYYWTMPJLM23ZQHS4BH7RNBYWRUZSG2BA72RPBVU)<!--/--> stores the hash at deployment and has no way to change it |
| A former treasurer's key stops working | "Víctor's key tries to pay" below |
| So does a payment signed before the vote | "The payment Víctor signed earlier is sent" below |
| Nobody asked Víctor for anything | Víctor's account sends no transaction after its first payment. Only the refused ones name it |
| No admin and no upgrade | `grep -n "upgrade\|admin" contracts/glebehold/src/lib.rs` finds no such function |
| The case rules came before the cases | `git log --stat -- data/CODING_RULES.md data/cases.json` |

## One recorded handover, club <!--link:recorded_club-->`CBLT2DXXXZFH3C2A2Y533CTPZB6CGFUMDYTM426GT42FECKWB3BD552N`<!--/-->

<!--table:handover-->
| Step | Result | On chain |
|---|---|---|
| Five members and two suppliers get accounts | done | [transaction](https://stellar.expert/explorer/testnet/tx/062231f893dc803f0173c40331f01f1d1fcd99f297e75493a95f8fbfa51aaaca) |
| The club is founded | done | [transaction](https://stellar.expert/explorer/testnet/tx/a5a3fa1ee27bd0f51c9e56f5c1e4fe123491db4e7ccccc3a25293e1aaa31ce07) |
| Money goes in | done | [transaction](https://stellar.expert/explorer/testnet/tx/dec237133e41620c3ede5d47bdf96dfedf78d02d4359efca44dcf5fbe1ee1926) |
| Víctor pays the clinic's supplier | done | [transaction](https://stellar.expert/explorer/testnet/tx/26843c33268dbb5a52909ed2897c4739eb1604bd33b0f1da78d86c452b1a561e) |
| Lucía calls a vote: Mateo for treasurer | done | [transaction](https://stellar.expert/explorer/testnet/tx/f437aba93602e33bfbf40a5e7e19e720af85ab5edfe0366f242a645d85c8cd43) |
| Inés votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/ac2ed7009497a3971de119d63acfa23087456ca836f292cde910757be1be4c38) |
| Lucía votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/533be323a7f8fa042dec4d29396688923007875f000063074aa4e1070b198f38) |
| Daniel votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/83b9b06d2f3b4e6aa4f0b0f8c7e76aca4e8572232c9917e41a630b6b9e055129) |
| Mateo takes the treasurer's seat | done | [transaction](https://stellar.expert/explorer/testnet/tx/8c866b9e8efa3df2767e9a684fc5adb208c42a99d130aedaa5ac7a506f1ea196) |
| Víctor's key tries to pay | refused, `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/e9d93597748e1bc533e336166ececd8431f924103d13214c2e171d55daed60c9) |
| The payment Víctor signed earlier is sent | refused, `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/138ef384dfa18d88064af8ff0240ee712f2431a23b6f9c1c397ec3abb07536d3) |
| Mateo pays the roofer | done | [transaction](https://stellar.expert/explorer/testnet/tx/e07d28115a578613290b60b992a62023e626eaf01dd6564c6b23c73e0cac0fa7) |
<!--/-->

## Eight attacks

<!--table:attacks-->
| Attack | Reason | On chain |
|---|---|---|
| The former treasurer pays: signs a new payment with the key that worked this morning | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/bbd0bad63ae87efcd798130d52f3cc48f8dfef0c9be0b689c02b61b27488da33) |
| A payment signed before the vote: signed while in office, sent after | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/b77aa3a97c6d2e770a7a08e03cd05b6a2162d8c73be3aa7c8665fbcb11896d4e) |
| A stranger signs: pays themself | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/68b93433ce267d9aba6c46472b6c1fbf6d71fd784857becff67fa82b0dd34956) |
| A forged signature: names the treasurer, signed by another key | `BadSignature` | [refused](https://stellar.expert/explorer/testnet/tx/6d1c105b2b74f0813904abd60fa70343822d467f04fdc1b41487fed8b9f9396e) |
| A co-signer is removed: signed by two, one name taken off in transit | `OverMandate` | [refused](https://stellar.expert/explorer/testnet/tx/59673e1ce727a385e0e5c996275f15c8ed8ee8a6a8d0130ba8579a3e2a973108) |
| An allowance for later: two officers approve one of them to draw money later | `StandingPower` | [refused](https://stellar.expert/explorer/testnet/tx/82702dbbca345ef6e6a38b10fef68fda4c33f03cc910ccfd4416bb8a569a9b9a) |
| Officers rewrite the rules: two officers open a motion as the club | `NotForOfficers` | [refused](https://stellar.expert/explorer/testnet/tx/44cf11ce421380e15a4a727f1b7d52ee762d0d69019479d043ecb7046532fcc0) |
| Someone admitted late votes: joined after the motion opened | `JoinedTooLate` | [refused](https://stellar.expert/explorer/testnet/tx/68ecff945cd68f82725c0f37e71d3cb74b260233a517354af1d71088c3b83a9d) |
<!--/-->

## Two devices, a permitted contract, and a club inside a club

<!--table:branch-->
| Step | On chain |
|---|---|
| Two officers on separate devices pay 120 USDC, more than either may send alone | [transaction](https://stellar.expert/explorer/testnet/tx/4ebaf8e36d9fe9b712bb0c4c3aae455d959ed485c6f2c4174d78d72866b29a97) |
| The members vote to let two officers use the registry | [transaction](https://stellar.expert/explorer/testnet/tx/3a1dba7e76da0cff2bd51c8a2faba6b82cd4b797a397529c2d5d377b146f8ef0) |
| Two officers of the club found a branch, with the club as its treasurer | [transaction](https://stellar.expert/explorer/testnet/tx/beb534740556466eb1650793fb006b9104c9772ac757015725f9070bed06e462) |
| The club sends its branch 30 USDC | [transaction](https://stellar.expert/explorer/testnet/tx/6ddc05717a459daa4bd9ddad0f9765b6f8da603cf453ac5b1ee453771f872cf5) |
| The club's members agree to serve in the branch | [transaction](https://stellar.expert/explorer/testnet/tx/4eb66e23020ff83fa7dace6ebb88a5087f170e4d7dec6071f9fa09aca7207cd6) |
| The branch pays 10 USDC, signed by the club's own treasurer for the club | [transaction](https://stellar.expert/explorer/testnet/tx/20bde6135b1d98f03fadf113db1e20a88518297b93517cc82969961a91d158e5) |
<!--/-->

## Deployment

<!--table:deployment-->
| Step | On chain |
|---|---|
| upload glebehold | [transaction](https://stellar.expert/explorer/testnet/tx/2fbc6db8c7da8a8e0dad7a01341a74533dca1456f3b7ef1d8ea7928e7a3f031f) |
| upload registry | [transaction](https://stellar.expert/explorer/testnet/tx/c1818a0ec753bf6c5ce7aad0dcd0fe31462d5114846b93523422938ffe233a87) |
| upload passkey | [transaction](https://stellar.expert/explorer/testnet/tx/073d9ac479c1be5132f94c05af57f58acfff28469ffa969cd9312f1a39fc666f) |
| renew glebehold | [transaction](https://stellar.expert/explorer/testnet/tx/ec600ff0360a006999bd336a40326e545148f5dbccbc44936ffa7be740b17f36) |
| renew registry | [transaction](https://stellar.expert/explorer/testnet/tx/5b926f99323dd22936c61d59ef548d6052addc895a277085398ddf16e9539b73) |
| renew passkey | [transaction](https://stellar.expert/explorer/testnet/tx/2866598eaf7028bd34e26d92f76e2a59c04381cffffbec00bf074d40568abb04) |
| deploy registry | [transaction](https://stellar.expert/explorer/testnet/tx/a6cf39c2a5e63d23c2e9cfd7e49ac2979a8c3435796c8c17416cc06de3066e5f) |
<!--/-->
