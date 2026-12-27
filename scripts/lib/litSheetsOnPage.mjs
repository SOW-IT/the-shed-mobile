export const CELLS = ["sun-left", "sun-right", "dying", "sun-left", "sun-right"];

export const readLitSheets = () => {
  const matrixOf = (node) => {
    const { transform } = getComputedStyle(node);
    return new DOMMatrix(transform === "none" ? undefined : transform);
  };
  return [...document.querySelectorAll('[data-testid="plains-world"] img')].flatMap((image) => {
    const picture = decodeURIComponent(image.src);
    if (!/-body\b/.test(picture)) return [];
    const sheet = image.parentElement;
    const frame = sheet.parentElement;
    const cell = -matrixOf(sheet).e / (parseFloat(getComputedStyle(frame).width) * 1.125);
    return [{ frame, picture, cell: Math.round(cell), offCell: Math.abs(cell - Math.round(cell)), clipped: getComputedStyle(frame).overflowX === "hidden", mirrored: matrixOf(frame).a < 0 }];
  });
};
