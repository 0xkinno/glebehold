# Checking this in ten minutes

1. **Two minutes, in the browser.** Open https://glebehold.vercel.app/handover and press "Run every step for me". Each line links to its transaction. Tick "Take the seat yourself" first if you want to be the new treasurer, with a passkey.
2. **One minute.** On https://glebehold.vercel.app/break, set up a club and send all eight attacks. Each one lands on the network as a failed transaction with its reason.
3. **Three minutes, in a terminal.**
   ```bash
   git clone https://github.com/0xkinno/glebehold && cd glebehold && npm install
   ```
   ```bash
   npm run judge
   ```
   ```bash
   npm run verify
   ```
4. **The heart of the contract** is `__check_auth` in [contracts/glebehold/src/lib.rs](contracts/glebehold/src/lib.rs), about 100 lines.

What is unfinished is listed under "What is real and what is not" in the [README](README.md). If testnet is down, the site shows a recorded run and says so.
