/** A segment's words, with the counts drawn beside them. */
type Labelled = { label: string; badge?: string | number | null; messageBadge?: string | number | null };

export const SEGMENT_FONT = 13.5;
const LEAST = 10;
/** About how wide a letter of a bold label is, as a share of its font size. */
const LETTER = 0.6;
/** A count beside the label: the gap before it, its narrowest, its padding both sides, and about how wide a digit is. */
const BADGE_GAP = 5;
const BADGE_MIN = 18;
const BADGE_PAD = 10;
const BADGE_DIGIT = 7;

const badgeRoom = (badge: Labelled["badge"], badgeScale: number) =>
  badge ? BADGE_GAP + Math.max(BADGE_MIN, BADGE_PAD + String(badge).length * BADGE_DIGIT * badgeScale) : 0;

/**
 * One font size for every label in a row of equal segments, shrunk until the tightest fits ("Departments" on a phone
 * was cut). `room` is a segment's width less its padding. The phone's text size multiplies the size returned, so the
 * fit is made for the label as drawn, which never goes under 10.
 */
export const segmentFont = (segments: readonly Labelled[], room: number, fontScale = 1, badgeScale = fontScale) => {
  if (room <= 0) return SEGMENT_FONT;
  const scale = fontScale > 0 ? fontScale : 1;
  const drawn = segments.map(({ label, badge, messageBadge }) => {
    const left = room - badgeRoom(badge, badgeScale) - badgeRoom(messageBadge, badgeScale);
    return label ? left / (label.length * LETTER) : Infinity;
  });
  return Math.min(SEGMENT_FONT, Math.max(LEAST, Math.min(...drawn)) / scale);
};
