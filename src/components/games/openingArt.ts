// The pieces already in play the moment a game opens. The Games list loads
// them, so a game's first frame has them. They are here, and not in their
// games, to keep the games themselves out of the list.

export const HOP_MOSS = require("../../../assets/images/arcade/hop-moss.png") as number;
export const HOP_GUIDE = require("../../../assets/images/arcade/hop-guide.png") as number;
export const SHOOTER_PLANE = require("../../../assets/images/arcade/shooter-plane.png") as number;
export const RUNNER_MAN = require("../../../assets/images/arcade/runner-man.png") as number;

export const OPENING_PIECES = [HOP_MOSS, HOP_GUIDE, SHOOTER_PLANE, RUNNER_MAN];
