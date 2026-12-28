# Running Glebehold

Needs Node 22.12 or later. Contract work also needs Rust 1.100.1 with the `wasm32v1-none` target and Stellar CLI 30.1.0.

| To | Run |
|---|---|
| Install | `npm install` |
| Start the site at http://localhost:5173 | `npm start` |
| Run a handover and eight attacks on testnet, about two and a half minutes | `npm run judge` |
| Check every documented transaction and the deployed code | `npm run verify` |
| Test the client | `npm test` |
| Test the contracts | `cargo test --workspace` |
| Compare a fresh build with the deployed code | `scripts/verify-deployed.sh` |
| Recompute every published number | `npm run facts` |

No keys or accounts are needed. The scripts make testnet accounts and fund them from Friendbot.
Passkeys need `localhost` or an https address; `127.0.0.1` will not do.
