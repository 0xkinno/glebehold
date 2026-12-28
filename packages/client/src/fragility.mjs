// How many people can an ordinary Stellar account lose? Plain arithmetic on public data.

/** Smallest number of signers whose loss leaves less than `need`. 0 if it is already short. */
function losses(weights, need) {
  const heaviest = [...weights].sort((a, b) => b - a);
  let left = heaviest.reduce((a, b) => a + b, 0);
  for (let n = 0; n <= heaviest.length; n++) {
    if (left < need) return n;
    left -= heaviest[n] ?? 0;
  }
  return heaviest.length;
}

/** @param account a Horizon account record */
export function fragility(account) {
  const weights = account.signers.map((s) => s.weight).filter((w) => w > 0);
  // A threshold of zero still needs one valid signature.
  const { high_threshold: high, med_threshold: med } = account.thresholds;
  return {
    signers: weights.length,
    weights,
    toChangeSigners: Math.max(high, 1),
    toPay: Math.max(med, 1),
    toLoseControl: losses(weights, Math.max(high, 1)),
    toStopPaying: losses(weights, Math.max(med, 1)),
  };
}

/** The answer in one sentence. */
export function verdict(f) {
  if (f.signers === 0) return "Nobody can sign for this account. It is locked for good.";
  if (f.toLoseControl === 0) return "Nobody can change who controls this account, even with everyone present.";
  if (f.signers === 1) return "One key controls this account. Lose it and nobody can change who controls it.";
  if (f.toLoseControl === 1) return "Lose one more person and nobody can change who controls this account.";
  if (f.toLoseControl >= f.signers)
    return `Any one of its ${f.signers} signers can change who controls this account, alone.`;
  return `This account can lose ${f.toLoseControl - 1} ${f.toLoseControl === 2 ? "person" : "people"}. After ${f.toLoseControl}, nobody can change who controls it.`;
}
