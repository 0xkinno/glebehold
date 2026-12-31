#!/usr/bin/env bash
# Build the contracts from this source and compare them with the code on the network.
# Needs Rust 1.100.1 with the wasm32v1-none target, and Stellar CLI 30.1.0.
set -euo pipefail
cd "$(dirname "$0")/.."
cli="${STELLAR:-stellar}"
command -v "$cli" >/dev/null || { echo "Stellar CLI not found: $cli"; exit 1; }
out=$(mktemp -d)
"$cli" contract build --out-dir "$out" >"$out/log" 2>&1 || { cat "$out/log"; exit 1; }
for name in glebehold registry passkey wallet_seat grant_desk office_address; do
  want=$(node -p "require('./deployments/testnet.json').wasm['$name']")
  got=$(sha256sum "$out/$name.wasm" | cut -d' ' -f1)
  [ "$want" = "$got" ] || { echo "FAIL $name: built $got, deployed $want"; exit 1; }
  echo "PASS $name $got"
done
# OpenZeppelin's example, unchanged, which the handover gives to an office.
(cd outside/ownable && "$cli" contract build --out-dir "$out" >"$out/log" 2>&1) || { cat "$out/log"; exit 1; }
want=$(node -p "require('./deployments/testnet.json').outside.ownable")
got=$(sha256sum "$out/ownable_example.wasm" | cut -d' ' -f1)
[ "$want" = "$got" ] || { echo "FAIL ownable: built $got, deployed $want"; exit 1; }
echo "PASS ownable $got"
