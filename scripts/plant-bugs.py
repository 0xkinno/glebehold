#!/usr/bin/env python3
"""Plant one bug at a time in the contract and check that a test fails.

Run from the repository root. Restores the file afterwards, even on Ctrl+C.
"""
import json, subprocess, sys
PATH = "contracts/glebehold/src/lib.rs"
BUGS = [
    ("a term never ends", "env.ledger().timestamp() < s.until", "true || env.ledger().timestamp() < s.until"),
    ("signatures are not checked", "env.custom_account().delegate_auth(&p);", "let _ = &p;"),
    ("officers may burn the money", 'c.fn_name != symbol_short!("transfer")', "false"),
    ("officers may sign an allowance", 'c.fn_name == symbol_short!("approve")', "false"),
    ("a stranger may sign", "return Err(Error::NotInOffice);", ""),
    ("the limit is off by one", "amount <= o.per_payment", "amount <= o.per_payment + 1"),
    ("a late joiner may vote", "since != 0 && since >= m.opened", "false"),
    ("the quorum is ignored", "turnout < m.roll as u64 * r.quorum_bps as u64 || ", ""),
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
    ("one vote alone carries", " || m.yes < 2", ""),
    ("one officer may do more for another body than at home", "!joint && !acting.iter()", "false && !acting.iter()"),
    ("using another contract starts a period", "if joint && total > 0", "if joint"),
    ("a period never resets", "now < s.start + period", "true"),
]
original = open(PATH).read()
missed = 0
try:
    for name, find, swap in BUGS:
        if find not in original:
            print(f"STALE   {name}: the line has changed, update this script"); missed += 1; continue
        open(PATH, "w").write(original.replace(find, swap, 1))
        out = subprocess.run(["cargo", "test", "-p", "glebehold"], capture_output=True, text=True)
        text = out.stdout + out.stderr
        if "test result: FAILED" in text: print(f"CAUGHT  {name}")
        elif "could not compile" in text: print(f"BROKEN  {name}: does not compile"); missed += 1
        else: print(f"MISSED  {name}"); missed += 1
finally:
    open(PATH, "w").write(original)
print(f"{len(BUGS) - missed} of {len(BUGS)} caught")
if not missed:
    with open("data/planted.json", "w") as f:
        json.dump({"caught": len(BUGS), "bugs": [b[0] for b in BUGS]}, f, indent=1); f.write("\n")
sys.exit(1 if missed else 0)
