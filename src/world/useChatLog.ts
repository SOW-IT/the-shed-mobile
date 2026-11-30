import { useHeldValue } from "@/hooks/useHeldValue";
import { useConvex, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useCallback, useMemo, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { addPage, freshPages, joinPages, liveLimit, olderFrom, roll, type ChatPages } from "./chatPages";
import { useDormant } from "./dormant";
import { PENDING } from "./useWorld";

type Lines = NonNullable<FunctionReturnType<typeof api.world.chatLog>>;
type Line = Lines[number];

/** Empty pages (every line in them hidden from you) fetched in a row before waiting for the next scroll. */
const EMPTY_PAGES_IN_A_ROW = 4;

const pending = (line: Line) => line.id.startsWith(PENDING);

type ChatLogPages = {
  /** Newest first; undefined until the live page has loaded. */
  lines: Lines | undefined;
  /** Fetches the next older page, unless one is on its way or the week has no more. */
  loadOlder: () => void;
  loading: boolean;
  /** Every line of the week has been fetched: the log shows its start. */
  ended: boolean;
};

/**
 * The World's log for a room: a live page of the newest lines and older
 * pages fetched once each as the log is scrolled up (chatPages.ts). Starts
 * over in a new room, and when `fresh` changes (after blocking someone, so
 * older pages already fetched lose their lines).
 */
export const useChatLog = (roomId: Id<"worldRooms"> | null, fresh = 0): ChatLogPages => {
  const convex = useConvex();
  const dormant = useDormant();
  const key = `${roomId ?? ""}:${fresh}`;
  const [state, setState] = useState<{ key: string; pages: ChatPages<Line> }>(() => ({ key, pages: freshPages() }));
  const [loading, setLoading] = useState<string | null>(null);
  // The same, at once: scroll events come faster than renders.
  const busy = useRef<string | null>(null);
  const pages = state.key === key ? state.pages : freshPages<Line>();
  if (state.key !== key) setState({ key, pages });
  const live = roomId && !dormant ? roomId : null;
  const tail = useQuery(api.world.chatLog, live ? { roomId: live, limit: liveLimit(pages), after: pages.split } : "skip");
  const rolled = tail ? roll(pages, tail, pending) : null;
  if (rolled) setState({ key, pages: rolled });
  const lines = useMemo(() => (tail === undefined ? undefined : joinPages(tail ?? [], pages)), [tail, pages]);
  const held = useHeldValue(lines, key).value;

  // What loadOlder needs, read when it's called, not when it was made.
  const now = useRef({ key, roomId, tail, pages });
  // eslint-disable-next-line react-hooks/refs -- the latest render's values for the callback below, which runs later
  now.current = { key, roomId, tail, pages };
  const loadOlder = useCallback(() => {
    const at = now.current;
    if (!at.roomId || at.tail === undefined || busy.current === at.key) return;
    const first = olderFrom(at.tail ?? [], at.pages, pending);
    if (!first) return;
    const room = at.roomId;
    const asked = at.key;
    busy.current = asked;
    setLoading(asked);
    void (async () => {
      let before = first;
      try {
        for (let round = 0; round < EMPTY_PAGES_IN_A_ROW; round++) {
          const page = await convex.query(api.world.chatPage, { roomId: room, before });
          if (!page || now.current.key !== asked) return;
          // The older pages started over while it was on its way (chatPages.ts, `roll`): it would leave a gap.
          const from = olderFrom(now.current.tail ?? [], now.current.pages, pending);
          if (from?.at !== before.at || from.id !== before.id) return;
          const pagesNow = addPage(now.current.pages, page);
          setState({ key: asked, pages: pagesNow });
          now.current = { ...now.current, pages: pagesNow };
          if (page.lines.length > 0 || page.next === null) return;
          before = page.next;
        }
      } catch {
        // Offline or refused: the next scroll to the top tries again.
      } finally {
        if (busy.current === asked) busy.current = null;
        setLoading((was) => (was === asked ? null : was));
      }
    })();
  }, [convex]);

  return { lines: held, loadOlder, loading: loading === key, ended: pages.cursor === null };
};
