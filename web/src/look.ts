// What a look has to bring, and which looks there are. docs/LOOKS.md tells how to write one.
//
// The game around it, the same for all, decides what happens, what is selected and what the camera sees. A look draws the board,
// makes the sounds, paints the pictures of the gems and styles the page. Nothing here speaks of how: no materials, no
// renderer. A look's own modules may only import the modules that `web/check-looks.mjs` lists.
import { recall } from './dom'
import type { Sim } from './sim'
import type { Coverage, RouteMarks, View } from './view'

/** What a look is given to start with. The simulation is only read, never commanded. */
export interface Stage { canvas: HTMLCanvasElement; sim: Sim; view: View }

export interface Look {
  framing: Framing
  picture: Picture
  moments: Moments
  sound: Sound
  /** The picture of a gem or slate for the page, as markup: one element with the class `icon`. */
  icon(kind: number): string
  /** The same of a rock. */
  rockIcon: string
  /** Seconds from a combine to its flash, and from a special to it. The page's words and the sounds wait for it. */
  flash: { combine: number; special: number }
  /** Adds what CSS alone can't to a part of the page, each time it has been drawn. The part has `data-kind` if it is about one kind. */
  dress?(part: Part, element: HTMLElement): void
}
export type Part = 'card' | 'panel' | 'recipe' | 'next' | 'report' | 'end' | 'start'

// ---------- Picture ----------

/** Pixels that the page covers at each side of the window. */
export interface Insets { left: number; top: number; right: number; bottom: number }
/** How the camera stands. `fov` in degrees, `tilt` its angle above the floor in radians, `rim` the tiles round the board that must be in view too. */
export interface Framing { fov: number; tilt: number; rim: number; insets(width: number, height: number): Insets }

/** What the player has set. `detail` is 1 or less, for how many sparks there may be. `numbers`: the damage of critical hits. `coins`: gold as it comes in. */
export interface Settings { detail: number; shake: boolean; numbers: boolean; coins: boolean }

/** The board on the canvas. All that is shown but doesn't happen, such as the selection, is plain state in `View`, to be read in each `draw`. */
export interface Picture {
  /** The window, and how many pixels to draw for each of it. */
  size(width: number, height: number, ratio: number): void
  set(settings: Settings): void
  /** Gets everything ready that would stall the first time it is drawn, icons too. The page appears after this. */
  warm(): Promise<void>
  /** Forgets the last run. */
  reset(): void
  /** What stands or lies on the board has changed: `view.pieces`, `view.slates`. */
  showBoard(): void
  /** What is to be seen of the route has changed. */
  showRoute(route: RouteMarks): void
  /** The route by the damage it gets, or nothing to end that. */
  showCoverage(coverage: Coverage | undefined): void
  /** Draws one frame with `view.camera`, which already stands where it should. `alpha` is how far between the last two ticks it is, `dt` the seconds since the last. */
  draw(sim: Sim, alpha: number, dt: number): void
  /** Calls `frame` for each frame of the screen, or with null no longer. */
  loop(frame: ((now: number) => void) | null): void
  /** A small shake outside of any moment: 0.06 for a refusal, 0.3 to show what the setting does. */
  jolt(force: number): void
  /** How high above the ground a creature of a look is hit, in tiles. It is pointed at there. */
  creatureHeight(look: number): number
}

// ---------- Moments ----------

/** What belongs to all moments of one call, known before the first of them. */
export interface Batch {
  /** More than can be shown one by one, as at high speed. */
  crowded: boolean
  /** Anchors of the gems that go into what is being made, without the one that stays. */
  parts: readonly number[]
  /** Seconds until the flash of what is being made, or 0. Until then rocks shouldn't fall. */
  wait: number
}

/** A critical hit. */
export interface Crit {
  /** Of the gem or slate that dealt it, which stands at `from`. */
  kind: number
  from: number
  x: number
  y: number
  damage: number
  /** The creature. */
  id: number
  kill: boolean
  /** How big it is among those of late, 0 to 1, and the same in three steps. */
  force: number
  size: number
}
/** How big a critical hit is, from its force. */
export const Size = { Small: 0, Middle: 1, Huge: 2 } as const
export const sizeOf = (force: number): number => (force >= 0.55 ? Size.Huge : force >= 0.2 ? Size.Middle : Size.Small)

/**
 * What happens, one call each and in its order, for picture and sound together. The board in `view` is still the one from before, so
 * that what goes into something can be seen going. Places x, y are in tiles, `anchor` is the cell of a gem, rock or slate, `kind`
 * its number in `KIND_LOOKS`, `id` a creature's number, `look` its place in `CREATURES`.
 */
export interface Moments {
  begin(batch: Batch): void
  end(): void

  placed(kind: number, x: number, y: number, anchor: number): void
  kept(kind: number, x: number, y: number, anchor: number): void
  downgraded(kind: number, x: number, y: number, anchor: number): void
  combined(kind: number, x: number, y: number, anchor: number): void
  specialMade(kind: number, x: number, y: number, anchor: number): void
  /** The Stone of God, the moment of a run. */
  stoneMade(kind: number, x: number, y: number, anchor: number): void
  /** A drafted gem turns to rock, or one that was used up. */
  rocked(x: number, y: number, anchor: number): void
  cleared(x: number, y: number): void
  upgraded(kind: number, x: number, y: number, anchor: number): void
  /** A placed gem came true as the one wished for; `dealt` is what it would have been. */
  lucky(kind: number, dealt: number, x: number, y: number, anchor: number): void
  /** A lucky gem was picked and paid. */
  wished(kind: number): void
  chancesRaised(): void
  /** A slate at `anchor`, made of what is at `from`: gems, or a slate that lies there. */
  slateMade(kind: number, x: number, y: number, from: number, anchor: number): void
  /** A slate is used up. */
  slateTaken(kind: number, anchor: number): void
  slateMoved(kind: number, x: number, y: number, from: number, anchor: number): void

  waveStarted(wave: number): void
  finaleStarted(): void
  spawned(look: number): void
  /** A tower attacks. What flies is in `sim.shots`. */
  fired(kind: number, x: number, y: number, anchor: number): void
  hit(kind: number, x: number, y: number, id: number): void
  crit(crit: Crit): void
  /** After all others of the call the biggest critical hit among them, to be heard once. */
  critHeard(size: number, kill: boolean, x: number): void
  /** Lightning from a gem, or on from the creature it struck. */
  beam(kind: number, x: number, y: number, x2: number, y2: number): void
  nova(kind: number, x: number, y: number, radius: number): void
  /** A slate casts `sim.spells[spell]` towards x2, y2. */
  cast(kind: number, spell: number, x: number, y: number, x2: number, y2: number, anchor: number): void
  /** A creature that a slate had marked blows up. */
  blast(kind: number, x: number, y: number, radius: number): void
  stunned(x: number, y: number): void
  /** Taken off the ground. */
  lifted(kind: number, x: number, y: number): void
  /** `gold` is 0 for a boss. `streak` counts the kills before it in quick succession. */
  died(look: number, x: number, y: number, id: number, gold: number, streak: number): void
  goldFound(x: number, y: number, gold: number, anchor: number): void
  levelled(kind: number, x: number, y: number): void
  /** A creature took lives, at the end or at a waystone. */
  leaked(x: number, y: number): void
  waveEnded(): void
  scored(): void
  lost(): void
}

// ---------- Sound ----------

/** What the player can turn up and down. The sounds of the page itself go with the effects. */
export type Volume = 'music' | 'effects'

/** What the game is like now, for the music. */
export interface Mood {
  theme: 'calm' | 'wave' | 'boss' | 'finale' | 'won' | 'lost'
  /** How much is going on in a wave, 0 to 1. */
  intensity: number
  /** Few lives left, 0 to 1. */
  danger: number
  paused: boolean
  seed: number
}

export interface Sound {
  /** Called once, with the first input that lets the page make sound. `muted` and `volumes` are the player's. */
  open(context: AudioContext, muted: boolean, volumes: Readonly<Record<Volume, number>>): Desk
}

/** Where all sound goes through. For effects in `Moments` use `heard` in audio.ts, which holds them back until the browser allows them. */
export interface Desk {
  /** The sounds of the page itself. `begin`: a run begins or goes on. */
  page: { hover(): void; click(): void; refuse(): void; begin(): void }
  mute(on: boolean): void
  volume(which: Volume, value: number): void
  /** Ten times a second, or without a mood when there should be no music. */
  music(mood: Mood | undefined): void
  /** How near the camera is to the battle, 0 to 1. */
  closeness(value: number): void
}

// ---------- The looks there are ----------

export interface LookEntry { id: string; name: string; about: string; load(): Promise<{ open(stage: Stage): Promise<Look> }> }

/** The first is the one that the game has until another is chosen. */
export const LOOKS: readonly [LookEntry, ...LookEntry[]] = [
  { id: 'jeweller', name: 'Jeweller', about: 'Cut stones in gold, on a workbench', load: () => import('./looks/jeweller/index') },
  { id: 'nexus', name: 'Nexus', about: 'Living crystals in a temple of basalt', load: () => import('./looks/nexus/index') },
  { id: 'classic', name: 'Classic', about: 'Glowing gems on dark slate', load: () => import('./looks/classic/index') },
  // Boxes and circles, which show that a look can be written against this file alone.
  ...(import.meta.env.DEV ? [{ id: 'plain', name: 'Plain', about: 'Boxes, for trying things out', load: () => import('./looks/plain/index') }] : []),
]

/** `?look=` goes before the setting. */
const asked = new URLSearchParams(location.search).get('look') ?? recall('look', '')
export let chosen: LookEntry = LOOKS.find(({ id }) => id === asked) ?? LOOKS[0]

async function load(): ReturnType<LookEntry['load']> {
  document.body.dataset.look = chosen.id
  try { return await chosen.load() } catch (error) {
    if (chosen === LOOKS[0]) throw error
    console.warn(`the look ${chosen.name} is missing`, error)
    chosen = LOOKS[0]
    return load()
  }
}
/** The code of the chosen look. It begins to load with this module, beside the rest of the game. */
export const loading = load()
