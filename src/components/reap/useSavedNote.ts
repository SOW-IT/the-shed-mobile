import { useEffect, useEffectEvent, useRef, useState } from "react";
import { errorMessage } from "@/components/ui";
import { useRestartHold } from "@/hooks/useRestartHold";

const SAVE_AFTER_MS = 1000;

type Note = { text: string; shared: boolean };

const same = (a: Note, b: Note) => a.text.trim() === b.text.trim() && a.shared === b.shared;

export const useSavedNote = (stored: Note, save: (note: Note) => Promise<unknown>) => {
  const [draft, setDraft] = useState(stored);
  const [unsent, setUnsent] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waiting = useRef<Note | null>(null);
  const note = unsent || same(draft, stored) ? draft : stored;
  useRestartHold(unsent);

  const send = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = waiting.current;
    if (!next) return;
    waiting.current = null;
    setState("saving");
    try {
      await save(next);
      setState("saved");
      setError(null);
      if (waiting.current === null) setUnsent(false);
    } catch (e) {
      waiting.current ??= next;
      setState("failed");
      setError(errorMessage(e));
    }
  };
  const sendLast = useEffectEvent(() => void send());
  useEffect(() => () => sendLast(), []);

  const change = (next: Note, atOnce = false) => {
    setDraft(next);
    setUnsent(true);
    waiting.current = next;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void send(), atOnce ? 0 : SAVE_AFTER_MS);
  };
  return { note, state, error, change, saveNow: () => void send() };
};
