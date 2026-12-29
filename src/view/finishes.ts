/** How the surfaces of models without their own shader answer to light, by material name. */
export interface Finish {
  /** Sharpness and strength of the highlight. */
  gloss: number;
  shine: number;
  /** Reflection of the sky. */
  mirror: number;
  /** Own light, multiplied by the colour. */
  glow: number;
  /** Light passing through thin things. */
  through: number;
  /** Fresnel edge light. */
  rim: number;
  /** 1 = the highlight takes the colour of the surface. */
  metal: number;
}

const matte: Finish = { gloss: 12, shine: 0.08, mirror: 0, glow: 0, through: 0, rim: 0.3, metal: 0 };

export const FINISHES: Record<string, Finish> = {
  skin: { ...matte, gloss: 30, shine: 0.4, mirror: 0.06, through: 0.15, rim: 0.4 },
  cap: { ...matte, gloss: 20, shine: 0.25, glow: 0.55, through: 0.9, rim: 0.5 },
  petal: { ...matte, glow: 0.12, through: 0.9, rim: 0.45 },
  leaf: { ...matte, gloss: 16, shine: 0.1, through: 1, rim: 0.12 },
  cloth: { ...matte, through: 0.12, rim: 0.4 },
  claw: { ...matte, gloss: 40, shine: 0.6, mirror: 0.1 },
  tooth: { ...matte, gloss: 50, shine: 0.7, glow: 0.06 },
  mouth: { ...matte, rim: 0 },
  metal: { ...matte, gloss: 48, shine: 1.1, mirror: 0.5, metal: 0.85 },
  gold: { ...matte, gloss: 64, shine: 1.9, mirror: 0.75, glow: 0.05, metal: 1 },
  glass: { ...matte, gloss: 120, shine: 2.2, mirror: 0.8, glow: 0.18, rim: 0.7 },
  crystal: { ...matte, gloss: 90, shine: 1.7, mirror: 0.55, glow: 0.75, through: 0.8, rim: 0.9 },
  glow: { ...matte, glow: 2.6, rim: 0 },
  window: { ...matte, glow: 2.1, gloss: 60, shine: 0.3, rim: 0 },
  eye: { ...matte, gloss: 160, shine: 2.4, mirror: 0.5, glow: 0.1 },
  rock: { ...matte, gloss: 18, shine: 0.16 },
  stone: { ...matte, rim: 0.25 },
  plaster: { ...matte, rim: 0.2 },
  roof: { ...matte, rim: 0.35 },
  wood: { ...matte, gloss: 14, shine: 0.12 },
  bark: { ...matte, rim: 0.3 },
  merged: { ...matte, rim: 0.28 },
  // Snow that lies on twigs. It throws no shadow of its own: the twigs do.
  snowcap: { ...matte, gloss: 24, shine: 0.16, through: 0.35, rim: 0.2 },
};
