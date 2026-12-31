// How each kind attacks: what flies, and what it does where it hits.

/** How the hits of each shape look, in the order of `KindLook.shape`. `shot` is a look in effects.ts, `lob` how high it is thrown. */
export interface Attack { shot: number; hit: 'spark' | 'splash' | 'glint' | 'venom' | 'ripple' | 'fire' | 'frost' | 'shock'; size: number; trail: number; lob: number }
const NEEDLE: Attack = { shot: 0, hit: 'spark', size: 0.34, trail: 1.9, lob: 0 }
const DROP: Attack = { shot: 1, hit: 'splash', size: 0.2, trail: 0.6, lob: 0 }
const GLINT: Attack = { shot: 2, hit: 'glint', size: 0.34, trail: 1.2, lob: 0 }
const VENOM: Attack = { shot: 3, hit: 'venom', size: 0.28, trail: 0.7, lob: 0.35 }
const ORB: Attack = { shot: 4, hit: 'ripple', size: 0.34, trail: 0.7, lob: 0 }
const FIRE: Attack = { shot: 5, hit: 'fire', size: 0.36, trail: 1.0, lob: 1 }
const FROST: Attack = { shot: 6, hit: 'frost', size: 0.32, trail: 0.95, lob: 0 }
/** Strikes at once, as lightning. */
const SHOCK: Attack = { shot: 0, hit: 'shock', size: 0.3, trail: 1, lob: 0 }
export const ATTACKS: readonly Attack[] = [
  NEEDLE, DROP, GLINT, VENOM, ORB, FIRE, FROST, SHOCK,
  // Malachite, Silver, Star Ruby, Jade, Red Crystal, Blood Stone, Black Opal, Dark Emerald, Gold, Pink Diamond, Uranium, Yellow Sapphire, Tourmaline, Stone of God
  VENOM, { ...FROST, lob: 0.5 }, FIRE, { ...DROP, hit: 'venom', size: 0.24 }, NEEDLE, FIRE, { ...ORB, size: 0.42 }, { ...VENOM, size: 0.36 },
  { ...NEEDLE, size: 0.42 }, { ...GLINT, size: 0.46 }, SHOCK, { ...ORB, hit: 'frost', size: 0.42, lob: 0.6 }, { ...NEEDLE, hit: 'splash', size: 0.36, trail: 1.2 },
  { ...GLINT, size: 0.5, trail: 2.2 },
  // Hold, Air, Ancient, Opal Vein, Slow, Wraith, Spell, Poison, Elder, Damage, Range, Viper
  GLINT, NEEDLE, GLINT, ORB, FROST, { ...NEEDLE, hit: 'splash' }, DROP, VENOM, ORB, GLINT, { ...NEEDLE, hit: 'splash' }, VENOM,
]
