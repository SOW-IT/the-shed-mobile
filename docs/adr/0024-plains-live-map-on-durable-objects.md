# The Plains: the live map on Cloudflare Durable Objects, milestones in Convex

The Plains is a MapleStory-style map where people walk with a joystick and fight
monsters together. Daniel asked that it not overload Convex (3 Dec 2026, 4:25pm)
and then chose Cloudflare Durable Objects for the live map (4:34pm: "use
cloudflare durable objects"). Each map room is one Durable Object, which the app
reaches over a plain WebSocket. The room runs the monsters, the hits and
everyone's positions. Convex keeps only the milestones: EXP, level, items,
spoils and deaths. Spoils are sold for SOW coins in the Garden, through
Convex as today's shops are. The room writes them, never the phone, in batches.

## Considered Options

- **Everything in Convex**, like the Garden. Joystick walking needs about two
  writes a second per player, and Convex re-sends each one to everyone in the
  room. Server-run monsters add several writes a second per room. That is 40 to
  50 times the Garden's per-player writes, and database bandwidth is already the
  Convex limit this app reaches first.
- **Fights only on the phone, no game server.** This is cheap, but nobody else is
  in your map, and a phone could claim any EXP.
- **Colyseus** (an always-on server to run, or $15/month per location on
  Colyseus Cloud). **Nakama** (needs its own database, and Heroic Cloud costs
  hundreds a month). **Photon Realtime** (it only relays between phones, so the
  server can't check fights, and its free tier is for development only). Durable
  Objects cost about $5/month at our size, a room sleeps when empty, there is no
  server to run, and the room is TypeScript that can share `shared/` code with
  the app.

## Consequences

- There is a second backend. The worker is deployed by a CI workflow next to
  Convex's (dev, then prod), never by hand. Its Cloudflare credentials are
  GitHub secrets that Daniel owns.
- The room trusts a player through their Convex Auth token, checked against the
  deployment's JWKS. Convex trusts the room through a shared secret: the room
  signs each join and milestone request, and Convex verifies the signature.
  Convex still caps what a milestone can claim.
