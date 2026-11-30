// Why verify keeps one Maestro driver per iOS phase.
//
// Each `maestro test` starts Maestro's XCTest driver on the simulator and, by
// default, kills it when it exits. Killing it turns the simulator's
// Automation Mode off, and about one time in 40 SpringBoard then crashes
// inside Apple's XCTAutomationSupport
// (`-[XCTAutomationSession initWithAccessibilityFramework:dataSource:]`,
// KERN_INVALID_ADDRESS at 0x20, iOS 26.5 runtime, Xcode 26.6). macOS shows
// each one as "SpringBoard quit unexpectedly". All 19 SpringBoard crash
// reports from 27 to 30 Nov 2026 came within a second of a driver exit; the
// simulator logged 832 driver exits in those four days.
//
// verify can't fix Apple's race, but it can stop the driver less often: with
// --no-reinstall-driver Maestro reuses a driver that is already running and
// leaves it running when it exits, so a phase's flow, its checks and their
// repeats share one driver, stopped once at the end of the phase. Maestro
// looks for a running driver only on the port it was given, and picks a
// random one each run unless told, so every call in a run gets the same
// --driver-host-port (hidden in `maestro test --help`, but in 2.6.1).
//
// Not longer than a phase: Xcode screen-records the whole driver session
// (Maestro's xctestrun sets PreferredScreenCaptureFormat = screenRecording),
// about 6 MB a minute, into testmanagerd's tmp/Attachments. A driver left
// running between runs would grow that file without bound.

/** Flags for every `maestro test` verify runs, after the `test` subcommand. */
export const maestroTestFlags = (port) => ["--no-reinstall-driver", "--driver-host-port", String(port)];

/** The XCTest runner app Maestro installs on the simulator. */
export const DRIVER_BUNDLE_ID = "dev.mobile.maestro-driver-iosUITests.xctrunner";

/**
 * MAESTRO_OPTS (JVM options the maestro launcher passes on) with Java's temp
 * folder moved to `dir`, so every temp folder Maestro makes, including each
 * driver's `maestro_xctestrunner_xcodebuild_output*` (up to 2.8 GB), lands
 * where the run can remove it. The launcher splits MAESTRO_OPTS on spaces.
 */
export const maestroOpts = (existing, dir) => {
  if (/\s/.test(dir)) throw new Error(`Maestro's temp folder can't have spaces in its path: ${dir}`);
  return [existing?.trim(), `-Djava.io.tmpdir=${dir}`].filter(Boolean).join(" ");
};

/** 1536 → "1.5 KB", 2.8e9 → "2.6 GB" (binary units, one decimal). */
export const formatBytes = (bytes) => {
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return unit === 0 ? `${value} bytes` : `${value.toFixed(1)} ${units[unit]}`;
};
