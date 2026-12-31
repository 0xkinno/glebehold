# Checking this in ten minutes

The story first, in 2 minutes 50: [the film](https://youtu.be/dL8ZRN69lEY).

1. **Fifteen seconds, or two minutes, in the browser.** Open https://glebehold.vercel.app/handover and a finished run is already there. "Play the recorded run" takes fourteen seconds, and each line links to its transaction. "Run it live" makes a new one in about two minutes. Tick "I'll take the seat myself" first to be the new treasurer, with a passkey. Connect Varial first, set to the test network, and you do it with your own wallet instead.
   **Or bring an account:** https://glebehold.vercel.app/check makes a real account that needs two of three people, and "Give this account seats" moves its money into a club.
   **Or bring a contract:** the same page makes a test token with one admin key, says how many people that can lose, and gives the power to an office.
2. **Two or three minutes.** On https://glebehold.vercel.app/break, set up a club, which takes about a minute, and send the eight attacks one by one. `npm run judge` sends four more: two during the notice, and two at contracts that never heard of us. Each one lands on the network as a failed transaction with its reason.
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
