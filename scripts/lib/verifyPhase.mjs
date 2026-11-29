// One phase (before or after) of a verify run's screen steps. Web needs no
// simulator, so it runs alongside other worktrees' runs. The simulator lock
// is held for the iOS steps only (reset and Maestro), and given back as soon
// as they end, whether they pass, fail or throw. A web run never waits behind
// another worktree's iOS run, and an iOS run waits only for the simulator.
// A web failure doesn't stop iOS: the iOS steps still run, and the web
// failure is thrown after them (an iOS failure, if there is one, wins; both
// are already in the run's steps).
export const runScreens = async ({ web, ios, lockSimulator, unlockSimulator }) => {
  let webFailure = null;
  if (web) {
    try {
      await web();
    } catch (error) {
      webFailure = error;
    }
  }
  if (ios) {
    await lockSimulator();
    try {
      await ios();
    } finally {
      unlockSimulator();
    }
  }
  if (webFailure) throw webFailure;
};
