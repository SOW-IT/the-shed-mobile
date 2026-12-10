// A simulator that has never opened one of the app's links asks first.
//
// `simctl openurl` sends a link from CoreSimulatorBridge, and the first time
// it sends one of a scheme, iOS shows "Open in “The SHED”?" and nothing opens
// until someone taps Open. The default simulator was answered long ago, so
// this only bites a new one: #884's runs on throwaway iPhone SE and Pro Max
// simulators stopped at "iOS bundle not ready after 300s" on the dev client's
// alert, and on 11 Dec 2026 a Pro Max's whole route pass sat behind the app's
// own (the flow's checks look for error text, so it still passed).
//
// iOS keeps each answer in the simulator's
// com.apple.launchservices.schemeapproval preferences, keyed by the sender and
// the scheme. verify writes both answers after boot, so no alert shows. A tap
// on Open from Maestro didn't work: the alert stayed (11 Dec 2026).

const SENDER = "com.apple.CoreSimulator.CoreSimulatorBridge";

/**
 * The `xcrun` arguments that approve each scheme for the app, one command a
 * scheme. Written with `simctl spawn defaults`, so the running simulator reads
 * them at once.
 * @param {{ udid: string, bundleId: string, schemes: string[] }} options
 */
export const schemeApprovals = ({ udid, bundleId, schemes }) =>
  schemes.map((scheme) => ["simctl", "spawn", udid, "defaults", "write", "com.apple.launchservices.schemeapproval", `${SENDER}-->${scheme}`, "-string", bundleId]);
