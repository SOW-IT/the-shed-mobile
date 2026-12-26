const TRIES = 2;

export const openUntilSettled = async ({ open, settled }) => {
  for (let tries = 1; tries <= TRIES; tries += 1) {
    await open();
    if (await settled()) return { settled: true, tries };
  }
  return { settled: false, tries: TRIES };
};
