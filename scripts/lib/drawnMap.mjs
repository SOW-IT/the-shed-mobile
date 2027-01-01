export const kindsOf = (drawing) => [...drawing.blocks, ...drawing.ovals.filter((o) => o.kind !== "snow"), ...(drawing.curves ?? []), ...(drawing.outline ? [drawing.outline] : [])].map((shape) => shape.kind);

export const outlineFirst = (blocks, kinds) => blocks.map((block, i) => ({ block, kind: kinds[i] })).sort((a, b) => Number(b.block.shape === "outline") - Number(a.block.shape === "outline"));

export const layoutOf = (drawing, drawnLayout) =>
  drawnLayout({
    round: 1,
    w: drawing.w,
    d: drawing.d,
    boxes: drawing.blocks.map((b) => [b.x, b.z, b.w, b.d]),
    ovals: drawing.ovals.filter((o) => o.kind !== "snow").map((o) => [o.x, o.z, o.rx, o.rz]),
    curves: (drawing.curves ?? []).map((curve) => curve.points),
    outline: drawing.outline?.points,
  });

export const isCurvedDrawing = (drawing) => drawing.outline !== undefined || (drawing.curves ?? []).length > 0;
