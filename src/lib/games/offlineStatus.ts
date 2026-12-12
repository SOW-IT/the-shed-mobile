/**
 * What the offline games say about the connection at the top of their menu:
 * that you're offline, that you're back online (once you have been offline
 * while they were open), or nothing.
 */
type OfflineStatus = "offline" | "back-online" | null;

export const offlineStatus = ({ online, seenOffline }: { online: boolean; seenOffline: boolean }): OfflineStatus => {
  if (!online) return "offline";
  return seenOffline ? "back-online" : null;
};
