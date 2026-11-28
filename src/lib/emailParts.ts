/**
 * "a.b@sow.org.au" → "a.b" and "@sow.org.au", so a narrow label can break an
 * email at the @ instead of mid-word. Null when the text isn't one address.
 */
export const splitEmail = (text: string): { local: string; domain: string } | null => {
  const at = text.lastIndexOf("@");
  if (at <= 0 || at === text.length - 1 || /\s/.test(text)) return null;
  return { local: text.slice(0, at), domain: text.slice(at) };
};
