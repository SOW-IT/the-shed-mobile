### Fixed

- **Sign-in gets Convex Auth's security fixes** (`@convex-dev/auth` 0.0.96 to 0.0.100, the version 1 line). They close account-takeover and rate-limit holes in Convex Auth's code, password and phone sign-in, which this app doesn't use, so nobody is signed out and Google and Apple sign-in work as before. One change you could notice: when you sign in with Apple and Google on the same email, the second one no longer replaces the name and photo the first one set.
