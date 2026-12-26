type Spot = { x: number; z: number };

const gapTo = (p: Spot, a: Spot, b: Spot) => {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
};

/** Where the lines through a-b and c-d cross; null when they run side by side. */
const crossing = (a: Spot, b: Spot, c: Spot, d: Spot): Spot | null => {
  const turn = (b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x);
  if (Math.abs(turn) < 1e-9) return null;
  const t = ((c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x)) / turn;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
};

const CAP_STEPS = 6;
export const roundEnds = (path: readonly Spot[], radius: number): Spot[][] => {
  const last = path.length - 1;
  return ([[0, 1, -1], [last, last - 1, 1]] as const).map(([end, inner, along]) => {
    const [p, q] = [path[end], path[inner]];
    const long = Math.hypot(p.x - q.x, p.z - q.z) || 1;
    const out = { x: ((p.x - q.x) * radius) / long, z: ((p.z - q.z) * radius) / long };
    const left = { x: along * out.z, z: -along * out.x };
    return Array.from({ length: CAP_STEPS + 1 }, (_, i) => {
      const turned = (Math.PI * i) / CAP_STEPS;
      return { x: p.x + left.x * Math.cos(turned) + out.x * Math.sin(turned), z: p.z + left.z * Math.cos(turned) + out.z * Math.sin(turned) };
    });
  });
};

/** An edge point this much nearer the middle line than the band is wide has folded over inside a bend. */
const FOLDED = 0.97;

/**
 * Both edges of a band `radius` either side of a line on the ground, a point for each of the line's own. Inside a bend
 * tighter than the band is wide an edge folds over itself: the points in the fold all move to where it crosses.
 */
export const bandEdges = (path: readonly Spot[], radius: number): Spot[][] =>
  [1, -1].map((side) => {
    const edge = path.map((p, i) => {
      const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
      const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { x: p.x + (side * (b.z - a.z) * radius) / long, z: p.z - (side * (b.x - a.x) * radius) / long };
    });
    const folded = edge.map((p) => path.slice(1).some((end, i) => gapTo(p, path[i], end) < radius * FOLDED));
    return edge.map((p, i) => {
      if (!folded[i]) return p;
      const before = folded.lastIndexOf(false, i);
      const after = folded.indexOf(false, i);
      if (before < 0 || after < 0) return edge[Math.max(before, after, 0)];
      return crossing(edge[before], edge[before + 1], edge[after - 1], edge[after]) ?? edge[before];
    });
  });
