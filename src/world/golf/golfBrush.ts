export type Pt = { x: number; y: number };

export type Brush = {
  shape: (points: readonly Pt[], fill: string) => void;
  oval: (x: number, y: number, rx: number, ry: number, fill: string, alpha?: number) => void;
  ring: (x: number, y: number, rx: number, ry: number, width: number, colour: string, alpha?: number) => void;
  line: (points: readonly Pt[], width: number, colour: string, alpha?: number) => void;
  shapes: (areas: readonly (readonly Pt[])[], fill: string, more?: readonly (readonly Pt[])[]) => void;
  within: (areas: readonly (readonly Pt[])[], draw: () => void) => void;
  faded: (alpha: number, draw: () => void) => void;
  squashed: (at: Pt, turn: number, along: number, across: number, draw: () => void) => void;
  kept: (owner: object, draw: () => void) => void;
};
