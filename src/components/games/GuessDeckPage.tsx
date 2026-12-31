import { useMutation, useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { addWords, DECK_NAME_MAX, PUBLISH_MIN, REPORT_REASON_MAX, splitWords, tidy, WORD_MAX, wordKey, wordsToPlay } from "@shared/guessWords";
import { ConfirmDialog, EmptyState, ErrorBanner, errorMessage, InfoBanner, Screen, Sheet } from "@/components/ui";
import { useOffline } from "@/hooks/useOffline";
import { useSignedOut } from "@/hooks/useSignedOut";
import { backOr } from "@/lib/goBack";
import { GUESS_DECKS } from "@/lib/games/guessDecks";
import { currentAddedDecks, currentMyDecks, setAddedDecks, setMyDecks, useAddedDecks, useMyDecks } from "@/lib/games/guessDeckStore";
import {
  addedDeckId,
  canAddDeck,
  canMakeDeck,
  copyOf,
  isMyDeckId,
  madeBy,
  madePrivate,
  type MyDeck,
  newMyDeckId,
  publicIdOf,
  settledMyDeck,
  sortedWords,
  wordCountLabel,
} from "@/lib/games/guessLibrary";
import { fonts, typography, useAppTheme } from "@/theme";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

const back = (router: ReturnType<typeof useRouter>) => backOr(router, "/games/guess-words");

/** One deck of Guess!'s word library: a built-in deck, one of yours, or a shared one. */
export const GuessDeckPage = ({ id }: { id: string }) => {
  const builtIn = GUESS_DECKS.find((deck) => deck.id === id);
  if (builtIn) return <BuiltInDeck title={builtIn.title} blurb={builtIn.blurb} words={builtIn.words} />;
  if (isMyDeckId(id)) return <MyDeckPage id={id} />;
  const publicId = publicIdOf(id);
  if (publicId) return <SharedDeckPage publicId={publicId} />;
  return <Missing />;
};

const Missing = () => {
  const router = useRouter();
  return (
    <Screen title="Guess! words" onBack={() => back(router)} maxWidth={560}>
      <View testID="guess-deck-missing">
        <EmptyState
          icon="albums-outline"
          title="Deck not found"
          message="It may have been deleted or made private."
          action={{ label: "See all decks", onPress: () => router.dismissTo("/games/guess-words") }}
        />
      </View>
    </Screen>
  );
};

const BuiltInDeck = ({ title, blurb, words }: { title: string; blurb: string; words: readonly string[] }) => {
  const router = useRouter();
  const t = useAppTheme();
  return (
    <Screen title={title} subtitle={wordCountLabel(words.length)} onBack={() => back(router)} maxWidth={560}>
      <View style={styles.page} testID="guess-deck-page">
        <Text style={[typography.body, { color: t.muted }]}>{blurb}</Text>
        <WordList words={words} />
      </View>
    </Screen>
  );
};

/** A deck's words A-Z. With `onWord`, each is a button (your own decks, to change it). */
const WordList = ({ words, onWord }: { words: readonly string[]; onWord?: (word: string) => void }) => {
  const t = useAppTheme();
  return (
    <View style={styles.words} testID="guess-deck-words">
      {sortedWords(words).map((word) => (
        <Pressable
          key={word}
          disabled={!onWord}
          onPress={() => onWord?.(word)}
          accessibilityRole={onWord ? "button" : "text"}
          accessibilityLabel={onWord ? `Change ${word}` : word}
          testID="guess-deck-word"
          style={({ pressed }) => [styles.word, { backgroundColor: t.card, borderColor: t.border }, pressed && styles.pressed]}
        >
          <Text style={[styles.wordText, { color: t.text }]}>{word}</Text>
        </Pressable>
      ))}
    </View>
  );
};

const ActionButton = ({
  title,
  onPress,
  tone = "plain",
  disabled,
  testID,
}: {
  title: string;
  onPress: () => void;
  tone?: "primary" | "plain" | "danger";
  disabled?: boolean;
  testID?: string;
}) => {
  const t = useAppTheme();
  const bg = tone === "primary" ? t.primary : tone === "danger" ? t.dangerSoft : t.ghost;
  const fg = tone === "primary" ? t.onPrimary : tone === "danger" ? t.danger : t.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => [styles.action, { backgroundColor: bg }, (pressed || disabled) && styles.pressed]}
    >
      <Text style={[styles.actionText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
};

const statusNote = (deck: MyDeck): string | null => {
  if (!deck.publicId) return null;
  if (deck.status === "hidden") return "Hidden: nobody else sees it until an admin has looked, after reports or because a deck like it was taken down.";
  if (deck.status === "takenDown") return "An admin took this deck down. Only you see it, and you can still play it.";
  return "Public: anyone can see this deck and add it, signed in or not.";
};

const MyDeckPage = ({ id }: { id: string }) => {
  const router = useRouter();
  const t = useAppTheme();
  const signedOut = useSignedOut();
  const offline = useOffline();
  const [mine] = useMyDecks();
  const deck = mine.find((d) => d.id === id);
  const viewer = useQuery(api.guessDecks.viewer, signedOut ? "skip" : {});
  const publish = useMutation(api.guessDecks.publish);
  const update = useMutation(api.guessDecks.update);
  const unpublish = useMutation(api.guessDecks.unpublish);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [adding, setAdding] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ word: string; draft: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  if (!deck) return <Missing />;
  const isPublic = deck.publicId !== undefined;
  // A public deck lives on the server too: it's changed there first, so only while signed in and online.
  const unreachable = isPublic && (signedOut || offline);
  const locked = unreachable || deck.status === "takenDown";

  const replace = (next: MyDeck) => setMyDecks(currentMyDecks().map((d) => (d.id === next.id ? next : d)));

  // Once the server has a change, the deck as the phone has it now, not as it was when tapped: words added while
  // a change waited stay, and go to the server too.
  const settle = async (base: MyDeck, sent: Pick<MyDeck, "name" | "words">, server: Partial<MyDeck>) => {
    const done = settledMyDeck(currentMyDecks(), base, sent, server);
    if (!done) return;
    setMyDecks(done.decks);
    const { deck: now } = done;
    if (!done.resend || !now.publicId || now.status === "takenDown") return;
    const editedAt = await update({ id: now.publicId as Id<"guessDecks">, name: now.name, words: now.words });
    setMyDecks(currentMyDecks().map((d) => (d.id === now.id ? { ...d, editedAt } : d)));
  };

  // What can't reach the server now, for a change asked for before the page locked (a sheet left open, a name being typed).
  const cantSend = (): string | null =>
    signedOut ? "Sign in to change this deck." : offline ? "You're offline: try again once you're back online." : null;

  const save = async (next: MyDeck): Promise<boolean> => {
    setError(null);
    if (!next.publicId) {
      replace(next);
      return true;
    }
    if (locked) {
      setError(cantSend() ?? "An admin took this deck down, so it can't be changed.");
      return false;
    }
    const base = deck;
    setBusy(true);
    try {
      const editedAt = await update({ id: next.publicId as Id<"guessDecks">, name: next.name, words: next.words });
      await settle(base, next, { editedAt });
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveName = () => {
    if (nameDraft === null) return;
    const name = tidy(nameDraft).slice(0, DECK_NAME_MAX);
    setNameDraft(null);
    if (name && name !== deck.name) void save({ ...deck, name });
  };

  const add = async () => {
    const result = addWords(deck.words, splitWords(adding));
    const left = [
      result.repeats.length > 0 ? `Already in the deck: ${result.repeats.join(", ")}.` : "",
      result.tooLong.length > 0 ? `Too long (${WORD_MAX} letters at most): ${result.tooLong.join(", ")}.` : "",
      result.overflow.length > 0 ? `The deck is full, so these weren't added: ${result.overflow.join(", ")}.` : "",
    ].filter(Boolean);
    if (result.words.length !== deck.words.length && (await save({ ...deck, words: result.words }))) setAdding("");
    setNote(left.length > 0 ? left.join(" ") : null);
  };

  // The sheet covers the page's own error banner, so it shows errors itself while open, and starts and ends without one.
  const editWord = (word: string | null) => {
    setError(null);
    setEditing(word === null ? null : { word, draft: word });
  };

  const saveWord = async () => {
    if (!editing) return;
    const word = tidy(editing.draft);
    const others = deck.words.filter((w) => w !== editing.word);
    if (!word) return;
    if (word.length > WORD_MAX) return setError(`Keep words to ${WORD_MAX} letters.`);
    if (others.some((w) => wordKey(w) === wordKey(word))) return setError(`"${word}" is already in the deck.`);
    if (await save({ ...deck, words: deck.words.map((w) => (w === editing.word ? word : w)) })) setEditing(null);
  };

  const removeWord = async () => {
    if (!editing) return;
    if (await save({ ...deck, words: deck.words.filter((w) => w !== editing.word) })) setEditing(null);
  };

  const makePublic = async () => {
    setError(null);
    const base = deck;
    setBusy(true);
    try {
      const shared = await publish({ name: base.name, words: base.words });
      await settle(base, base, { publicId: shared.id, status: shared.status });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const makePrivate = async (): Promise<boolean> => {
    if (!deck.publicId) return true;
    setError(null);
    // A taken-down deck can still be made private: only being unable to reach the server stops it.
    const blocked = unreachable ? cantSend() : null;
    if (blocked) {
      setError(blocked);
      return false;
    }
    setBusy(true);
    try {
      await unpublish({ id: deck.publicId as Id<"guessDecks"> });
      setMyDecks(madePrivate(currentMyDecks(), deck.id));
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setDeleting(false);
    if (!(await makePrivate())) return;
    setMyDecks(currentMyDecks().filter((d) => d.id !== deck.id));
    back(router);
  };

  const short = wordsToPlay(deck.words.length);
  const status = statusNote(deck);

  return (
    <Screen title={deck.name} subtitle={wordCountLabel(deck.words.length)} onBack={() => back(router)} maxWidth={560}>
      <View style={styles.page} testID="guess-deck-page">
        <ErrorBanner message={editing ? null : error} />
        {status ? <InfoBanner message={status} /> : null}
        {isPublic && signedOut ? <InfoBanner message="Sign in to change this deck: it's public, so changes go to everyone." /> : null}
        {isPublic && !signedOut && offline ? <InfoBanner message="You're offline: changes to a public deck wait until you're back online. You can still play it." /> : null}

        <Text style={[typography.label, { color: t.muted }]}>Name</Text>
        <TextInput
          value={nameDraft ?? deck.name}
          onFocus={() => setNameDraft(deck.name)}
          onChangeText={setNameDraft}
          onBlur={saveName}
          onSubmitEditing={saveName}
          editable={!locked && !busy}
          maxLength={DECK_NAME_MAX}
          returnKeyType="done"
          accessibilityLabel="Deck name"
          testID="guess-deck-name"
          style={[styles.input, { color: t.text, backgroundColor: t.card, borderColor: t.border }]}
        />

        {!locked ? (
          <View style={styles.list}>
            <Text style={[typography.label, { color: t.muted }]}>Add words</Text>
            <TextInput
              value={adding}
              onChangeText={setAdding}
              placeholder="One word, or a list: commas or new lines between"
              placeholderTextColor={t.faint}
              multiline
              editable={!busy}
              accessibilityLabel="Words to add"
              testID="guess-deck-add-input"
              style={[styles.input, styles.multi, { color: t.text, backgroundColor: t.card, borderColor: t.border }]}
            />
            <ActionButton title="Add" tone="primary" onPress={() => void add()} disabled={busy || splitWords(adding).length === 0} testID="guess-deck-add" />
            {note ? <Text style={[typography.caption, { color: t.muted }]}>{note}</Text> : null}
          </View>
        ) : null}

        <Text style={[typography.section, { color: t.text }]} accessibilityRole="header">
          Words
        </Text>
        {deck.words.length === 0 ? <Text style={[typography.body, { color: t.muted }]}>No words yet.</Text> : null}
        {short > 0 && deck.words.length > 0 ? (
          <Text style={[typography.caption, { color: t.muted }]}>
            Add {short} more {short === 1 ? "word" : "words"} to play this deck.
          </Text>
        ) : null}
        <WordList words={deck.words} onWord={locked ? undefined : editWord} />

        <View style={styles.list}>
          {!isPublic && viewer?.canPublish ? (
            <>
              <ActionButton title="Make public" onPress={() => void makePublic()} disabled={busy || offline || deck.words.length < PUBLISH_MIN} testID="guess-deck-publish" />
              <Text style={[typography.caption, { color: t.muted }]}>
                {offline
                  ? "You're offline: you can make it public once you're back online."
                  : `Anyone could see it and add it, even without signing in, with your name on it. A public deck needs at least ${PUBLISH_MIN} words.`}
              </Text>
            </>
          ) : null}
          {isPublic && !signedOut ? <ActionButton title="Make private" onPress={() => void makePrivate()} disabled={busy || offline} testID="guess-deck-unpublish" /> : null}
          <ActionButton title="Delete this deck" tone="danger" onPress={() => setDeleting(true)} disabled={busy || unreachable} testID="guess-deck-delete" />
        </View>
      </View>

      <Sheet visible={editing !== null} onClose={() => editWord(null)} title="Change a word">
        <View style={styles.list}>
          <ErrorBanner message={error} />
          <TextInput
            value={editing?.draft ?? ""}
            onChangeText={(draft) => setEditing((current) => (current ? { ...current, draft } : current))}
            maxLength={WORD_MAX}
            autoFocus
            editable={!busy && !locked}
            accessibilityLabel="Word"
            testID="guess-deck-word-input"
            style={[styles.input, { color: t.text, backgroundColor: t.card, borderColor: t.border }]}
          />
          <ActionButton title="Save" tone="primary" onPress={() => void saveWord()} disabled={busy || locked} testID="guess-deck-word-save" />
          <ActionButton title="Delete word" tone="danger" onPress={() => void removeWord()} disabled={busy || locked} testID="guess-deck-word-delete" />
        </View>
      </Sheet>
      <ConfirmDialog
        visible={deleting}
        title={`Delete ${deck.name}?`}
        message={isPublic ? "It also stops being public, and is removed for everyone who added it." : "Its words go with it."}
        confirmLabel="Delete"
        onConfirm={() => void remove()}
        onClose={() => setDeleting(false)}
      />
    </Screen>
  );
};

const SharedDeckPage = ({ publicId }: { publicId: string }) => {
  const router = useRouter();
  const t = useAppTheme();
  const signedOut = useSignedOut();
  const [added] = useAddedDecks();
  const [mine] = useMyDecks();
  const kept = added.find((deck) => deck.publicId === publicId);
  const live = useQuery(api.guessDecks.deck, { id: publicId });
  const viewer = useQuery(api.guessDecks.viewer, signedOut ? "skip" : {});
  const report = useMutation(api.guessDecks.report);
  const takeDown = useMutation(api.guessDecks.takeDown);
  const restore = useMutation(api.guessDecks.restore);
  const [reason, setReason] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const name = live?.name ?? kept?.name;
  const ownerName = live?.ownerName ?? kept?.ownerName ?? "";
  const words = live?.words ?? kept?.words;
  if (live === undefined && !kept) return <Screen title="Guess! words" onBack={() => back(router)} maxWidth={560} />;
  if (name === undefined || words === undefined) return <Missing />;
  const gone = live === null;

  const run = async (action: () => Promise<unknown>, message: string) => {
    setError(null);
    setBusy(true);
    try {
      await action();
      setDone(message);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleAdded = () => {
    const now = currentAddedDecks();
    if (kept) setAddedDecks(now.filter((deck) => deck.publicId !== publicId));
    else if (canAddDeck(now)) setAddedDecks([...now, { id: addedDeckId(publicId), publicId, name, ownerName, words: [...words], ...(live ? { editedAt: live.editedAt } : {}) }]);
  };

  // Your own public deck, shared from another phone or the web: kept here from now on, to change or make private.
  const linked = mine.find((deck) => deck.publicId === publicId);
  const takeOver = () => {
    if (!live) return;
    const now = currentMyDecks();
    // The server's name as it is: a " 2" added here would go to everyone on the next change.
    const deck: MyDeck = { id: newMyDeckId(), name: live.name, words: [...live.words], publicId, status: live.status, editedAt: live.editedAt };
    setMyDecks([...now, deck]);
    router.replace({ pathname: "/games/guess-words/[deck]", params: { deck: deck.id } });
  };

  const copy = () => {
    const deck = copyOf(name, words, currentMyDecks(), newMyDeckId());
    setMyDecks([...currentMyDecks(), deck]);
    router.replace({ pathname: "/games/guess-words/[deck]", params: { deck: deck.id } });
  };

  const sendReport = () => {
    const text = tidy(reason ?? "");
    if (!text) return;
    setReason(null);
    void run(() => report({ id: publicId as Id<"guessDecks">, reason: text }), "Thanks. An admin will look at this deck.");
  };

  const status = live?.status;
  return (
    <Screen title={name} subtitle={madeBy(ownerName)} onBack={() => back(router)} maxWidth={560}>
      <View style={styles.page} testID="guess-deck-page">
        <ErrorBanner message={error} />
        {done ? <InfoBanner message={done} /> : null}
        {gone ? <InfoBanner message="This deck isn't shared any more. You can still keep a copy of its words." /> : null}
        {status === "hidden" ? (
          <InfoBanner message={live?.held ? "Waiting for an admin: shared again by someone who had a similar deck taken down." : "Hidden after reports, until an admin has looked."} />
        ) : null}
        {live?.ownerLeft ? <InfoBanner message="Its owner made this deck private: it can't go back up." /> : null}
        {status === "takenDown" ? <InfoBanner message="An admin took this deck down." /> : null}
        {viewer?.isAdmin && (live?.reasons ?? []).length > 0 ? (
          <View style={[styles.reasons, { backgroundColor: t.card, borderColor: t.border }]}>
            <Text style={[typography.label, { color: t.text }]}>Reports</Text>
            {(live?.reasons ?? []).map((text, i) => (
              // eslint-disable-next-line react/no-array-index-key -- two people can give the same reason
              <Text key={i} style={[typography.body, { color: t.muted }]}>
                “{text}”
              </Text>
            ))}
          </View>
        ) : null}

        <View style={styles.list}>
          {live?.mine ? (
            <>
              <Text style={[typography.body, { color: t.muted }]}>This is your public deck.</Text>
              {linked ? (
                <ActionButton title="Open it to change it" tone="primary" onPress={() => router.replace({ pathname: "/games/guess-words/[deck]", params: { deck: linked.id } })} testID="guess-deck-open-mine" />
              ) : canMakeDeck(mine) ? (
                <ActionButton title="Keep it on this phone to change it" tone="primary" onPress={takeOver} testID="guess-deck-take-over" />
              ) : null}
            </>
          ) : null}
          {!gone && status === "public" && !live?.mine && (kept || canAddDeck(added)) ? (
            <ActionButton title={kept ? "Remove from my decks" : "Add to my decks"} tone={kept ? "plain" : "primary"} onPress={toggleAdded} testID="guess-deck-toggle-added" />
          ) : null}
          {gone && kept ? <ActionButton title="Remove from my decks" onPress={toggleAdded} testID="guess-deck-toggle-added" /> : null}
          {canMakeDeck(mine) ? <ActionButton title="Make a copy" onPress={copy} testID="guess-deck-copy" /> : null}
          {!gone && live && !live.mine && !live.reported && status !== "takenDown" && !signedOut ? (
            <ActionButton title="Report this deck" onPress={() => setReason("")} disabled={busy} testID="guess-deck-report" />
          ) : null}
          {!gone && live && signedOut ? <Text style={[typography.caption, { color: t.muted }]}>Sign in to report a deck.</Text> : null}
          {live?.reported ? <Text style={[typography.caption, { color: t.muted }]}>You reported this deck.</Text> : null}
          {viewer?.isAdmin && live && status !== "takenDown" ? (
            <ActionButton
              title="Take down"
              tone="danger"
              onPress={() => void run(() => takeDown({ id: publicId as Id<"guessDecks"> }), "Taken down. Only its owner sees it now.")}
              disabled={busy}
              testID="guess-deck-take-down"
            />
          ) : null}
          {viewer?.isAdmin && live && status === "public" && live.reportCount > 0 ? (
            <ActionButton
              title={`Clear ${live.reportCount === 1 ? "the report" : `the ${live.reportCount} reports`}`}
              onPress={() => void run(() => restore({ id: publicId as Id<"guessDecks"> }), "Reports cleared.")}
              disabled={busy}
              testID="guess-deck-clear-reports"
            />
          ) : null}
          {viewer?.isAdmin && live && status !== "public" && !live.ownerLeft ? (
            <ActionButton
              title="Put it back"
              onPress={() => void run(() => restore({ id: publicId as Id<"guessDecks"> }), "Back up for everyone, its reports cleared.")}
              disabled={busy}
              testID="guess-deck-restore"
            />
          ) : null}
        </View>

        <Text style={[typography.section, { color: t.text }]} accessibilityRole="header">
          {wordCountLabel(words.length)}
        </Text>
        <WordList words={words} />
      </View>

      <Sheet visible={reason !== null} onClose={() => setReason(null)} title="Report this deck">
        <View style={styles.list}>
          <Text style={[typography.body, { color: t.muted }]}>What&apos;s wrong with it? An admin reads this. Once two people report a deck, it&apos;s hidden until they look.</Text>
          <TextInput
            value={reason ?? ""}
            onChangeText={setReason}
            maxLength={REPORT_REASON_MAX}
            multiline
            autoFocus
            accessibilityLabel="Reason"
            testID="guess-deck-report-reason"
            style={[styles.input, styles.multi, { color: t.text, backgroundColor: t.card, borderColor: t.border }]}
          />
          <ActionButton title="Send report" tone="danger" onPress={sendReport} disabled={!tidy(reason ?? "")} testID="guess-deck-report-send" />
        </View>
      </Sheet>
    </Screen>
  );
};

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  page: { gap: 12, paddingBottom: 24 },
  list: { gap: 8 },
  words: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  word: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1, minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  wordText: { fontSize: 15, fontWeight: "600" },
  input: { minHeight: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 },
  multi: { minHeight: 88, textAlignVertical: "top" },
  action: { minHeight: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  actionText: { fontFamily: fonts.display, fontSize: 15.5 },
  reasons: { gap: 6, padding: 14, borderRadius: 16, borderWidth: 1 },
});
