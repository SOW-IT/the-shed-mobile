import { ROOM_CAP } from "../../shared/plainsRoom";

/** The longest message a phone sends is its hello, with a sign-in token of about 1 KB. */
export const MESSAGE_CHARS = 16_384;
/** A phone sends at most one message a frame, and all it kept at once when its connection comes back. */
export const MESSAGES_A_SECOND = 300;
export const MESSAGES_AT_ONCE = 1500;
/** How many phones on one network may be between connecting and saying who they are: a full room on one Wi-Fi, all back at once after a deploy. */
export const ARRIVING_CAP = ROOM_CAP;

/** Whether a socket's messages are the size and number a phone sends. Once it says no, the socket is to be closed. */
export const messageLimit = (now: () => number) => {
  let left = MESSAGES_AT_ONCE;
  let at = now();
  return (data: unknown) => {
    const time = now();
    left = Math.min(MESSAGES_AT_ONCE, left + (Math.max(0, time - at) / 1000) * MESSAGES_A_SECOND);
    at = time;
    if (typeof data !== "string" || data.length > MESSAGE_CHARS || left < 1) return false;
    left--;
    return true;
  };
};

/**
 * One home or venue: an IPv4 address, or the first 56 bits of an IPv6 one, about what one home is given. Cloudflare
 * gives the address of every phone; requests with none, as through another Worker, all count as one network.
 */
export const networkOf = (address: string | null) => {
  if (!address) return "unknown";
  if (!address.includes(":")) return address;
  const [head, tail = ""] = address.toLowerCase().split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = address.includes("::") ? Math.max(0, 8 - start.length - end.length) : 0;
  const groups = [...start, ...Array.from({ length: zeros }, () => "0"), ...end];
  return groups.slice(0, 4).map((group) => group.padStart(4, "0")).join("").slice(0, 14);
};

export const isHello = (data: string) => {
  try {
    return (JSON.parse(data) as { t?: unknown } | null)?.t === "hello";
  } catch {
    return false;
  }
};

/** Counts the sockets of each network that haven't said hello yet. `arrive` gives what to call once one has, or null when there are too many. */
export const arrivals = () => {
  const counts = new Map<string, number>();
  return {
    arrive: (network: string): (() => void) | null => {
      const here = counts.get(network) ?? 0;
      if (here >= ARRIVING_CAP) return null;
      counts.set(network, here + 1);
      let arriving = true;
      return () => {
        if (!arriving) return;
        arriving = false;
        const left = (counts.get(network) ?? 1) - 1;
        if (left > 0) counts.set(network, left);
        else counts.delete(network);
      };
    },
  };
};
