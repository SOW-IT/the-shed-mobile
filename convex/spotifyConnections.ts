import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { spotifyTokenRequester } from "./spotify";
import { decryptSpotifyToken, encryptSpotifyToken } from "./spotifyCrypto";
import { env } from "./environment";

export const getClientId = query({
  args: {},
  handler: async () => {
    return env("SPOTIFY_CLIENT_ID") ?? "";
  },
});

/**
 * Check whether the currently signed-in SHED user
 * has connected their Spotify account.
 *
 * Never return access tokens or refresh tokens.
 */
export const getConnection = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      return { connected: false };
    }

    const connection = await ctx.db
      .query("spotifyConnections")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    return {
      connected: connection !== null,
    };
  },
});

/**
 * Disconnect Spotify for the currently signed-in user.
 */
export const disconnect = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Please sign in to do this.");
    }

    const connections = await ctx.db
      .query("spotifyConnections")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    for (const connection of connections) {
      await ctx.db.delete("spotifyConnections", connection._id);
    }

    return { success: true };
  },
});

/**
 * Internal lookup for a Spotify connection.
 * Only callable by other Convex backend functions.
 */
export const getStoredConnection = internalQuery({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, { userId }) => {
    return await ctx.db
      .query("spotifyConnections")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();
  },
});

/**
 * Save encrypted Spotify credentials.
 * Called only from trusted Convex backend functions.
 */
export const saveConnection = internalMutation({
  args: {
    userId: v.id("users"),
    encryptedAccessToken: v.string(),
    encryptedRefreshToken: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    // The account may have been deleted while Spotify was answering.
    if (!(await ctx.db.get("users", args.userId))) return null;

    const existing = await ctx.db
      .query("spotifyConnections")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    const now = Date.now();

    if (existing) {
      await ctx.db.patch("spotifyConnections", existing._id, {
        encryptedAccessToken: args.encryptedAccessToken,
        encryptedRefreshToken: args.encryptedRefreshToken,
        expiresAt: args.expiresAt,
        updatedAt: now,
      });

      return existing._id;
    }

    return await ctx.db.insert("spotifyConnections", {
      userId: args.userId,
      encryptedAccessToken: args.encryptedAccessToken,
      encryptedRefreshToken: args.encryptedRefreshToken,
      expiresAt: args.expiresAt,
      connectedAt: now,
      updatedAt: now,
    });
  },
});

export const updateRefreshedConnection = internalMutation({
  args: {
    connectionId: v.id("spotifyConnections"),
    expectedUpdatedAt: v.number(),
    encryptedAccessToken: v.string(),
    encryptedRefreshToken: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    const connection = await ctx.db.get("spotifyConnections", args.connectionId);

    if (!connection || connection.updatedAt !== args.expectedUpdatedAt) {
      return false;
    }

    await ctx.db.patch("spotifyConnections", connection._id, {
      encryptedAccessToken: args.encryptedAccessToken,
      encryptedRefreshToken: args.encryptedRefreshToken,
      expiresAt: args.expiresAt,
      updatedAt: Date.now(),
    });

    return true;
  },
});

export const forgetRejectedConnection = internalMutation({
  args: {
    connectionId: v.id("spotifyConnections"),
    encryptedAccessToken: v.string(),
  },
  handler: async (ctx, args) => {
    const connection = await ctx.db.get("spotifyConnections", args.connectionId);

    if (connection?.encryptedAccessToken === args.encryptedAccessToken) {
      await ctx.db.delete("spotifyConnections", connection._id);
    }

    return null;
  },
});

const SPOTIFY_RECONNECT =
  "Spotify access has ended. Connect Spotify again from your Profile page.";

// Spotify's 403 on a playlist. Released apps find "denied access to playlist songs" in
// the message to show their own wording, so keep that phrase.
const PLAYLIST_DENIED =
  "Spotify denied access to playlist songs. You can only import a playlist you own or collaborate on.";

const allowedRedirectUris = new Set([
  "https://theshed.sow.org.au/spotify-callback",
  "http://localhost:8081/spotify-callback",
  "http://127.0.0.1:8081/spotify-callback",
  "theshedmobile://spotify-callback",
]);

export const connect = action({
  args: {
    code: v.string(),
    codeVerifier: v.string(),
    redirectUri: v.string(),
  },

  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Please sign in to do this.");
    }

    if (!allowedRedirectUris.has(args.redirectUri)) {
      throw new ConvexError("Spotify isn't set up right for The SHED. Let an admin know.");
    }

    const requestToken = spotifyTokenRequester();

    const response = await requestToken(
      new URLSearchParams({
        grant_type: "authorization_code",
        code: args.code,
        redirect_uri: args.redirectUri,
        code_verifier: args.codeVerifier,
      }),
    );

    if (!response.ok) {
      throw new ConvexError(
        "Couldn't connect to Spotify. Try again in a moment.",
      );
    }

    const tokens = (await response.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
    };

    if (!tokens.refresh_token) {
      throw new ConvexError("Spotify didn't finish connecting. Try connecting again.");
    }

    const encryptedAccessToken = await encryptSpotifyToken(tokens.access_token);

    const encryptedRefreshToken = await encryptSpotifyToken(
      tokens.refresh_token,
    );

    const saved = await ctx.runMutation(
      internal.spotifyConnections.saveConnection,
      {
        userId,
        encryptedAccessToken,
        encryptedRefreshToken,
        expiresAt: Date.now() + tokens.expires_in * 1000,
      },
    );
    if (!saved) {
      throw new ConvexError(
        "Your account was deleted, so Spotify wasn't connected.",
      );
    }

    return { success: true };
  },
});
type SpotifyTrack = {
  id?: string;
  name?: string;
  type?: string;
  is_local?: boolean;
  artists?: { name: string }[];
  album?: { images?: { url: string }[] };
  external_ids?: { isrc?: string };
};

type PlaylistPage = {
  total?: number;
  items?: {
    item?: SpotifyTrack | null;
    track?: SpotifyTrack | null;
  }[];
};

function playlistId(link: string): string | null {
  try {
    const url = new URL(link.trim());
    if (!["open.spotify.com", "www.open.spotify.com"].includes(url.hostname)) {
      return null;
    }

    return (
      url.pathname.match(
        /^\/(?:intl-[a-zA-Z-]+\/)?playlist\/([a-zA-Z0-9]+)\/?$/,
      )?.[1] ?? null
    );
  } catch {
    return null;
  }
}

export const importPlaylist = action({
  args: { link: v.string() },

  handler: async (ctx, { link }) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Please sign in to do this.");
    }

    const id = playlistId(link);
    if (!id) {
      throw new ConvexError("That doesn't look like a Spotify playlist link.");
    }

    const connection = await ctx.runQuery(
      internal.spotifyConnections.getStoredConnection,
      { userId },
    );

    if (!connection) {
      throw new ConvexError("Connect your Spotify account first.");
    }

    let encryptedAccessToken = connection.encryptedAccessToken;
    let accessToken = await decryptSpotifyToken(encryptedAccessToken);

    const forgetConnection = async () => {
      await ctx.runMutation(
        internal.spotifyConnections.forgetRejectedConnection,
        { connectionId: connection._id, encryptedAccessToken },
      );
      return new ConvexError(SPOTIFY_RECONNECT);
    };

    if (connection.expiresAt <= Date.now() + 60_000) {
      const requestToken = spotifyTokenRequester();

      const refreshToken = await decryptSpotifyToken(
        connection.encryptedRefreshToken,
      );

      const refreshResponse = await requestToken(
        new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refreshToken,
        }),
      );

      if (!refreshResponse.ok) {
        const failure = await refreshResponse
          .json()
          .then((body: unknown) => body as { error?: string } | null)
          .catch(() => null);
        if (failure?.error === "invalid_grant") throw await forgetConnection();
        throw new ConvexError(
          `Couldn't refresh your Spotify connection. Try again in a moment. If it keeps happening, disconnect Spotify in Profile and connect it again.`,
        );
      }

      const refreshed = (await refreshResponse.json()) as {
        access_token: string;
        refresh_token?: string;
        expires_in: number;
      };

      accessToken = refreshed.access_token;
      const refreshedCiphertext = await encryptSpotifyToken(
        refreshed.access_token,
      );

      const updated = await ctx.runMutation(
        internal.spotifyConnections.updateRefreshedConnection,
        {
          connectionId: connection._id,
          expectedUpdatedAt: connection.updatedAt,
          encryptedAccessToken: refreshedCiphertext,
          encryptedRefreshToken: await encryptSpotifyToken(
            refreshed.refresh_token ?? refreshToken,
          ),
          expiresAt: Date.now() + refreshed.expires_in * 1000,
        },
      );

      if (!updated) {
        throw new ConvexError(
          "Your Spotify connection changed just now. Please try again.",
        );
      }
      encryptedAccessToken = refreshedCiphertext;
    }

    const headers = {
      Authorization: `Bearer ${accessToken}`,
    };

    const metadataResponse = await fetch(
      `https://api.spotify.com/v1/playlists/${id}?fields=name`,
      { headers },
    );

    if (metadataResponse.status === 401) throw await forgetConnection();
    if (!metadataResponse.ok) {
      throw new ConvexError(
        metadataResponse.status === 403
          ? PLAYLIST_DENIED
          : "Couldn't open that Spotify playlist. Check the link and try again.",
      );
    }

    const metadata = (await metadataResponse.json()) as { name?: string };

    const response = await fetch(
      `https://api.spotify.com/v1/playlists/${id}/items?limit=50&offset=0`,
      { headers },
    );

    if (response.status === 401) throw await forgetConnection();
    if (!response.ok) {
      throw new ConvexError(
        response.status === 403
          ? PLAYLIST_DENIED
          : "Spotify wouldn't share that playlist's songs. Check you can open it in Spotify.",
      );
    }

    const page = (await response.json()) as PlaylistPage;
    const seen = new Set<string>();

    const songs = (page.items ?? []).flatMap((entry) => {
      const track = entry.item ?? entry.track;

      if (
        !track?.id ||
        !track.name ||
        track.is_local ||
        (track.type && track.type !== "track") ||
        seen.has(track.id)
      ) {
        return [];
      }

      seen.add(track.id);

      return [
        {
          title: track.name,
          artist: (track.artists ?? []).map((artist) => artist.name).join(", "),
          link: `https://open.spotify.com/track/${track.id}`,
          albumArtUrl: track.album?.images?.[0]?.url,
          // Lets duplicate detection match the same recording on YouTube.
          isrc: track.external_ids?.isrc,
        },
      ];
    });

    return {
      name: metadata.name ?? "Spotify playlist",
      songs,
      total: page.total ?? songs.length,
      limited: (page.total ?? 0) > 50,
    };
  },
});
