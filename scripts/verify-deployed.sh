#!/usr/bin/env bash
# Build the contracts from this source and compare them with the code on the network.
# Needs Rust 1.100.1 with the wasm32v1-none target, and Stellar CLI 30.1.0.
set -euo pipefail
cd "$(dirname "$0")/.."
out=$(mktemp -d)
"${STELLAR:-stellar}" contract build --out-dir "$out" >/dev/null 2>&1
for name in glebehold registry passkey grant_desk; do
  want=$(node -p "require('./deployments/testnet.json').wasm['$name']")
  got=$(sha256sum "$out/$name.wasm" | cut -d' ' -f1)
  [ "$want" = "$got" ] || { echo "FAIL $name: built $got, deployed $want"; exit 1; }
  echo "PASS $name $got"
done
