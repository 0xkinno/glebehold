// A person whose key is a passkey: made and used by their own device, never seen by this code.
import { contract, hash } from "./sdk.mjs";
import { Address, Operation, hex, scValToNative, unhex } from "./chain.mjs";
import { passkeyHash, passkeySpec } from "./spec.mjs";

const SPEC = new contract.Spec(passkeySpec);
const ASSERTION = SPEC.getFunc("__check_auth").inputs[1].type;
const ORDER = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;

/** ECDSA signatures arrive as DER. The network wants r and s, with s in the lower half. */
export function compact(der) {
  const at = der[1] & 0x80 ? 3 : 2;
  const int = (i) => {
    if (der[i] !== 2) throw new Error("This is not a signature");
    return [BigInt("0x" + hex(der.slice(i + 2, i + 2 + der[i + 1]))), i + 2 + der[i + 1]];
  };
  const [r, next] = int(at);
  let [s] = int(next);
  if (s > ORDER / 2n) s = ORDER - s;
  return unhex(r.toString(16).padStart(64, "0") + s.toString(16).padStart(64, "0"));
}

const utf8 = (text) => new TextEncoder().encode(text);

/** Ask the device for a new passkey, then give it an account on Stellar. `payer` covers the fee. */
export async function newPasskey(chain, payer, name) {
  const site = location.hostname;
  const made = await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { id: site, name: "Glebehold" },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name, displayName: name },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }], // ES256, the curve the network can check
      authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
      timeout: 120_000,
    },
  });
  const spki = made.response.getPublicKey?.();
  if (!spki) throw new Error("This browser does not share the passkey's public key");
  const key = new Uint8Array(spki).slice(-65); // the last 65 bytes are the point itself
  const op = Operation.createCustomContract({
    address: Address.fromString(payer.publicKey()),
    wasmHash: unhex(passkeyHash),
    constructorArgs: SPEC.funcArgsToScVals("__constructor", { key, site: hash(utf8(site)) }),
    salt: crypto.getRandomValues(new Uint8Array(32)),
  });
  const r = await chain.invoke(op, payer);
  return { ...passkey(scValToNative(r.value), hex(new Uint8Array(made.rawId))), hash: r.hash };
}

/** A person from an address and a credential id. The id is public; the key stays in the device. */
export function passkey(address, credential) {
  return {
    address,
    credential,
    async sign(_preimage, payload) {
      const got = await navigator.credentials.get({
        publicKey: {
          challenge: payload,
          rpId: location.hostname,
          userVerification: "required",
          timeout: 120_000,
          allowCredentials: [{ type: "public-key", id: unhex(credential) }],
        },
      });
      return { signatureScVal: assertion(got.response) };
    },
  };
}

export function assertion({ authenticatorData, clientDataJSON, signature }) {
  const part = {
    authenticator_data: new Uint8Array(authenticatorData),
    client_data: new Uint8Array(clientDataJSON),
    signature: compact(new Uint8Array(signature)),
  };
  return SPEC.nativeToScVal(part, ASSERTION);
}
