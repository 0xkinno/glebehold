# Claims and proof

`npm run verify` asks the network about every transaction on this page. All of it is on testnet.

| Claim | Proof |
|---|---|
| The deployed code is the code in this repository | `scripts/verify-deployed.sh`, run in CI. Club code hash <!--link:club_code-->`947acd0ec6a0fceb4c85bcefb9ac2bc746690954522072e85a9503fb9e5e384f`<!--/--> |
| Every club runs that code | The registry <!--link:registry-->[`CDEMZMFWT453272Q3CONGEIBV3X3MHLWVM7HJ2IKEA4IBKUTEE6QJW7I`](https://stellar.expert/explorer/testnet/contract/CDEMZMFWT453272Q3CONGEIBV3X3MHLWVM7HJ2IKEA4IBKUTEE6QJW7I)<!--/--> stores the hash at deployment and has no way to change it |
| A former treasurer's key stops working | "Víctor's key tries to pay" below |
| So does a payment signed before the vote | "The payment Víctor signed earlier is sent" below |
| Nobody asked Víctor for anything | Víctor's account sends no transaction after its first payment. Only the refused ones name it |
| No admin and no upgrade | `grep -n "upgrade\|admin" contracts/glebehold/src/lib.rs` finds no such function |
| The case rules came before the cases | `git log --stat -- data/CODING_RULES.md data/cases.json` |

## One recorded handover, club <!--link:recorded_club-->`CDFEJZQOHEBLO4KF7V67GJK733LKMFY66XHRUNGV4F7TD5Q6HPQ32OFZ`<!--/-->

<!--table:handover-->
| Step | Result | On chain |
|---|---|---|
| Five members and two suppliers get accounts | done | [transaction](https://stellar.expert/explorer/testnet/tx/2479f8c4ab8f0b5cc38b0e18117e83e98d4f1504626493bd43c0e410298cff24) |
| The club is founded | done | [transaction](https://stellar.expert/explorer/testnet/tx/e9a72b6ec8bfbccb27b99152161b19e430ebb472ad0f084aa99b739c6972c33a) |
| Money goes in | done | [transaction](https://stellar.expert/explorer/testnet/tx/1961468dbe11d2d014197905facb1c40b2e92ca9c431c1ba4c5e0c8bad342759) |
| Víctor pays the clinic's supplier | done | [transaction](https://stellar.expert/explorer/testnet/tx/4c41d8bd0b4d79871bfb46dd5f28b7578028150cc5fca213f4a7251f2fc45f39) |
| Lucía calls a vote: Mateo for treasurer | done | [transaction](https://stellar.expert/explorer/testnet/tx/92f67d2d365cb2714bb215e4553ae4d64fe5f819bead7fde7555fb0af80b34da) |
| Lucía votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/dc80ede3698eef70b462e402863568e8e90f421973224441a38262bd1e8fe5e6) |
| Daniel votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/7e2e5a8776f9bbc8c6d0f12847d8cf03d4b88f73f207398ddfeb8ff900fe215c) |
| Inés votes yes | done | [transaction](https://stellar.expert/explorer/testnet/tx/d0bd8489801067506b4facce2b5fc0b967742b1e366a1b54a325ae46a16ebc43) |
| Mateo takes the treasurer's seat | done | [transaction](https://stellar.expert/explorer/testnet/tx/7867bbba9a441f6cbe11edd72cfe17b0d69028b5152ff06f6b926c79f1ba5397) |
| Víctor's key tries to pay | refused, `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/65f73bd1f777586d38cbd43a83084d7df2e96e1c296c4760739e372f5db4e4b3) |
| The payment Víctor signed earlier is sent | refused, `NotInOffice` | [transaction](https://stellar.expert/explorer/testnet/tx/070d3ee460dd5163745f13a69be6b3922450cdc5cfc6c5f7c2892e136321eb4b) |
| Mateo pays the roofer | done | [transaction](https://stellar.expert/explorer/testnet/tx/65037bec4991729836817837bee256af31f6741e5606a8f48dc3fa69e4b3f00a) |
<!--/-->

## Eight attacks

<!--table:attacks-->
| Attack | Reason | On chain |
|---|---|---|
| The former treasurer pays: signs a new payment with the key that worked this morning | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/59b92393e51e9a25d3fa300a2a3bb547a02eae79ba9ed938732b3388ee713691) |
| A payment signed before the vote: signed while in office, sent after | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/d49c170804e7f7dd327b903a24f78a9f31d3bc4241697a79a2057703211c2fa5) |
| A stranger signs: pays themself | `NotInOffice` | [refused](https://stellar.expert/explorer/testnet/tx/1a8a901656a33a114b87911eddf5d8f1db53bb6dc0664eb8a16e35e13978d77e) |
| A forged signature: names the treasurer, signed by another key | `BadSignature` | [refused](https://stellar.expert/explorer/testnet/tx/23364a6489187bd33f295d531b9507b37c48938605c945807d91d87f9c538f81) |
| A co-signer is removed: signed by two, one name taken off in transit | `OverMandate` | [refused](https://stellar.expert/explorer/testnet/tx/12557f7e8fa8486aaea504aaacbaa7028fca64b084f931d8bd6387b67b6e4287) |
| An allowance for later: two officers approve one of them to draw money later | `StandingPower` | [refused](https://stellar.expert/explorer/testnet/tx/41a7218c27faae3688b946326533b76c1d09928eaafe26fb792e04a819b3b14c) |
| Officers rewrite the rules: two officers open a motion as the club | `NotForOfficers` | [refused](https://stellar.expert/explorer/testnet/tx/c742106989af24358033438256e3e235b945b713b1f2bac85a5fac80d839cf27) |
| Someone admitted late votes: joined after the motion opened | `JoinedTooLate` | [refused](https://stellar.expert/explorer/testnet/tx/c472b009173fad2c3b39d11a6546526f0e1a9a3cb06f6a78e8f5bb94658f49b5) |
<!--/-->

## Two devices, a permitted contract, and a club inside a club

<!--table:branch-->
| Step | On chain |
|---|---|
| Two officers on separate devices pay 120 USDC, more than either may send alone | [transaction](https://stellar.expert/explorer/testnet/tx/2cbbb633b5c66f6b9689670c82933808d02b43821e9e8d81e708b71cb20734c9) |
| The members vote to let two officers use the registry | [transaction](https://stellar.expert/explorer/testnet/tx/0ac1a4fad93e42ad12bf28c6ecf2cfcec5d5914e5741f5b85505f93c62d29697) |
| Two officers of the club found a branch, with the club as its treasurer | [transaction](https://stellar.expert/explorer/testnet/tx/22fd42f8147a28dc29553dc4a11c9969060e2cbe45f36e06f85b6625ffe672be) |
| The club sends its branch 30 USDC | [transaction](https://stellar.expert/explorer/testnet/tx/02b638e7e69a7030e9ff646c33e680e64d03e3a7f9c1ab359da59ecfc287f0e1) |
| The club's members agree to serve in the branch | [transaction](https://stellar.expert/explorer/testnet/tx/067d75bd25753518b0baf694d915c64c2f4da5ebcfb8469526f1e4ac9a4517c1) |
| The branch pays 10 USDC, signed by the club's own treasurer for the club | [transaction](https://stellar.expert/explorer/testnet/tx/4e01c72bddc3592e517fe4739d733396e4048b6322f868e72326c0d2c191f9fb) |
<!--/-->

## Deployment

<!--table:deployment-->
| Step | On chain |
|---|---|
| upload glebehold | [transaction](https://stellar.expert/explorer/testnet/tx/1d952ce8e26824331edba54db346091c1693b35e4d5c7908483d6966988b13a2) |
| upload registry | [transaction](https://stellar.expert/explorer/testnet/tx/66b92b230c2d6c0cddb17059cc385e718fbfe766b123d3e40ae4e7d52c21bcb2) |
| upload passkey | [transaction](https://stellar.expert/explorer/testnet/tx/b3abcc524aa84cdf62b3303c7e95d3bac5358ac0e636a63d52418a221f04e26d) |
| deploy registry | [transaction](https://stellar.expert/explorer/testnet/tx/fbe95a9ddaf3ea372b4ef30f733b8c1dc8938c9ab2c7c1476ce99804c0c64190) |
<!--/-->
