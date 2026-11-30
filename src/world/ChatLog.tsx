import { CHAT_KEEP_MS, CHAT_PAGE } from "@shared/world";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from "react-native";
import { gradientStyle } from "@/components/ui/Grid";
import type { Id } from "../../convex/_generated/dataModel";
import { chatLineParts } from "./chatFormat";
import { chatLog } from "./palette";
import { useWorldSetting } from "./settings";
import { useChatLog } from "./useChatLog";
import { PENDING } from "./useWorld";
import { saidLabel } from "./view";
import { scrollEdges, type ScrollEdges } from "./scrollEdges";
import { styledName } from "@shared/names";

const LINE_HEIGHT = 19;
const SHOWN_LINES = 7;
const END_SLACK = 6;
const PAD = 2;
const MOST = LINE_HEIGHT * SHOWN_LINES;
const FADE_HEIGHT = 18;
/** How near the top of the log (px) counts as reaching it, to fetch the next older page. */
const TOP_SLACK = 24;
/**
 * The log keeps a week, but shut it shows only the last hour, as it did when
 * that was all it kept: a quiet World's log empties and stops covering the
 * World. Tapping "earlier chat" opens the whole week. Scrolling to the top
 * doesn't: a window resizing scrolls the log by itself, and opened a week of
 * chat over the backyard.
 */
const SHUT_SHOWS_MS = 60 * 60_000;

const fitWhole = (heights: readonly number[], most = MOST) => {
  let total = 0;
  for (let i = heights.length - 1; i >= 0; i--) {
    if (total > 0 && total + heights[i] > most) break;
    total += heights[i];
  }
  return Math.min(most, total);
};

const blocky = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "ui-monospace, Menlo, Consolas, monospace",
});

/** Screenshot states: scrolled back three older pages, or to the start of the week. */
export type ChatPreview = "chat-older" | "chat-start";
const PREVIEW_PAGES = 3;

export const ChatLog = ({
  roomId,
  muted,
  serverNow,
  status,
  onLine,
  lines: shownLines = SHOWN_LINES,
  text = 1,
  fresh = 0,
  preview,
}: {
  preview?: ChatPreview;
  lines?: number;
  /** Changes when older pages already fetched should be fetched again (after blocking someone). */
  fresh?: number;
  /** How much bigger than a phone's the type is (worldChatLog / tableChatLog). */
  text?: number;
  roomId: Id<"worldRooms"> | null;
  onLine: (memberId: Id<"worldMembers">, name: string) => void;
  muted: ReadonlySet<string>;
  serverNow: () => number;
  status: string | null;
}) => {
  const { lines: log, loadOlder, loading, ended } = useChatLog(roomId, fresh);
  const [times] = useWorldSetting("chatTimes");
  const [names] = useWorldSetting("names");
  const format = { times: times === "on", names };
  const [now, setNow] = useState(serverNow);
  const [openIn, setOpenIn] = useState<Id<"worldRooms"> | null>(null);
  const open = preview !== undefined || (roomId !== null && openIn === roomId);
  const nextExpiry = (log ?? []).reduce<number | null>((soonest, line) => {
    const gone = line.at + (open ? CHAT_KEEP_MS : SHUT_SHOWS_MS);
    return gone > now && (soonest === null || gone < soonest) ? gone : soonest;
  }, null);
  useEffect(() => {
    if (nextExpiry === null) return;
    const id = setTimeout(() => setNow(Math.max(nextExpiry, serverNow())), Math.max(0, nextExpiry - serverNow()) + 1);
    return () => clearTimeout(id);
  }, [nextExpiry, serverNow]);
  const scroller = useRef<ScrollViewInstance>(null);
  const atEnd = useRef(true);
  const frame = useRef({ offset: 0, content: 0, viewport: 0 });
  const [edges, setEdges] = useState<ScrollEdges>({ above: false, below: false });
  const showEdges = (next: Partial<typeof frame.current>) => {
    frame.current = { ...frame.current, ...next };
    const found = scrollEdges(frame.current, END_SLACK);
    setEdges((was) => (was.above === found.above && was.below === found.below ? was : found));
  };
  const [heights, setHeights] = useState<Record<string, number>>({});
  const week = (log ?? []).filter((line) => !muted.has(line.memberId) && now - line.at < CHAT_KEEP_MS).reverse();
  const recent = week.filter((line) => now - line.at < SHUT_SHOWS_MS);
  // Lines older than the hour are loaded, or may be still to fetch.
  const hasEarlier = week.length > recent.length || (!ended && (log?.length ?? 0) >= CHAT_PAGE);
  const lines = open ? week : recent;
  const earlier = !open && hasEarlier;
  const openUp = () => {
    if (roomId) setOpenIn(roomId);
  };
  // Older lines arriving at the top push everything down, and so does the
  // "older lines…" row coming and going: the content's height before, to
  // scroll down by what they added.
  const grewAbove = useRef<number | null>(null);
  // Set while the log scrolls itself to hold your place. That can land on
  // the newest line (tapping "earlier chat" with the box growing), which
  // isn't you scrolling back down, so it doesn't shut the log.
  const holding = useRef(false);
  const oldest = lines[0]?.id;
  useLayoutEffect(() => {
    if (!atEnd.current) grewAbove.current = frame.current.content;
  }, [oldest, loading]);
  // Open, a log that doesn't fill its box (you muted most of what was said)
  // has nothing to scroll to the top of: it fetches by itself until it does,
  // or the week runs out. Once per page that came in, so it doesn't spin
  // while offline.
  const fetchedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!open || preview || ended || loading || log === undefined || lines.length >= shownLines) return;
    if (fetchedAt.current === log.length) return;
    fetchedAt.current = log.length;
    loadOlder();
  }, [open, preview, ended, loading, log, lines.length, shownLines, loadOlder]);
  // New lines while you're reading older ones don't pull the log down;
  // a cue says they're there. Your own line takes you down to it.
  const newest = lines[lines.length - 1];
  const [unseen, setUnseen] = useState(false);
  useEffect(() => {
    if (!newest) return;
    if (newest.isMe && !atEnd.current) {
      atEnd.current = true;
      scroller.current?.scrollToEnd({ animated: true });
      setUnseen(false);
    } else if (!atEnd.current) setUnseen(true);
  }, [newest?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- only when a newer line arrives
  // A preview pages back by itself, then shows the top of what it loaded.
  const previewPages = useRef(0);
  useEffect(() => {
    if (!preview || log === undefined || loading) return;
    atEnd.current = false;
    if (!ended && (preview === "chat-start" || previewPages.current < PREVIEW_PAGES)) {
      previewPages.current++;
      loadOlder();
    } else scroller.current?.scrollTo({ y: 0, animated: false });
  }, [preview, log, loading, ended, loadOlder]);
  const toEnd = () => {
    atEnd.current = true;
    setUnseen(false);
    setOpenIn(null);
    scroller.current?.scrollToEnd({ animated: true });
  };
  const showing = new Set(["status", "earlier", ...lines.map((line) => line.id)]);
  const measure = (id: string) => (e: LayoutChangeEvent) => {
    const height = Math.round(e.nativeEvent.layout.height);
    setHeights((known) => {
      if (known[id] === height) return known;
      const kept: Record<string, number> = { [id]: height };
      for (const key of Object.keys(known)) if (key !== id && showing.has(key)) kept[key] = known[key];
      return kept;
    });
  };
  if (!status && lines.length === 0 && !earlier && !(open && loading)) return null;
  const lineHeight = Math.round(LINE_HEIGHT * text);
  const type = text === 1 ? null : { fontSize: Math.round(13.5 * text * 2) / 2, lineHeight };
  const shown = fitWhole(
    [...(earlier ? [heights.earlier ?? lineHeight] : []), ...(status ? [heights.status ?? lineHeight] : []), ...lines.map((line) => heights[line.id] ?? lineHeight)],
    lineHeight * shownLines
  );
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const wasAtEnd = atEnd.current;
    const held = holding.current;
    holding.current = false;
    atEnd.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - END_SLACK;
    if (atEnd.current && unseen) setUnseen(false);
    // Back down to the newest: the log shuts again.
    if (open && !preview && !held && atEnd.current && !wasAtEnd) setOpenIn(null);
    // Reaching the top of the open log fetches the next older page.
    const atTop = contentOffset.y <= TOP_SLACK && contentSize.height > layoutMeasurement.height + END_SLACK;
    if (atTop && open && !preview && !ended) loadOlder();
    showEdges({ offset: contentOffset.y, content: contentSize.height, viewport: layoutMeasurement.height });
  };
  return (
    <View style={styles.frame}>
      <SharpScrollView
        ref={scroller}
        style={[styles.log, { maxHeight: shown + PAD * 2 }]}
        contentContainerStyle={styles.content}
        onScroll={onScroll}
        scrollEventThrottle={32}
        onContentSizeChange={(_width, height) => {
          const before = grewAbove.current;
          grewAbove.current = null;
          if (atEnd.current) scroller.current?.scrollToEnd({ animated: false });
          else if (before !== null && height !== before) {
            // Keep the line you were reading where it was.
            const offset = Math.max(0, frame.current.offset + height - before);
            if (offset !== frame.current.offset) holding.current = true;
            scroller.current?.scrollTo({ y: offset, animated: false });
            showEdges({ content: height, offset });
            return;
          }
          showEdges(atEnd.current ? { content: height, offset: Math.max(0, height - frame.current.viewport) } : { content: height });
        }}
        onLayout={(e) => {
          if (atEnd.current) scroller.current?.scrollToEnd({ animated: false });
          const viewport = e.nativeEvent.layout.height;
          showEdges(atEnd.current ? { viewport, offset: Math.max(0, frame.current.content - viewport) } : { viewport });
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        accessibilityLabel="Chat"
        testID="world-chat-log"
      >
        {earlier ? (
          <Pressable
            style={styles.tap}
            onLayout={measure("earlier")}
            onPress={openUp}
            accessibilityRole="button"
            accessibilityLabel="Earlier chat: show the week's chat"
            testID="world-chat-earlier"
          >
            <Text style={[styles.line, type, styles.edge]}>earlier chat ↑</Text>
          </Pressable>
        ) : !open ? null : ended && lines.length > 0 ? (
          <Text style={[styles.line, type, styles.edge]} testID="world-chat-start">
            start of the week&apos;s chat
          </Text>
        ) : loading ? (
          <Text style={[styles.line, type, styles.edge]} testID="world-chat-loading">
            older lines…
          </Text>
        ) : null}
        {status ? (
          <Text style={[styles.line, type, styles.status]} onLayout={measure("status")} testID="world-chat-status">
            {status}
          </Text>
        ) : null}
        {lines.map((line) => {
          const parts = chatLineParts(line, { ...format, pending: line.id.startsWith(PENDING) });
          return line.kind ? (
            <Text key={line.id} style={[styles.line, type, styles.system]} onLayout={measure(line.id)} accessibilityLabel={saidLabel(line, names)} testID="world-chat-system">
              <ChatLineHead parts={parts} />
              {`${parts.name} ${parts.text}`}
            </Text>
          ) : (
            <Text
              key={line.id}
              style={[styles.line, type]}
              onLayout={measure(line.id)}
              accessibilityLabel={saidLabel(line, names)}
              accessibilityHint={line.isMe ? undefined : `Mute, block or report ${styledName(line.name, names)}`}
              onPress={line.isMe ? undefined : () => onLine(line.memberId, line.name)}
              suppressHighlighting
              testID="world-chat-line"
            >
              <ChatLineHead parts={parts} />
              <Text style={line.isMe ? styles.me : styles.name}>{`<${parts.name}> `}</Text>
              {line.text}
            </Text>
          );
        })}
      </SharpScrollView>
      {edges.above ? <View style={[styles.fade, styles.fadeTop, gradientStyle(`linear-gradient(to bottom, ${chatLog.fade}, transparent)`)]} pointerEvents="none" testID="world-chat-fade-top" /> : null}
      {edges.below ? <View style={[styles.fade, styles.fadeBottom, gradientStyle(`linear-gradient(to top, ${chatLog.fade}, transparent)`)]} pointerEvents="none" testID="world-chat-fade-bottom" /> : null}
      {unseen ? (
        <Pressable
          onPress={toEnd}
          style={styles.unseen}
          accessibilityRole="button"
          accessibilityLabel="New messages: go to the newest"
          testID="world-chat-new"
        >
          <View style={styles.unseenPill}>
            <Text style={[styles.unseenText, type && { fontSize: type.fontSize }]}>New messages ↓</Text>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
};

const ChatLineHead = ({ parts }: { parts: ReturnType<typeof chatLineParts> }) => (
  <>
    {parts.time === null ? null : <Text style={styles.time}>[{parts.time}] </Text>}
    {parts.place === null ? null : <Text style={styles.place}>[{parts.place}] </Text>}
  </>
);

const shadow = {
  textShadowColor: chatLog.shadow,
  textShadowOffset: { width: 1.5, height: 1.5 },
  textShadowRadius: 0.01,
};

const WEB_WRAP = Platform.OS === "web" ? ({ overflowWrap: "anywhere", wordBreak: "break-word" } as object) : null;

const styles = StyleSheet.create({
  frame: { maxWidth: "100%" },
  log: { flexGrow: 0, backgroundColor: chatLog.backing, borderRadius: 4 },
  fade: { position: "absolute", left: 0, right: 0, height: FADE_HEIGHT },
  fadeTop: { top: 0, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  fadeBottom: { bottom: 0, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  content: { paddingTop: 0, paddingBottom: PAD * 2, paddingHorizontal: 6 },
  line: { fontFamily: blocky, fontSize: 13.5, lineHeight: LINE_HEIGHT, fontWeight: "700", color: chatLog.text, ...shadow, ...WEB_WRAP },
  time: { color: chatLog.time },
  name: { color: chatLog.name },
  me: { color: chatLog.me },
  place: { color: chatLog.place },
  status: { color: chatLog.status },
  system: { color: chatLog.system },
  edge: { color: chatLog.time, textAlign: "center" },
  // 44pt to tap, however small the text inside.
  tap: { minHeight: 44, justifyContent: "center" },
  unseen: { position: "absolute", right: 0, bottom: 0, minWidth: 44, minHeight: 44, justifyContent: "flex-end", alignItems: "flex-end", paddingRight: 6, paddingBottom: 4 },
  unseenPill: { backgroundColor: chatLog.backing, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  unseenText: { fontFamily: blocky, fontSize: 12, fontWeight: "700", color: chatLog.me, ...shadow },
});
