/**
 * A damage number as it floats over a hit (docs/plains/plans/skills-layer3.md, round 3 Q3): in full with a comma up to
 * 9,999 ("9,690"), then in thousands with one decimal ("12.4K"), with none from 100K ("640K"), and in millions from
 * 1M ("1.2M"). A number that rounds up to the next step takes that step's form: 99,960 is "100K", not "100.0K".
 */
const THOUSAND = 1_000;
const MILLION = 1_000_000;
const SHORT_FROM = 10_000;
const tenths = (n: number) => Math.round(n * 10) / 10;
const withCommas = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export const damageNumber = (damage: number) => {
  const n = Math.round(damage);
  if (n < SHORT_FROM) return withCommas(n);
  if (tenths(n / THOUSAND) < 100) return `${tenths(n / THOUSAND).toFixed(1)}K`;
  if (Math.round(n / THOUSAND) < THOUSAND) return `${Math.round(n / THOUSAND)}K`;
  return `${tenths(n / MILLION).toFixed(1)}M`;
};
