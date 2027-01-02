const SECOND_LOOKS = 6;

const WHY_CHARS = 220;
const clip = (text) => (text.length > WHY_CHARS ? `${text.slice(0, WHY_CHARS)}…` : text);

const whyBroken = ({ errors = [], unexpectedConsole = [], tapTargets, text = "" }) => {
  const small = tapTargets?.failing?.length ?? 0;
  const why = errors[0] ?? unexpectedConsole[0] ?? (small > 0 ? `${small} tap target(s) too small` : `it shows "${text.trim().slice(0, 80)}"`);
  return clip(why.replace(/\s+/g, " "));
};

export const brokenLine = (result) => `${result.role} ${result.route}: ${whyBroken(result)}`;

export const flakyScreens = (results) => results.filter((result) => result.firstLook && !result.bad);

export const secondLook = async (results, { passes, open, keep }) => {
  const broken = results.filter((result) => result.bad);
  const again = passes
    .map(({ role, routes }) => ({ role, routes: routes.filter(({ route }) => broken.some((result) => result.role === role[0] && result.route === route)) }))
    .filter(({ routes }) => routes.length > 0);
  const reopened = again.reduce((sum, { routes }) => sum + routes.length, 0);
  if (reopened === 0 || reopened !== broken.length || reopened > SECOND_LOOKS) return results;
  broken.forEach(keep);
  const second = await open(again);
  return results.map((result) => {
    if (!result.bad) return result;
    const next = second.find(({ role, route }) => role === result.role && route === result.route);
    const { errors, consoleErrors, unexpectedConsole, tapTargets, text } = result;
    return next ? { ...next, firstLook: { errors, consoleErrors, unexpectedConsole, tapTargets, text } } : result;
  });
};
