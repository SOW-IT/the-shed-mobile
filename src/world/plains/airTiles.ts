export const AIR_TILE = 512;

export const airTiles = (width: number, height: number) => {
  const across = Math.ceil(width / AIR_TILE);
  const down = Math.ceil(height / AIR_TILE);
  return Array.from({ length: across * down }, (_, n) => ({ left: (n % across) * AIR_TILE, top: Math.floor(n / across) * AIR_TILE }));
};
