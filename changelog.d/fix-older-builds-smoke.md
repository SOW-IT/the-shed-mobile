### Fixed

- Releases reach phones on the older build again: the older-build smoke run waits up to 6 minutes for Maestro's iOS driver to start (it took over 3 on GitHub's Mac and was given 2), stops a driver an earlier attempt left on the simulator, gives each attempt its own 25-minute limit, and says why an attempt failed even when Maestro died before writing a report.
