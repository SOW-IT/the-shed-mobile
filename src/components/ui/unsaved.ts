const comparable = (value: unknown): unknown => {
  if (typeof value === "string") return value.trim() || null;
  if (Array.isArray(value)) return value.map(comparable);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, held]) => [key, comparable(held)] as const)
        .filter(([, held]) => held !== null)
        .sort(([a], [b]) => (a < b ? -1 : 1))
    );
  }
  return value ?? null;
};

export const isUnsaved = <Form>(now: Form, opened: Form): boolean =>
  JSON.stringify(comparable(now)) !== JSON.stringify(comparable(opened));

export const discardQuestion = () => {
  let held: { goBack: (() => void) | null } | null = null;
  return {
    ask: (goBack: (() => void) | null) => {
      held = { goBack };
    },
    keep: () => {
      held = null;
    },
    discard: (close: () => void, { nested }: { nested: boolean }) => {
      const answered = held;
      held = null;
      if (!answered) return;
      close();
      if (!nested) answered.goBack?.();
    },
  };
};
