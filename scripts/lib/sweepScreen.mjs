const SECOND_TRIES_A_RUN = 3;

export const screenOpener = (secondTries = SECOND_TRIES_A_RUN) => {
  let left = secondTries;
  return async ({ open, settled }) => {
    await open();
    const first = await settled();
    if (first.settled || left === 0) return { ...first, tries: 1, firstTry: null };
    left -= 1;
    await open();
    return { ...(await settled()), tries: 2, firstTry: first.why };
  };
};
