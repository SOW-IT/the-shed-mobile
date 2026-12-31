import { useEffect, useEffectEvent, useRef, useState } from "react";
import { errorMessage } from "@/components/ui";
import { useRestartHold } from "@/hooks/useRestartHold";
import { withRestartHeld } from "@/lib/restartHold";
import { saveInTurn } from "@/lib/saveInTurn";

const SAVE_AFTER_MS = 1000;

type Note = { text: string; shared: boolean };

const same = (a: Note, b: Note) => a.text.trim() === b.text.trim() && a.shared === b.shared;

export const useSavedNote = (stored: Note, save: (note: Note) => Promise<unknown>) => {
  const [draft, setDraft] = useState(stored);
  const [unsent, setUnsent] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const [saver] = useState(() =>
    saveInTurn(save, (now, problem) => {
      setState(now);
      if (now !== "saving") setError(now === "failed" ? errorMessage(problem) : null);
      if (now === "saved") setUnsent(false);
    })
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useRestartHold(unsent);

  const send = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    void withRestartHeld(saver.send);
  };
  const sendLast = useEffectEvent(send);
  useEffect(() => () => sendLast(), []);

  const change = (next: Note, atOnce = false) => {
    setDraft(next);
    setUnsent(true);
    saver.queue(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(send, atOnce ? 0 : SAVE_AFTER_MS);
  };
  return { note: unsent || same(draft, stored) ? draft : stored, state, error, change, saveNow: send };
};
