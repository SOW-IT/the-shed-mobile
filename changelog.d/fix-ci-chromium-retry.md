### Fixed
- **CI: Chromium installs on runners with no Ubuntu archive.** Some GitHub runners come with only Microsoft's package source, so every Verify shard on them failed before any check ran ("Unable to locate package fonts-…"). The install now adds the Ubuntu archive back when it's missing, or after a failed attempt.
