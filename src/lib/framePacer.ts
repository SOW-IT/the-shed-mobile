type Frame = (at: number) => void;

export const newFramePacer = (askScreen: (flush: () => void) => void, clock = () => performance.now()) => {
  let lastId = 0;
  let asked = false;
  let waiting = new Map<number, Frame>();
  let due = new Map<number, Frame>();
  const ask = () => {
    asked = true;
    askScreen(flush);
  };
  const flush = () => {
    asked = false;
    if (waiting.size === 0) return;
    due = waiting;
    waiting = new Map();
    ask();
    const at = clock();
    const thrown: unknown[] = [];
    for (const [id, run] of due) {
      if (!due.delete(id)) continue;
      try {
        run(at);
      } catch (error) {
        thrown.push(error);
      }
    }
    if (thrown.length > 0) throw thrown[0];
  };
  return {
    next: (run: Frame) => {
      lastId += 1;
      waiting.set(lastId, run);
      if (!asked) ask();
      return lastId;
    },
    drop: (id: number) => {
      waiting.delete(id);
      due.delete(id);
    },
  };
};
