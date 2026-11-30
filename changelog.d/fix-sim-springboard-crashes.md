### Fixed

- Verify's iOS steps crash the simulator's SpringBoard far less often (the "SpringBoard quit unexpectedly" dialogs on the Mac, 10 to 20 a day). Each `maestro test` used to stop Maestro's driver when it finished, and about one stop in 40 crashes SpringBoard inside Apple's XCTest automation code. A phase's flow, checks and repeats now share one driver (`--no-reinstall-driver` on a fixed `--driver-host-port`), stopped once when the phase ends.
