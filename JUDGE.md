# Checking this in ten minutes

1. **Fifteen seconds, or two minutes, in the browser.** Open https://glebehold.vercel.app/handover and a finished run is already there. "Play the recorded run" takes twelve seconds, and each line links to its transaction. "Run it live" makes a new one in about two minutes. Tick "I'll take the seat myself" first to be the new treasurer, with a passkey.
   **Or bring an account:** https://glebehold.vercel.app/check makes a real account that needs two of three people, and "Give this account seats" moves its money into a club.
2. **One minute.** On https://glebehold.vercel.app/break, set up a club and send all eight attacks. Each one lands on the network as a failed transaction with its reason.
3. **Five minutes, in a terminal.**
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
