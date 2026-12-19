import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import { type Href, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { MY_DECKS_MAX } from "@shared/guessWords";
import { Screen, SearchField } from "@/components/ui";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useOffline } from "@/hooks/useOffline";
import { useSignedOut } from "@/hooks/useSignedOut";
import { backOr } from "@/lib/goBack";
import { currentMyDecks, setMyDecks, useAddedDecks, useMyDecks } from "@/lib/games/guessDeckStore";
import { addedDeckId, canMakeDeck, deckChoices, type DeckChoice, madeBy, newDeckName, newMyDeckId, searchWords, wordCountLabel } from "@/lib/games/guessLibrary";
import { fonts, typography, useAppTheme } from "@/theme";
import { api } from "../../../convex/_generated/api";

const deckHref = (id: string): Href => ({ pathname: "/games/guess-words/[deck]", params: { deck: id } });

/**
 * Guess!'s word library: every deck and its words, opened from the setup
 * screen only, so it can't give a turn's words away. Your own decks are
 * made and changed here; shared decks are found and added here.
 */
export const GuessLibrary = () => {
  const t = useAppTheme();
  const router = useRouter();
  const signedOut = useSignedOut();
  const offline = useOffline();
  const [mine] = useMyDecks();
  const [added] = useAddedDecks();
  const [term, setTerm] = useState("");
  const settled = useDebouncedValue(term.trim(), 250);
  const choices = useMemo(() => deckChoices(mine, added), [mine, added]);
  const viewer = useQuery(api.guessDecks.viewer, signedOut ? "skip" : {});
  const shared = useQuery(api.guessDecks.listShared, {});
  const forAdmins = useQuery(api.guessDecks.forAdmins, viewer?.isAdmin ? {} : "skip");
  const myPublic = useQuery(api.guessDecks.mine, signedOut ? "skip" : {});
  const sharedMatches = useQuery(api.guessDecks.search, settled.length < 2 ? "skip" : { term: settled });
  const matches = useMemo(() => searchWords(settled, choices), [settled, choices]);

  const makeDeck = () => {
    const now = currentMyDecks();
    if (!canMakeDeck(now)) return;
    const deck = { id: newMyDeckId(), name: newDeckName(now), words: [] };
    setMyDecks([...now, deck]);
    router.push(deckHref(deck.id));
  };

  const addedIds = new Set(added.map((deck) => deck.publicId));
  const mineIds = new Set(mine.flatMap((deck) => (deck.publicId ? [deck.publicId] : [])));
  const others = (shared ?? []).filter((deck) => !deck.mine && !mineIds.has(deck.id));
  // Decks you added that the shared list doesn't show (offline, or hidden for now): kept here, so they can still be opened.
  const listedIds = new Set<string>(others.map((deck) => deck.id));
  const addedOnly = added.filter((deck) => !listedIds.has(deck.publicId));
  // Your public decks shared from another phone or the web: listed so you can take them over here.
  const elsewhere = (myPublic ?? []).filter((deck) => !mineIds.has(deck.id));
  const builtIn = choices.filter((choice) => choice.kind === "built-in");
  const own = choices.filter((choice) => choice.kind === "mine");
  const searching = settled.length > 0;
  const [sharedOpen, setSharedOpen] = useState(false);
  // Unknown until the list loads, unless you've added some (offline, they're all there is).
  const sharedCount = shared === undefined ? (addedOnly.length > 0 ? addedOnly.length : null) : others.length + addedOnly.length;

  return (
    <Screen title="Guess! words" onBack={() => backOr(router, "/games/guess")} maxWidth={560}>
      <View style={styles.page} testID="guess-library-screen">
        <SearchField value={term} onChangeText={setTerm} placeholder="Find a word in any deck" />
        {searching ? (
          <View style={styles.list} testID="guess-library-results">
            {matches.length === 0 && (sharedMatches ?? []).length === 0 ? (
              <Text style={[typography.body, { color: t.muted }]}>No deck has a word like that.</Text>
            ) : null}
            {matches.map((match, i) => (
              <Row
                key={`${match.deckId}:${match.word}`}
                title={match.word}
                detail={match.deckTitle}
                onPress={() => router.push(deckHref(match.deckId))}
                testID={`guess-library-match-${i}`}
              />
            ))}
            {(sharedMatches ?? [])
              .filter((deck) => !addedIds.has(deck.id) && !mineIds.has(deck.id))
              .flatMap((deck) =>
                deck.words.map((word) => (
                  <Row
                    key={`shared:${deck.id}:${word}`}
                    title={word}
                    // Search is the one place shared decks show with their list closed: say they're shared.
                    detail={`In ${deck.name}, a shared deck made by ${deck.ownerName}`}
                    onPress={() => router.push(deckHref(addedDeckId(deck.id)))}
                  />
                ))
              )}
            {/* The server's search index matches whole words and the start of the last one, not the middle of a word. */}
            <Text style={[typography.caption, { color: t.muted }]}>Other people&apos;s shared decks are searched by the start of each word.</Text>
          </View>
        ) : (
          <>
            <Section title="Decks">
              {builtIn.map((choice) => (
                <DeckRow key={choice.id} choice={choice} onPress={() => router.push(deckHref(choice.id))} />
              ))}
            </Section>

            <Section title="Your decks">
              {own.length === 0 ? (
                <Text style={[typography.body, { color: t.muted }]}>
                  Make a deck of your own words. It&apos;s kept on this phone{viewer?.canPublish ? ", and you can share it with everyone" : ""}.
                </Text>
              ) : null}
              {own.map((choice) => (
                <DeckRow key={choice.id} choice={choice} onPress={() => router.push(deckHref(choice.id))} />
              ))}
              {elsewhere.map((deck) => (
                <Row
                  key={deck.id}
                  title={deck.name}
                  detail="Public, shared from another phone or the web"
                  note={adminState(deck.status, false, false, 0)}
                  onPress={() => router.push(deckHref(addedDeckId(deck.id)))}
                  testID={`guess-library-elsewhere-${deck.id}`}
                />
              ))}
              {canMakeDeck(mine) ? (
                <Pressable
                  onPress={makeDeck}
                  accessibilityRole="button"
                  testID="guess-library-new"
                  style={({ pressed }) => [styles.newRow, { borderColor: t.border }, pressed && styles.pressed]}
                >
                  <Ionicons name="add" size={20} color={t.primary} />
                  <Text style={[styles.newText, { color: t.primary }]}>New deck</Text>
                </Pressable>
              ) : (
                <Text style={[typography.caption, { color: t.muted }]}>You have {MY_DECKS_MAX} decks, the most a phone keeps. Delete one to make another.</Text>
              )}
            </Section>

            {viewer?.isAdmin && (forAdmins ?? []).length > 0 ? (
              <Section title="For admins">
                {(forAdmins ?? []).map((deck) => (
                  <Row
                    key={deck.id}
                    title={deck.name}
                    detail={`${madeBy(deck.ownerName)}${deck.ownerLeft ? ", made private since" : ""}`}
                    note={adminState(deck.status, deck.held, true, deck.reportCount)}
                    onPress={() => router.push(deckHref(addedDeckId(deck.id)))}
                    testID={`guess-library-admin-${deck.id}`}
                  />
                ))}
              </Section>
            ) : null}

            {/* Other people's decks: a list of their own, closed until opened (Daniel, 19 Dec 2026), after the built-in decks and yours. */}
            <View style={styles.list}>
              {/* A heading around the button (the disclosure pattern): heading navigation still finds Shared decks on web. */}
              <View accessibilityRole="header">
                <Pressable
                  onPress={() => setSharedOpen((open) => !open)}
                  accessibilityRole="button"
                  aria-expanded={sharedOpen}
                  accessibilityLabel={`Shared decks${sharedCount === null ? "" : `, ${sharedCount}`}`}
                  testID="guess-library-shared-toggle"
                  style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
                >
                  <Text style={[typography.section, styles.toggleText, { color: t.text }]}>
                    Shared decks{sharedCount === null ? "" : ` (${sharedCount})`}
                  </Text>
                  <Ionicons name={sharedOpen ? "chevron-up" : "chevron-down"} size={20} color={t.muted} />
                </Pressable>
              </View>
              {sharedOpen ? (
                <>
                  {addedOnly.map((deck) => (
                    <Row
                      key={deck.id}
                      title={deck.name}
                      detail={deck.paused ? `Hidden after reports, for now. ${madeBy(deck.ownerName)}` : madeBy(deck.ownerName)}
                      note={wordCountLabel(deck.words.length)}
                      badge="Added"
                      onPress={() => router.push(deckHref(deck.id))}
                      testID={`guess-library-shared-${deck.publicId}`}
                    />
                  ))}
                  {shared === undefined ? (
                    <Text style={[typography.body, { color: t.muted }]} testID="guess-library-shared-waiting">
                      {offline ? "You're offline. Other people's decks show when you're back online." : "Loading shared decks…"}
                    </Text>
                  ) : others.length === 0 && addedOnly.length === 0 ? (
                    <Text style={[typography.body, { color: t.muted }]}>Nobody has shared a deck yet.</Text>
                  ) : (
                    others.map((deck) => (
                      <Row
                        key={deck.id}
                        title={deck.name}
                        detail={madeBy(deck.ownerName)}
                        note={wordCountLabel(deck.wordCount)}
                        badge={addedIds.has(deck.id) ? "Added" : undefined}
                        onPress={() => router.push(deckHref(addedDeckId(deck.id)))}
                        testID={`guess-library-shared-${deck.id}`}
                      />
                    ))
                  )}
                </>
              ) : null}
            </View>
          </>
        )}
      </View>
    </Screen>
  );
};

/** A shared deck's state in a line: for admins, with its reports. */
const adminState = (status: "public" | "hidden" | "takenDown", held: boolean, withReports: boolean, reportCount: number): string => {
  const state =
    status === "takenDown" ? "Taken down" : status === "hidden" ? (held ? "Waiting: shared again after a take-down" : "Hidden after reports") : "Showing";
  return withReports && reportCount > 0 ? `${state}, ${reportCount} ${reportCount === 1 ? "report" : "reports"}` : state;
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => {
  const t = useAppTheme();
  return (
    <View style={styles.list}>
      <Text style={[typography.section, { color: t.text }]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
};

const DeckRow = ({ choice, onPress }: { choice: DeckChoice; onPress: () => void }) => (
  <Row
    title={choice.title}
    detail={choice.blurb}
    note={choice.kind === "built-in" ? wordCountLabel(choice.words.length) : undefined}
    onPress={onPress}
    testID={`guess-library-deck-${choice.id}`}
  />
);

const Row = ({
  title,
  detail,
  note,
  badge,
  onPress,
  testID,
}: {
  title: string;
  detail: string;
  /** A second line under the detail. */
  note?: string;
  badge?: string;
  onPress: () => void;
  testID?: string;
}) => {
  const t = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, detail, note].filter(Boolean).join(". ")}
      testID={testID}
      style={({ pressed }) => [styles.row, { backgroundColor: t.card, borderColor: t.border }, pressed && styles.pressed]}
    >
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: t.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[typography.caption, { color: t.muted }]} numberOfLines={2}>
          {detail}
        </Text>
        {note ? <Text style={[typography.caption, { color: t.muted }]}>{note}</Text> : null}
      </View>
      {badge ? <Text style={[typography.caption, { color: t.primary }]}>{badge}</Text> : null}
      <Ionicons name="chevron-forward" size={18} color={t.faint} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  page: { gap: 18, paddingBottom: 24 },
  list: { gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 1 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.display, fontSize: 16 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  toggleText: { flex: 1 },
  newRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 48, borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed" },
  newText: { fontFamily: fonts.display, fontSize: 15 },
});
