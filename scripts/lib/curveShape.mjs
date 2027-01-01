export function curveShape() {
  const isCurve = (block) => block.shape === "curve" || block.shape === "outline";

  const within = (points, x, z) => {
    let odd = false;
    for (const [i, a] of points.entries()) {
      const b = points[(i + 1) % points.length];
      if (a.z > z !== b.z > z && x < a.x + ((z - a.z) / (b.z - a.z)) * (b.x - a.x)) odd = !odd;
    }
    return odd;
  };

  const gapTo = (points, x, z) =>
    points.reduce((least, a, i) => {
      const b = points[(i + 1) % points.length];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      return Math.min(least, Math.hypot(a.x + t * dx - x, a.z + t * dz - z));
    }, Infinity);

  const inside = (block, x, z, pad = 0) => within(block.points, x, z) === (block.shape === "curve") || (pad > 0 && gapTo(block.points, x, z) < pad);

  const path = (block, px, py, past = 0) => {
    const at = (x, z) => `${px(x).toFixed(2)} ${py(z).toFixed(2)}`;
    const loop = (points) => {
      const between = points.map((a, i) => {
        const b = points[(i + 1) % points.length];
        return at((a.x + b.x) / 2, (a.z + b.z) / 2);
      });
      return `M${between.at(-1)}${points.map((p, i) => `Q${at(p.x, p.z)} ${between[i]}`).join("")}Z`;
    };
    if (block.shape === "curve") return loop(block.points);
    const [left, right, back, front] = [block.minX - past, block.maxX + past, block.minZ - past, block.maxZ + past];
    const held = [...block.points].reverse().map(({ x, z }) => ({ x: Math.min(right, Math.max(left, x)), z: Math.min(front, Math.max(back, z)) }));
    return `M${at(left, back)}L${at(right, back)}L${at(right, front)}L${at(left, front)}Z${loop(held)}`;
  };

  return { isCurve, inside, path };
}

const { isCurve, path } = curveShape();

let clips = 0;
export const clippedTo = (block, px, py, svg, stroke = "") => {
  if (!isCurve(block)) return svg;
  const d = path(block, px, py);
  const id = `curve${clips++}`;
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${svg}</g>${stroke && `<path d="${d}" fill="none" ${stroke}/>`}`;
};
