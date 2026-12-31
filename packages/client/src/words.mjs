// What each refusal means, in words a club secretary would use. Codes are the contract's own.
export const REASONS = {
  1: ["NobodySigned", "Nobody signed for the club."],
  2: ["NotInOffice", "This person does not hold an office now."],
  3: ["NotForOfficers", "Officers cannot change the club's own rules. Only members can, by vote."],
  4: ["NotPermitted", "The members have not allowed the club to use this contract."],
  5: ["OverMandate", "This is more than one officer may send alone."],
  6: ["OverJointLimit", "This is more than two officers may send together in this period."],
  7: ["StandingPower", "Nobody can sign away power that would last longer than their office."],
  8: ["BadAmount", "The amount must be more than zero."],
  10: ["NotAMember", "This person is not a member of the club."],
  11: ["AlreadyMember", "This person is already a member."],
  12: ["NoSuchOffice", "The club has no office with that name."],
  13: ["NoSuchMotion", "There is no motion with that number."],
  14: ["AlreadyVoted", "This member has already voted on this motion."],
  15: ["JoinedTooLate", "This member joined after the motion was opened, so they cannot vote on it."],
  16: ["NoticeRunning", "The notice is still running."],
  17: ["NotCarried", "The motion did not get enough votes."],
  18: ["Closed", "This motion is closed."],
  19: ["WrongMotion", "This motion is not an election."],
  20: ["NeedsAcceptance", "The person elected has to accept the office themselves."],
  21: ["BadRules", "These rules are outside what a club may choose."],
  22: ["LastMembers", "A club must keep at least three members."],
  23: ["Superseded", "A newer vote has already decided this."],
  24: ["NeedsTwo", "Using another contract takes two officers."],
  25: ["EmptySeat", "Nobody holds this office now."],
  26: ["SeatHeld", "The members have voted. This officer can no longer sign."],
  27: ["NotVacant", "Someone holds this office, so it takes a normal vote."],
  // The gate that other contracts use to ask for an office.
  7100: ["NobodyActing", "Nobody can act for this office at the moment."],
  // The office address.
  7201: ["BadLocks", "The list of calls is too long."],
  7202: ["OneSigner", "Exactly one person signs for an office."],
  7203: ["NotInOffice", "This person does not hold the office now."],
  7204: ["NeedsAVote", "The holder may not do this alone. The members have to vote for this exact call."],
};
// The coin has codes of its own. These are Stellar's standard ones for an asset.
export const COIN_REASONS = {
  6: "One of the two accounts does not exist on the network yet.",
  8: "The amount must be more than zero.",
  10: "There is not enough USDC in the account to pay this. Add some first.",
  11: "This account is not allowed to hold USDC.",
  13: "The receiver's account is not set up to hold USDC.",
};
export const reason = (code) =>
  REASONS[code]
    ? { code, name: REASONS[code][0], text: REASONS[code][1] }
    : { code, name: `Error ${code}`, text: "The network refused this." };
