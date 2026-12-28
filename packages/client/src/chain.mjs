// Talking to Stellar: accounts, sending, waiting, reading. Runs in Node and in the browser.
import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  StrKey,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "./sdk.mjs";

export const TESTNET = {
  name: "testnet",
  passphrase: Networks.TESTNET,
  rpc: "https://soroban-testnet.stellar.org",
  horizon: "https://horizon-testnet.stellar.org",
  friendbot: "https://friendbot.stellar.org",
  explorer: "https://stellar.expert/explorer/testnet",
  usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
};
export const UNIT = 10_000_000n; // USDC on Stellar has seven decimals

/** "12.5" -> 125000000n. Refuses anything it would have to round. */
export function units(text) {
  const m = /^(\d+)(?:\.(\d{1,7}))?$/.exec(String(text).trim());
  if (!m) throw new Error("Enter an amount like 40 or 40.50");
  if (m[1].replace(/^0+/, "").length > 11) throw new Error("That amount is too large");
  return BigInt(m[1]) * UNIT + BigInt((m[2] ?? "").padEnd(7, "0"));
}
export function money(value) {
  const v = BigInt(value),
    sign = v < 0n ? "-" : "",
    a = v < 0n ? -v : v;
  const cents = (a % UNIT).toString().padStart(7, "0").replace(/0+$/, "");
  const whole = (a / UNIT).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return sign + whole + (cents ? "." + cents.padEnd(2, "0") : "");
}

export const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export const unhex = (text) => Uint8Array.from(text.match(/../g) ?? [], (h) => parseInt(h, 16));
export const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Give up on an answer that never comes. */
export const within = (ms, promise) => {
  let timer;
  const late = new Promise((_, no) => {
    timer = setTimeout(() => no(new Error("The network did not answer in time.")), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};
const SILENT = 20_000;

/** The public RPC refuses bursts. Ask at most four things at once, and ask again when it is busy. */
function patient(server) {
  let running = 0;
  const queue = [];
  const slot = () => (running < 4 ? (running++, Promise.resolve()) : new Promise((r) => queue.push(r)));
  const free = () => {
    const next = queue.shift();
    next ? next() : running--;
  };
  // Each browser has its own words for a dropped connection.
  const busy = (text) =>
    /queue full|retry later|too many|429|50[234]|fetch failed|failed to fetch|load failed|network ?error/i.test(
      text ?? "",
    );
  for (const name of ["simulateTransaction", "getTransaction", "getLedgerEntries", "getLatestLedger", "getEvents"]) {
    const ask = server[name].bind(server);
    server[name] = async (...args) => {
      await slot();
      try {
        for (let i = 0; ; i++) {
          try {
            const got = await within(SILENT, ask(...args));
            if (i === 7 || !busy(got?.error)) return got;
          } catch (e) {
            if (i === 7 || !busy(e.message)) throw e;
          }
          await pause(400 * 2 ** Math.min(i, 4) + Math.random() * 300);
        }
      } finally {
        free();
      }
    };
  }
  return server;
}

export class Chain {
  constructor(net = TESTNET) {
    this.net = net;
    this.rpc = patient(new rpc.Server(net.rpc));
    this.horizon = new Horizon.Server(net.horizon);
    this.usdc = new Asset("USDC", net.usdcIssuer);
    this.coin = this.usdc.contractId(net.passphrase);
  }
  link(hash) {
    return `${this.net.explorer}/tx/${hash}`;
  }

  async friendbot(address) {
    for (let i = 0; ; i++) {
      const res = await fetch(`${this.net.friendbot}?addr=${encodeURIComponent(address)}`).catch(() => null);
      if (res?.ok) break;
      if (i === 4) throw new Error("The test network did not hand out test XLM. Try again in a minute.");
      await pause(1500 * (i + 1));
    }
    await this.account(address);
  }

  /** The account as RPC sees it, waiting out the moment before a new one is visible. */
  async account(address) {
    for (let i = 0; ; i++) {
      try {
        return await this.rpc.getAccount(address);
      } catch (e) {
        // The SDK says "not found" even when nobody answered, so ask something else first.
        await this.rpc.getLatestLedger().catch(() => {
          throw new Error("The test network is not answering. Nothing was sent.");
        });
        if (i === 8) throw e;
        await pause(1000);
      }
    }
  }

  async builder(source, fee = BASE_FEE, seconds = 120) {
    const a = await this.account(source);
    return new TransactionBuilder(new Account(a.accountId(), a.sequenceNumber()), {
      fee,
      networkPassphrase: this.net.passphrase,
    }).setTimeout(seconds);
  }

  /** What became of a transaction, or null if the network cannot be asked right now. */
  async fate(hash) {
    return this.rpc.getTransaction(hash).catch(() => null);
  }
  /**
   * Send a signed transaction and wait. `mayFail` returns a failure instead of throwing it.
   * A lost answer is not a failure: the network may have taken it, and saying otherwise
   * could lead someone to pay twice. So from the first attempt on, only the network's own
   * record of this hash, or its time limit, decides.
   */
  async submit(tx, { mayFail = false } = {}) {
    const hash = hex(tx.hash());
    const unknown = () =>
      Object.assign(new Error(`The network has not said what became of this. Look up ${hash} before you try again.`), {
        unknown: hash,
      });
    for (let i = 0; ; i++) {
      const sent = await within(SILENT, this.rpc.sendTransaction(tx)).catch(() => null);
      if (!sent || sent.status === "PENDING" || sent.status === "DUPLICATE") break;
      const known = await this.fate(hash); // refused now, but perhaps because an earlier copy is already in
      if (known?.status === "SUCCESS" || known?.status === "FAILED") break;
      if (sent.status === "TRY_AGAIN_LATER" && i < 6) {
        await pause(2000);
        continue;
      }
      if (!known) throw unknown();
      throw new Error(`The network did not take the transaction: ${sent.errorResult?.result?.type ?? sent.status}`);
    }
    // Zero, or nothing, means the network may accept it at any time.
    const deadline = Number((tx.innerTransaction ?? tx).timeBounds?.maxTime ?? 0) || Infinity;
    const patience = Date.now() / 1000 + 300;
    for (let i = 1; ; i++) {
      const got = await this.fate(hash);
      if (got?.status === "SUCCESS")
        return { hash, ok: true, ledger: got.ledger, at: Number(got.createdAt), value: got.returnValue, got };
      if (got?.status === "FAILED") {
        if (mayFail) return { hash, ok: false, ledger: got.ledger, at: Number(got.createdAt), got };
        throw Object.assign(new Error(`Transaction ${hash} failed on the network`), { failed: hash });
      }
      if (got && Number(got.latestLedgerCloseTime) > deadline)
        throw Object.assign(
          new Error("The network was too busy and dropped this. Nothing happened, so it is safe to try again."),
          { failed: hash },
        );
      if (Date.now() / 1000 > patience) throw unknown();
      if (i % 10 === 0) await within(SILENT, this.rpc.sendTransaction(tx)).catch(() => {}); // a busy node can forget it
      await pause(1000);
    }
  }

  /** Classic operations, signed by every keypair given. The first one pays. */
  async classic(ops, signers) {
    const b = await this.builder(signers[0].publicKey(), String(Number(BASE_FEE) * 100));
    for (const op of ops) b.addOperation(op);
    const tx = b.build();
    tx.sign(...signers);
    return this.submit(tx);
  }

  /** One contract call where the source account is the only signer needed. */
  async invoke(op, keypair, opts) {
    const tx = (await this.builder(keypair.publicKey(), "10000")).addOperation(op).build();
    const ready = await this.prepare(tx);
    ready.sign(keypair);
    return this.submit(ready, opts);
  }

  async prepare(tx) {
    const sim = await this.rpc.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim);
    return rpc.assembleTransaction(tx, sim).build();
  }

  /** Read a contract without signing anything. */
  async read(contract, fn, args = []) {
    const source = new Account(Keypair.random().publicKey(), "0");
    const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: this.net.passphrase })
      .setTimeout(60)
      .addOperation(Operation.invokeContractFunction({ contract, function: fn, args }))
      .build();
    const sim = await this.rpc.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim);
    return sim.result.retval;
  }

  async balance(address) {
    return BigInt(scValToNative(await this.read(this.coin, "balance", [Address.fromString(address).toScVal()])));
  }

  transferOp(from, to, amount) {
    return Operation.invokeContractFunction({
      contract: this.coin,
      function: "transfer",
      args: [
        Address.fromString(from).toScVal(),
        Address.fromString(to).toScVal(),
        nativeToScVal(amount, { type: "i128" }),
      ],
    });
  }

  approveOp(from, spender, amount, untilLedger) {
    return Operation.invokeContractFunction({
      contract: this.coin,
      function: "approve",
      args: [
        Address.fromString(from).toScVal(),
        Address.fromString(spender).toScVal(),
        nativeToScVal(amount, { type: "i128" }),
        nativeToScVal(untilLedger, { type: "u32" }),
      ],
    });
  }

  /** Buy Circle's test USDC with test XLM on the testnet market. */
  async buyUsdc(keypair, amount, maxXlm = "5000") {
    const text = money(amount).replace(/,/g, "");
    return this.classic(
      [
        Operation.changeTrust({ asset: this.usdc }),
        Operation.pathPaymentStrictReceive({
          sendAsset: Asset.native(),
          sendMax: maxXlm,
          destination: keypair.publicKey(),
          destAsset: this.usdc,
          destAmount: text,
          path: [],
        }),
      ],
      [keypair],
    );
  }
}

/** Turn a failed simulation into an error that carries the network's own events. */
export function refusal(sim) {
  const text = String(sim.error ?? "The network refused this call");
  const e = new Error(text.split("\n")[0]);
  e.detail = text;
  e.events = sim.events ?? [];
  return e;
}

/**
 * The error code a given contract raised, read from diagnostic events. Works on
 * a simulation's events and on those of a transaction that failed in a ledger.
 */
export function codeFrom(events, contract) {
  for (const d of events ?? []) {
    const { contractId, body } = d.event;
    if (!contractId || body.v0.topics[0]?.type !== "scvSymbol" || scValToNative(body.v0.topics[0]) !== "error")
      continue;
    const raised = body.v0.topics[1] && scValToNative(body.v0.topics[1]);
    // The host's summary: ["failed account authentication with error", account, code]
    const data = scValToNative(body.v0.data);
    if (Array.isArray(data) && data[1] === contract && data[2]?.type === "contract") return data[2].code;
    if (raised?.type === "contract" && StrKey.encodeContract(contractId.value ?? contractId) === contract)
      return raised.code;
  }
  return null;
}

export { Address, Asset, Keypair, Operation, nativeToScVal, scValToNative, xdr };
