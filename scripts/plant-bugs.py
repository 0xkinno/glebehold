#!/usr/bin/env python3
"""Plant one bug at a time in the club, the wallet seat and the office address, and check that a test fails.

Run from the repository root. Restores the files afterwards, even on Ctrl+C.
"""
import json, subprocess, sys
PATH = "contracts/glebehold/src/lib.rs"
BUGS = [
    ("a term never ends", "env.ledger().timestamp() < s.until", "true || env.ledger().timestamp() < s.until"),
    ("signatures are not checked", "env.custom_account().delegate_auth(&p);", "let _ = &p;"),
    ("officers may burn the money", 'c.fn_name != symbol_short!("transfer")', "false"),
    ("officers may sign an allowance", 'c.fn_name == symbol_short!("approve")', "false"),
    ("a stranger may sign", "return Err(if stopped { Error::SeatHeld } else { Error::NotInOffice });", ""),
    ("the limit is off by one", "amount <= o.per_payment", "amount <= o.per_payment + 1"),
    ("a late joiner may vote", "since != 0 && since >= m.opened", "false"),
    ("the quorum is ignored", "=> quorate(&r, &m) && ", "=> "),
    ("a quorum can move the money", "_ => m.yes * 2 > m.roll,", "_ => m.yes > m.no,"),
    ("a losing treasurer keeps signing", "        hold_if_decided(&env, id, &m);\n", ""),
    ("a vote short of its quorum stops the officer", "m.roll && turnout", "m.roll"),
    ("only a yes can stop the officer", "        hold_if_decided(&env, id, &m);\n", "        if aye {\n            hold_if_decided(&env, id, &m);\n        }\n"),
    ("an expulsion that can never take effect is accepted", "unwrap_or(0) <= MIN_MEMBERS", "unwrap_or(0) < 1"),
    ("a void election still holds the seat", "h.next == mark && h.motion < id", "false"),
    ("an expulsion throws away a newer election", "h.next == mark && h.motion < id", "h.next == mark"),
    ("an expulsion throws away every election", "h.next == mark && h.motion < id", "h.motion < id"),
    ("an impossible expulsion holds the seat", "roll > MIN_MEMBERS && holds(", "true && holds("),
    ("expelling a non-member holds the seat", "member_of(env, who).is_some()),", "true),"),
    ("a used expulsion still holds the person", "                pers.remove(&Key::Leaving(who.clone()));\n", ""),
    ("a hold never lapses", "env.ledger().timestamp() < h.until", "true"),
    ("other contracts are not told of a hold", ".filter(|who| !held(&env, &office, who))", ""),
    ("a hold survives the handover", "h.motion > settled && ", ""),
    ("re-election holds the seat", " && h.next != fingerprint(env, who)", ""),
    ("one person is a meeting", "ElectAdjourned(..) => m.yes >= 2 && m.yes > m.no", "ElectAdjourned(..) => m.yes > m.no"),
    ("an adjourned vote unseats a sitting officer", "if sitting(&env, o).is_some() {", "if false {"),
    ("an adjourned winner pushes out someone seated meanwhile", "if sitting(&env, &name).is_some() {", "if false {"),
    ("an adjourned vote needs no longer notice", "=> r.adjourned_notice,", "=> r.notice,"),
    ("an older vote replaces a newer hold", "live && old.motion <= id", "live"),
    ("an officer being expelled keeps signing", " || (roll > MIN_MEMBERS && holds(Key::Leaving(who.clone())))", ""),
    ("two of five decide", "let wins = m.yes * 2 > m.roll", "let wins = m.yes * 2 + 1 >= m.roll"),
    ("nobody has to accept", "who.require_auth();\n        settle", "settle"),
    ("an older vote undoes a newer one", "if id <= last_settled(env, key)", "if false"),
    ("an expelled treasurer keeps the seat", "s.holder == who);", "false);"),
    ("someone expelled takes a seat they won earlier", "if last_settled(&env, &Key::Expelled(who.clone())) > id", "if false"),
    ("a vote can pass with no time to use it", "MIN_WINDOW..=MAX_SPAN", "1..=MAX_SPAN"),
    ("another body's money counts as ours", "if from == me {", "if true {"),
    ("the joint limit is ignored", "if joint && total > 0", "if false"),
    ("no signer is needed", "if people.is_empty()", "if false"),
    ("officers may act on the body itself", "if c.contract == me {", "if false {"),
    ("anyone may empty a seat", "s.holder.require_auth();", ""),
    ("a member number is used twice", "let number = last_number(env) + 1;", "let number = roll as u64 + 1;"),
    ("a vote can be sprung", "rules.notice < MIN_NOTICE", "false"),
    ("a club counts as a second person", "p.executable() != same", "true || p.executable() != same"),
    ("one vote alone carries", "quorate(&r, &m) && m.yes >= 2 && ", "quorate(&r, &m) && "),
    ("one officer may do more for another body than at home", "!joint && !acting.iter()", "false && !acting.iter()"),
    ("using another contract starts a period", "if joint && total > 0", "if joint"),
    ("a period never resets", "now < s.start + period", "true"),
]
SEAT = "contracts/wallet-seat/src/lib.rs"
SEAT_BUGS = [
    ("a wallet's signature is not checked", "env.crypto().ed25519_verify(&Self::key(env.clone()), &digest, &signature);", "let _ = (&digest, &signature);"),
    ("the wallet is not shown the amount", "            money(out, amount);\n", "            let _ = amount;\n"),
    ("the wallet is not shown the receiver", "            address(out, &to);\n", "            let _ = &to;\n"),
    ("the wallet is not shown whose money it is", "            address(out, &from);\n", "            let _ = &from;\n"),
    ("a signed message can be used again", "    hex(&mut out, &payload.to_array());\n", "    let _ = payload;\n"),
    ("one signature counts for two seats", "    address(&mut out, &env.current_contract_address());\n", ""),
    ("any token is called USDC", "c.contract == WalletSeat::coin(env.clone()) && ", ""),
    ("the wallet sees only the first call", "        out.extend_from_slice(b\"\\n\\n\");\n    }", "        out.extend_from_slice(b\"\\n\\n\");\n        break;\n    }"),
    ("a club's name can fake a payment line", "if (b' '..=b'~').contains(&b) && b != b'\"' { b } else { b'?' }", "b"),
    ("something without words is signed anyway", "        return Err(Error::NoWords);\n    }\n    Ok(())", "    }\n    Ok(())"),
]
OFFICE = "contracts/office-address/src/lib.rs"
OFFICE_BUGS = [
    ("anyone may use the office's power", "if body.acting(&office) != Some(who.clone())", "if body.acting(&office).is_none()"),
    ("several people may sign for one office", "people.len() != 1", "people.is_empty()"),
    ("the holder's signature is not checked", "env.custom_account().delegate_auth(&who);", ""),
    ("a listed call works on any contract", "l.contract == c.contract && l.call == c.fn_name", "l.call == c.fn_name"),
    ("a listed contract allows any call", "l.contract == c.contract && l.call == c.fn_name", "l.contract == c.contract"),
    ("the power can be given away without a vote", "if !body.is_permitted(&ballot(env, &print, used)) {", "if false {"),
    ("one vote works for ever", "store.set(&print, &(used + 1));", "store.set(&print, &used);"),
    ("a vote allows other values", "b.append(&args.to_xdr(env));", "let _ = args;"),
    ("a vote allows another function", "b.append(&call.to_xdr(env));", "let _ = call;"),
    ("a vote allows another contract", "let mut b: Bytes = contract.to_xdr(env);", "let _ = contract; let mut b = Bytes::new(env);"),
    ("a list can be too long to check", "locks.len() > MAX_LOCKS", "false"),
]
ALL = [(PATH, *b) for b in BUGS] + [(SEAT, *b) for b in SEAT_BUGS] + [(OFFICE, *b) for b in OFFICE_BUGS]
source = {p: open(p).read() for p in (PATH, SEAT, OFFICE)}
missed = 0
# A broken baseline would make every bug look caught.
if subprocess.run(["cargo", "test", "--workspace"], capture_output=True).returncode:
    sys.exit("the tests fail before any bug is planted: fix them first")
try:
    for path, name, find, swap in ALL:
        if find not in source[path]:
            print(f"STALE   {name}: the line has changed, update this script"); missed += 1; continue
        open(path, "w").write(source[path].replace(find, swap, 1))
        out = subprocess.run(["cargo", "test", "--workspace"], capture_output=True, text=True)
        open(path, "w").write(source[path])
        text = out.stdout + out.stderr
        if "test result: FAILED" in text: print(f"CAUGHT  {name}")
        elif "could not compile" in text: print(f"BROKEN  {name}: does not compile"); missed += 1
        else: print(f"MISSED  {name}"); missed += 1
finally:
    for path, text in source.items():
        open(path, "w").write(text)
print(f"{len(ALL) - missed} of {len(ALL)} caught")
if not missed:
    with open("data/planted.json", "w") as f:
        json.dump({"caught": len(ALL), "bugs": [b[1] for b in ALL]}, f, indent=1); f.write("\n")
sys.exit(1 if missed else 0)
