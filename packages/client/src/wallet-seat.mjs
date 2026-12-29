// A person whose key is in a wallet app. The app cannot sign for an office, but it can sign a
// message, so an account of theirs on Stellar writes the request in words and checks the signature.
import { StrKey, TransactionBuilder, contract, hash } from "./sdk.mjs";
import { Address, Keypair, Operation, hex, nativeToScVal, scValToNative, unhex, xdr } from "./chain.mjs";
import { seatHash, seatSpec } from "./spec.mjs";

const SPEC = new contract.Spec(seatSpec);
const utf8 = (text) => new TextEncoder().encode(text);
/** Always the same, so a wallet finds its seat again from any device with nothing saved. */
const SALT = hash(utf8("glebehold wallet seat 1"));

/** Where this wallet's seat account is, or will be. Only the wallet itself can open an account there. */
export function seatAddress(wallet, passphrase) {
  const from = new xdr.ContractIdPreimageFromAddress({ address: Address.fromString(wallet).toScAddress(), salt: SALT });
  const id = new xdr.HashIdPreimageContractId({
    networkId: hash(utf8(passphrase)),
    contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(from),
  });
  return StrKey.encodeContract(hash(xdr.HashIdPreimage.envelopeTypeContractId(id).toXDR()));
}

/** What a wallet's key signs for a message: SEP-53. */
export const messageHash = (message) => hash(utf8(`Stellar Signed Message:\n${message}`));

/** Every call in a request, in the order the network hands them to the account. */
function calls({ function: fn, subInvocations }) {
  const call = fn.contractFn;
  if (!call) throw new Error("This request cannot be put into words, so your wallet was not asked to sign it.");
  const part = (key, val) => new xdr.ScMapEntry({ key: nativeToScVal(key, { type: "symbol" }), val });
  const context = xdr.ScVal.scvMap([
    part("args", xdr.ScVal.scvVec(call.args)),
    part("contract", xdr.ScVal.scvAddress(call.contractAddress)),
    part("fn_name", xdr.ScVal.scvSymbol(call.functionName)),
  ]);
  return [xdr.ScVal.scvVec([nativeToScVal("Contract", { type: "symbol" }), context]), ...subInvocations.flatMap(calls)];
}

/** Wallets return 64 bytes, as they are, in base64 or in hex. */
function rawSignature(given) {
  if (typeof given !== "string") return new Uint8Array(given ?? []);
  if (/^[0-9a-f]{128}$/i.test(given)) return unhex(given);
  return Uint8Array.from(atob(given), (c) => c.charCodeAt(0));
}

/**
 * `wallet` is { address, signTransaction(xdr), signMessage(text) }. The account is opened the first
 * time it has to sign, with one transaction from the wallet. `open()` does that earlier.
 */
export function walletSeat(chain, wallet) {
  const address = seatAddress(wallet.address, chain.net.passphrase);
  let opening = null;
  const isOpen = () =>
    chain.read(address, "key").then(
      () => true,
      () => false,
    );
  const create = async () => {
    if (await isOpen()) return;
    await chain.account(wallet.address).catch((e) => {
      if (!chain.net.friendbot) throw e;
      return chain.friendbot(wallet.address); // a wallet new to the test network has nothing to pay the fee with
    });
    const op = Operation.createCustomContract({
      address: Address.fromString(wallet.address),
      wasmHash: unhex(seatHash),
      constructorArgs: SPEC.funcArgsToScVals("__constructor", {
        key: StrKey.decodeEd25519PublicKey(wallet.address),
        coin: chain.coin,
      }),
      salt: SALT,
    });
    const tx = (await chain.builder(wallet.address, "10000", 300)).addOperation(op).build();
    const signed = await wallet.signTransaction((await chain.prepare(tx)).toXDR());
    await chain.submit(TransactionBuilder.fromXDR(signed, chain.net.passphrase));
  };
  const open = () => {
    opening ??= create().catch((e) => {
      opening = null;
      throw e;
    });
    return opening;
  };
  return {
    address,
    open,
    async sign(preimage, payload) {
      await open();
      const { invocation } = preimage.sorobanAuthorizationWithAddress ?? preimage.sorobanAuthorization;
      const args = [xdr.ScVal.scvBytes(payload), xdr.ScVal.scvVec(calls(invocation))];
      const words = String(scValToNative(await chain.read(address, "words", args)));
      // The words come from the network. Whatever else it may answer, a wallet is only asked for this.
      if (!words.startsWith("Glebehold\n") || !words.endsWith(`\nCode ${hex(payload)}`))
        throw new Error("The network did not put this request into words. Nothing was signed.");
      const signature = rawSignature(await wallet.signMessage(words));
      if (signature.length !== 64 || !Keypair.fromPublicKey(wallet.address).verify(messageHash(words), signature))
        throw new Error(
          `Your wallet signed with another account, or in a way Stellar cannot check. Open ${wallet.address.slice(0, 4)}…${wallet.address.slice(-4)} in it and try again. Nothing was sent.`,
        );
      return { signatureScVal: xdr.ScVal.scvBytes(signature) };
    },
  };
}
