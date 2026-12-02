import { CHAT_KEEP_MS } from "@shared/world";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from "react-native";
import { gradientStyle } from "@/components/ui/Grid";
import type { Id } from "../../convex/_generated/dataModel";
import { chatLineParts } from "./chatFormat";
import { chatLog } from "./palette";
import { useWorldSetting } from "./settings";
import { reachedTop, tooShortToScroll } from "./chatPages";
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
/**
 * At the newest line the box is only as tall as the last hour's lines, and
 * at least QUIET_LINES: a quiet World's log shrinks to a strip and stops
 * covering the World (the backyard's coop sits under a full box on a
 * laptop). It's still a scroll box: scrolling it up loads earlier chat, and
 * while you read back it's its full height.
 */
const QUIET_MS = 60 * 60_000;
const QUIET_LINES = 2;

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
  const nextExpiry = (log ?? []).reduce<number | null>((soonest, line) => {
    const gone = [line.at + QUIET_MS, line.at + CHAT_KEEP_MS].find((at) => at > now);
    return gone !== undefined && (soonest === null || gone < soonest) ? gone : soonest;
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
  // The week's lines fetched so far, oldest first. Each scroll to the top
  // fetches the page before them (useChatLog), until the week runs out.
  const lines = (log ?? []).filter((line) => !muted.has(line.memberId) && now - line.at < CHAT_KEEP_MS).reverse();
  // Older lines arriving at the top push everything down, and so does the
  // "older lines…" row coming and going: the content's height before, to
  // scroll down by what they added.
  const grewAbove = useRef<number | null>(null);
  const oldest = lines[0]?.id;
  useLayoutEffect(() => {
    if (!atEnd.current) grewAbove.current = frame.current.content;
  }, [oldest, loading]);
  // A log with no more lines than its box shows (a quiet week, or you
  // muted most of what was said) doesn't scroll, so it has no top to reach:
  // it fetches by itself until it scrolls, or the week runs out. Once per
  // page that came in, so it doesn't spin while offline.
  const fetchedAt = useRef<number | null>(null);
  useEffect(() => {
    if (preview || ended || loading || log === undefined || !tooShortToScroll(lines.length, shownLines)) return;
    if (fetchedAt.current === log.length) return;
    fetchedAt.current = log.length;
    loadOlder();
  }, [preview, ended, loading, log, lines.length, shownLines, loadOlder]);
  // Reading older lines (scrolled up from the newest): the box is its full height.
  const [back, setBack] = useState(false);
  const recent = lines.filter((line) => now - line.at < QUIET_MS).length + (status ? 1 : 0);
  const boxLines = back || preview ? shownLines : Math.min(shownLines, Math.max(QUIET_LINES, recent));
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
      setBack(false);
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
    setBack(false);
    scroller.current?.scrollToEnd({ animated: true });
  };
  const showing = new Set(["status", ...lines.map((line) => line.id)]);
  const measure = (id: string) => (e: LayoutChangeEvent) => {
    const height = Math.round(e.nativeEvent.layout.height);
    setHeights((known) => {
      if (known[id] === height) return known;
      const kept: Record<string, number> = { [id]: height };
      for (const key of Object.keys(known)) if (key !== id && showing.has(key)) kept[key] = known[key];
      return kept;
    });
  };
  if (!status && lines.length === 0 && !loading) return null;
  const lineHeight = Math.round(LINE_HEIGHT * text);
  const type = text === 1 ? null : { fontSize: Math.round(13.5 * text * 2) / 2, lineHeight };
  const shown = fitWhole(
    [...(status ? [heights.status ?? lineHeight] : []), ...lines.map((line) => heights[line.id] ?? lineHeight)],
    lineHeight * boxLines
  );
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const movedDown = contentOffset.y > frame.current.offset;
    atEnd.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - END_SLACK;
    if (atEnd.current && unseen) setUnseen(false);
    // Scrolled up from the newest: the box grows to its full height. Only
    // scrolling back down to the newest shrinks it again: growing can leave
    // the newest line in view (the browser pulls the offset up to fit), and
    // that isn't you going back down.
    if (!back && !atEnd.current) setBack(true);
    else if (back && atEnd.current && movedDown) setBack(false);
    // Reaching the top of the log fetches the next older page, every time, until the week runs out.
    const atTop = reachedTop({ offset: contentOffset.y, content: contentSize.height, viewport: layoutMeasurement.height }, END_SLACK);
    if (atTop && !preview && !ended) loadOlder();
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
          // Older lines came in above while you were reading back (not at the
          // newest when they rendered): keep the line you were reading where
          // it was, whatever the last scroll event said about the end.
          if (before !== null && height !== before) {
            const offset = Math.max(0, frame.current.offset + height - before);
            scroller.current?.scrollTo({ y: offset, animated: false });
            showEdges({ content: height, offset });
            return;
          }
          if (atEnd.current) scroller.current?.scrollToEnd({ animated: false });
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
        {ended && lines.length > 0 ? (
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
              accessibilityHint={line.isMe ? undefined : `See ${styledName(line.name, names)}'s profile, or mute, block or report them`}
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
/**
 * The log keeps your place itself when older lines come in above
 * (onContentSizeChange). The browser's scroll anchoring would move it too,
 * and its scroll event can land before react-native-web reports the new
 * size: the log then moved by the page twice.
 */
const WEB_NO_ANCHOR = Platform.OS === "web" ? ({ overflowAnchor: "none" } as object) : null;

const styles = StyleSheet.create({
  frame: { maxWidth: "100%" },
  log: { flexGrow: 0, backgroundColor: chatLog.backing, borderRadius: 4, ...WEB_NO_ANCHOR },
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
  unseen: { position: "absolute", right: 0, bottom: 0, minWidth: 44, minHeight: 44, justifyContent: "flex-end", alignItems: "flex-end", paddingRight: 6, paddingBottom: 4 },
  unseenPill: { backgroundColor: chatLog.backing, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  unseenText: { fontFamily: blocky, fontSize: 12, fontWeight: "700", color: chatLog.me, ...shadow },
});
