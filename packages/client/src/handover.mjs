// The whole handover, one step at a time. The page at /handover, `npm run judge`
// and the unattended runs all use this file, so they show the same thing.
import { Address, Asset, Operation, Keypair, UNIT, nativeToScVal, pause, unhex } from "./chain.mjs";
import { clubReason, found, motion } from "./club.mjs";
import { GrantDesk } from "./desk.mjs";
import { OfficeAddress, contractAddress, makeOfficeAddress, random } from "./office-address.mjs";
import { honestDraw, honestPayment, readsAbout, sendRefused, sendRefusedDraw } from "./refuse.mjs";

export const CAST = [
  { key: "victor", name: "Víctor", office: "treasurer" },
  { key: "daniel", name: "Daniel", office: "chair" },
  { key: "lucia", name: "Lucía", office: "secretary" },
  { key: "mateo", name: "Mateo" },
  { key: "ines", name: "Inés" },
];
export const OFFICES = [
  { name: "treasurer", per_payment: 100n * UNIT, per_period: 250n * UNIT },
  { name: "chair", per_payment: 0n, per_period: 0n },
  { name: "secretary", per_payment: 0n, per_period: 0n },
];
const DAY = 86_400n;

export class Handover {
  /**
   * @param at  { registry, desk } where the contracts are
   * @param on      called with { step, label, hash, ok, at, why } for every transaction
   * @param powers    the hash of an unchanged OpenZeppelin contract. With it, the treasurer's office
   *                  also becomes the admin of a token and the owner of that contract
   * @param newcomer  someone to sit as the new treasurer instead of Mateo: { name, address, sign }
   */
  constructor(
    chain,
    { registry, desk },
    {
      on = () => {},
      notice = 45,
      fund = 500n * UNIT,
      grant = 90n * UNIT,
      clinic = 40n * UNIT,
      roofer = 90n * UNIT,
      newcomer = null,
      powers = null,
    } = {},
  ) {
    Object.assign(this, { chain, registry, on, notice, fund, set: grant, bills: { clinic, roofer }, powers, log: [] });
    this.people = Object.fromEntries(
      CAST.map((c) => {
        const keypair = Keypair.random();
        return [c.key, { ...c, keypair, address: keypair.publicKey() }];
      }),
    );
    if (newcomer) this.people.mateo = { key: "mateo", ...newcomer };
    this.desk = new GrantDesk(chain, desk);
    this.fee = Keypair.random();
    this.clinic = Keypair.random();
    this.roofer = Keypair.random();
    this.issuer = Keypair.random();
  }
  note(step, label, r, why) {
    const line = { step, label, hash: r.hash, ok: r.ok, at: r.at, ledger: r.ledger, ...(why && { why }) };
    this.log.push(line);
    this.on(line);
    return r;
  }

  /** 1. Accounts, the club, its money, and a grant only its treasurer can draw. */
  async setup() {
    const { chain, people } = this;
    await chain.friendbot(this.fee.publicKey());
    const everyone = [
      ...Object.values(people).flatMap((p) => p.keypair ?? []),
      this.clinic,
      this.roofer,
      ...(this.powers ? [this.issuer] : []),
    ];
    const amount = ((this.fund + this.set) / UNIT).toString();
    this.note(
      1,
      "Five members and two suppliers get accounts",
      await chain.classic(
        [
          ...everyone.map((k) => Operation.createAccount({ destination: k.publicKey(), startingBalance: "20" })),
          ...[this.fee, this.clinic, this.roofer].map((k) =>
            Operation.changeTrust({ asset: chain.usdc, source: k.publicKey() }),
          ),
          Operation.pathPaymentStrictReceive({
            sendAsset: Asset.native(),
            sendMax: "7000",
            destination: this.fee.publicKey(),
            destAsset: chain.usdc,
            destAmount: amount,
            path: [],
          }),
        ],
        [this.fee, this.clinic, this.roofer],
      ),
    );
    const r = await found(
      chain,
      this.registry,
      { address: this.fee.publicKey(), keypair: this.fee },
      {
        name: "Club San Miguel",
        rules: {
          notice: BigInt(this.notice),
          adjourned_notice: 180n,
          window: DAY,
          quorum_bps: 5000,
          term: 365n * DAY,
          period: 30n * DAY,
          joint_limit: 400n * UNIT,
        },
        offices: OFFICES,
        members: CAST.map((c) => people[c.key].address),
        first: CAST.filter((c) => c.office).map((c) => [c.office, people[c.key].address]),
      },
    );
    this.club = r.club;
    this.note(1, "The club is founded", r);
    await Promise.all([this.fundClub(), this.powers && this.givePowers()]);
  }
  async fundClub() {
    const { chain } = this;
    this.note(
      1,
      "Money goes in",
      await chain.invoke(chain.transferOp(this.fee.publicKey(), this.club.address, this.fund), this.fee),
    );
    const until = BigInt(Math.floor(Date.now() / 1000)) + 90n * DAY;
    const given = await this.desk.give(this.fee, {
      body: this.club.address,
      office: "treasurer",
      amount: this.set,
      until,
    });
    this.grant = given.id;
    this.note(1, "A donor sets money aside for the roof", given);
  }

  /**
   * Two contracts that know nothing about clubs: Stellar's own token contract, and
   * OpenZeppelin's example with an owner. Both get the treasurer's office as their boss.
   */
  async givePowers() {
    const { chain, club, issuer, clinic, roofer } = this;
    const { passphrase } = chain.net;
    const meals = new Asset("MEALS", issuer.publicKey());
    const [officeSalt, shopSalt] = [random(), random()];
    const seat = contractAddress(passphrase, roofer.publicKey(), officeSalt);
    this.token = meals.contractId(passphrase);
    this.shop = contractAddress(passphrase, clinic.publicKey(), shopSalt);
    this.seat = new OfficeAddress(chain, seat);
    const locks = [
      { contract: this.token, call: "mint" },
      { contract: this.shop, call: "increment" },
    ];
    const boss = Address.fromString(seat).toScVal();
    await Promise.all([
      makeOfficeAddress(chain, roofer, { body: club.address, office: "treasurer", locks }, officeSalt).then((r) =>
        this.note(1, "The treasurer's office gets an address of its own", r),
      ),
      (async () => {
        await chain.invoke(Operation.createStellarAssetContract({ asset: meals }), issuer);
        const op = Operation.invokeContractFunction({ contract: this.token, function: "set_admin", args: [boss] });
        this.note(1, "A token for meals gets that address as its admin", await chain.invoke(op, issuer));
      })(),
      chain
        .invoke(
          Operation.createCustomContract({
            address: Address.fromString(clinic.publicKey()),
            wasmHash: unhex(this.powers),
            salt: shopSalt,
            constructorArgs: [boss],
          }),
          clinic,
        )
        .then((r) => this.note(1, "An OpenZeppelin contract gets it as its owner", r)),
    ]);
  }
  /** The two things the treasurer may do with that power alone. */
  mintOp(amount = 5n * UNIT) {
    return Operation.invokeContractFunction({
      contract: this.token,
      function: "mint",
      args: [Address.fromString(this.club.address).toScVal(), nativeToScVal(amount, { type: "i128" })],
    });
  }
  shopOp() {
    return Operation.invokeContractFunction({ contract: this.shop, function: "increment", args: [] });
  }
  /** One person uses both. Two suppliers pay the fees, so that both can go at once. */
  async useBoth(key, step) {
    const { name, keypair } = this.people[key];
    const one = async (labels, op, payer) => {
      const label = `${name} ${labels[name === "You" ? 1 : 0]}`;
      if (this.noted(step, label)) return;
      const r = await this.seat.use(op, this.officer(key), payer);
      this.note(step, label, r);
      return r.data;
    };
    const mint = () => one(["issues 5 meal tokens", "issue 5 meal tokens"], this.mintOp(), this.clinic);
    const shop = () =>
      one(["uses the OpenZeppelin contract", "use the OpenZeppelin contract"], this.shopOp(), this.roofer);
    // A device asks for one signature at a time.
    const [mintData, shopData] = keypair ? await Promise.all([mint(), shop()]) : [await mint(), await shop()];
    this.useData ??= { mint: mintData, shop: shopData };
  }
  /** True if this is done already, so that trying a step again never sends it twice. */
  noted(step, label) {
    return this.log.some((l) => l.step === step && l.label === label);
  }
  /** The former treasurer tries both. Nobody told either contract about the vote. */
  async tryBoth() {
    const victor = [this.officer("victor")];
    const one = async (label, op, data, payer) => {
      if (this.noted(10, label)) return;
      const reads = readsAbout(data, victor[0].address, this.people.mateo.address);
      const r = await sendRefused(this.seat, { op, officers: victor, reads }, { data }, payer);
      return this.note(10, label, r, r.why);
    };
    return Promise.all([
      one("Víctor tries to issue meal tokens", this.mintOp(), this.useData.mint, this.clinic),
      one("Víctor tries the OpenZeppelin contract", this.shopOp(), this.useData.shop, this.roofer),
    ]);
  }

  officer(key) {
    const { address, keypair, sign } = this.people[key];
    return { address, ...(keypair ? { keypair } : { sign }) };
  }

  /** 2. The treasurer pays a bill alone. */
  async payClinic() {
    const [r] = await Promise.all([
      this.club.pay(this.clinic.publicKey(), this.bills.clinic, [this.officer("victor")], this.fee),
      this.powers && this.useBoth("victor", 2),
    ]);
    return this.note(2, "Víctor pays the clinic's supplier", r);
  }
  /**
   * The treasurer signs one more payment, which nobody sends yet. What an honest
   * payment and draw use is noted here too, while the treasurer may still make them.
   */
  async signEarly() {
    const victor = this.officer("victor");
    [this.payData, this.drawData] = await Promise.all([
      honestPayment(this.club, { to: this.roofer.publicKey(), amount: UNIT, officers: [victor] }, this.fee),
      honestDraw(this.desk, victor, this.grant, UNIT),
    ]);
    this.early = await this.club.signPayment(
      this.clinic.publicKey(),
      this.bills.clinic,
      [this.officer("victor")],
      this.fee,
    );
    return this.early;
  }
  /** 3. Lucía calls the motion and three members vote for it. */
  async vote() {
    const { lucia, mateo, ines, daniel } = this.people;
    // Asked again after a dropped connection, it goes on from where it stopped.
    if (!this.motion) {
      const r = await this.club.callMotion(lucia, motion.elect("treasurer", mateo.address));
      this.motion = r.id;
      this.note(3, `Lucía calls a vote: ${mateo.name === "You" ? "you" : mateo.name} for treasurer`, r);
      this.opened = r.at;
    }
    const ballots = await Promise.allSettled(
      [lucia, ines, daniel]
        .filter((p) => !this.log.some((l) => l.label === `${p.name} votes yes`))
        .map(async (p) => this.note(3, `${p.name} votes yes`, await this.club.vote(p, this.motion, true))),
    );
    const lost = ballots.find((b) => b.status === "rejected");
    if (lost) throw lost.reason;
  }
  /** 4. The vote is decided, the notice still runs, and the treasurer tries to spend. */
  async trySpend() {
    const op = this.chain.transferOp(this.club.address, this.roofer.publicKey(), UNIT);
    const r = await sendRefused(
      this.club,
      { op, officers: [this.officer("victor")] },
      { data: this.payData },
      this.fee,
    );
    return this.note(4, "Víctor tries to spend before the notice ends", r, r.why);
  }
  /** 5. The same at the grant desk, a contract nobody told about the vote. */
  async tryDesk() {
    const r = await sendRefusedDraw(this.desk, this.officer("victor"), this.grant, UNIT, this.drawData);
    return this.note(5, "Víctor tries the grant desk", r, r.why);
  }
  /** Keep trying until the notice has run out on the network's own clock. */
  async whenCarried(attempt, tick = () => {}) {
    for (let i = 0; ; i++) {
      try {
        return await attempt();
      } catch (e) {
        if (clubReason(e, this.club.address)?.name !== "NoticeRunning" || i > 240) throw e;
        tick();
        await pause(1500);
      }
    }
  }
  /** 6. Mateo signs for the seat as soon as the notice is over. */
  async accept(tick) {
    return this.note(
      6,
      `${this.people.mateo.name} ${this.people.mateo.name === "You" ? "take" : "takes"} the treasurer's seat`,
      await this.whenCarried(() => this.club.takeOffice(this.people.mateo, this.motion, { payer: this.fee }), tick),
    );
  }
  /** A payment that would work now. With a newcomer it is the other two officers', so no device has to ask twice. */
  honest() {
    const officers = this.people.mateo.keypair
      ? [this.officer("mateo")]
      : [this.officer("daniel"), this.officer("lucia")];
    return { to: this.roofer.publicKey(), amount: UNIT, officers };
  }
  /** The former treasurer's key after the handover, tried again on the open network. */
  async tryOldKey() {
    const op = this.chain.transferOp(this.club.address, this.roofer.publicKey(), UNIT);
    const r = await sendRefused(this.club, { op, officers: [this.officer("victor")] }, this.honest(), this.fee);
    return this.note(9, "Víctor's key tries to pay", r, r.why);
  }
  async tryEarly() {
    const r = await sendRefused(this.club, this.early, this.honest(), this.fee);
    return this.note(9, "The payment Víctor signed earlier is sent", r, r.why);
  }
  /** 7. The new treasurer draws the grant into the club's account. */
  async draw() {
    const { mateo } = this.people;
    return this.note(
      7,
      `${mateo.name} ${mateo.name === "You" ? "draw" : "draws"} the grant into the club's account`,
      await this.desk.draw(this.officer("mateo"), this.grant, this.set, { payer: this.fee }),
    );
  }
  /** 7, continued. Two contracts that were never told: the old treasurer is refused in both, the new one is not. */
  async bothFollow() {
    await this.tryBoth();
    await this.useBoth("mateo", 10);
  }
  /** 8. The new treasurer pays the bill that was waiting. */
  async payRoofer() {
    return this.note(
      8,
      `${this.people.mateo.name} ${this.people.mateo.name === "You" ? "pay" : "pays"} the roofer`,
      await this.club.pay(this.roofer.publicKey(), this.bills.roofer, [this.officer("mateo")], this.fee),
    );
  }

  /** What the network says at the end, read back rather than remembered. */
  async result() {
    const [state, roofer, clinic] = await Promise.all([
      this.club.state(),
      this.chain.balance(this.roofer.publicKey()),
      this.chain.balance(this.clinic.publicKey()),
    ]);
    return {
      club: this.club.address,
      founded: this.log[1]?.at,
      state,
      roofer,
      supplier: this.roofer.publicKey(),
      clinic,
      log: this.log,
      motion: this.motion,
      ...(this.powers && { powers: { seat: this.seat.address, token: this.token, shop: this.shop } }),
      people: Object.values(this.people).map(({ key, name, address }) => ({ key, name, address })),
    };
  }

  /** Sell what the suppliers were paid, so repeated runs do not empty the test market. */
  async tidy() {
    const sell = async (k) => {
      const have = await this.chain.balance(k.publicKey());
      if (have === 0n) return;
      const text = `${have / UNIT}.${(have % UNIT).toString().padStart(7, "0")}`;
      await this.chain.classic(
        [
          Operation.pathPaymentStrictSend({
            sendAsset: this.chain.usdc,
            sendAmount: text,
            destination: k.publicKey(),
            destAsset: Asset.native(),
            destMin: "0.0000001",
            path: [],
          }),
        ],
        [k],
      );
    };
    await Promise.all([this.clinic, this.roofer].map(sell));
  }
}

/**
 * The same loss on two ordinary shared accounts, where two of three must sign.
 * One loses two people and its last signer asks to replace a key. The other
 * loses only one. They are separate, so the first really does stay stuck.
 */
export async function twoOfThree(chain) {
  const payer = Keypair.random();
  await chain.friendbot(payer.publicKey());
  const [stuck, saved] = [0, 1].map(() => Array.from({ length: 3 }, () => Keypair.random()));
  const make = ([account, ...others]) => [
    Operation.createAccount({ destination: account.publicKey(), startingBalance: "10" }),
    ...others.map((k) =>
      Operation.setOptions({
        source: account.publicKey(),
        signer: { ed25519PublicKey: k.publicKey(), weight: 1 },
      }),
    ),
    Operation.setOptions({
      source: account.publicKey(),
      masterWeight: 1,
      lowThreshold: 1,
      medThreshold: 2,
      highThreshold: 2,
    }),
  ];
  const made = await chain.classic([...make(stuck), ...make(saved)], [payer, stuck[0], saved[0]]);
  const replace = async ([account], signers) => {
    const tx = (await chain.builder(account.publicKey(), "10000"))
      .addOperation(Operation.setOptions({ signer: { ed25519PublicKey: Keypair.random().publicKey(), weight: 1 } }))
      .build();
    tx.sign(...signers);
    const sent = await chain.rpc.sendTransaction(tx);
    const result = sent.errorResult?.result;
    return { status: sent.status, code: result?.type, inner: result?.results?.[0]?.type, hash: sent.hash, tx };
  };
  const [alone, two] = await Promise.all([replace(stuck, [stuck[1]]), replace(saved, saved.slice(1))]);
  return { address: stuck[0].publicKey(), made: made.hash, alone, two };
}
