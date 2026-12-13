### Changed

- Verify web splits a PR's checks with the times they take on CI now (the
  Plains checks had none), into up to eight jobs instead of six: a full plan's
  slowest check job drops from about 19 minutes to about 15, level with the
  sweep.
