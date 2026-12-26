const SECOND_TRIES_A_RUN = 3;

export const screenOpener = (secondTries = SECOND_TRIES_A_RUN) => {
  let left = secondTries;
  return async ({ open, settled }) => {
    await open();
    if (await settled()) return { settled: true, tries: 1 };
    if (left === 0) return { settled: false, tries: 1 };
    left -= 1;
    await open();
    return { settled: await settled(), tries: 2 };
  };
};
