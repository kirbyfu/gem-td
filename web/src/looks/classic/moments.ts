// What happens, as sound and motion: which sound goes with what feel.ts shows.
import { fireVoice, KIND_LOOKS } from '../../content'
import { crit } from './crits'
import * as feel from './feel'
import type { Moments } from '../../look'
import { worldX, worldZ } from '../../places'
import { Shape } from '../../sim'
import { play } from './sound'
import { picture, sim, view } from './stage'

const BOSS = 6
/** The gem type whose hits sound like a burst: the ruby. */
const BURST = 5
const pan = (x: number): number => view.ear(x)

let rocks = 0
let wait = 0

export const moments: Moments = {
  begin(batch) {
    rocks = 0
    wait = batch.wait
    feel.begin(batch)
  },
  // Rocks are heard together, when they fall.
  end() { if (rocks > 0) play.rocks(rocks, wait) },

  placed(kind, x, y, anchor) {
    play.place(KIND_LOOKS[kind]!.step, KIND_LOOKS[kind]!.voice, pan(x))
    feel.placed(kind, x, y, anchor)
  },
  kept(kind, x, y, anchor) {
    play.keep(KIND_LOOKS[kind]!.step)
    feel.kept(kind, x, y, anchor)
  },
  downgraded(kind, x, y, anchor) {
    play.downgrade()
    feel.kept(kind, x, y, anchor)
  },
  combined(kind, x, y, anchor) {
    play.combine(KIND_LOOKS[kind]!.step)
    feel.combined(kind, x, y, anchor)
  },
  specialMade(kind, x, y, anchor) {
    play.special()
    feel.specialMade(kind, x, y, anchor)
  },
  stoneMade(kind, x, y, anchor) {
    play.divine()
    feel.stoneMade(kind, x, y, anchor)
  },
  rocked(x, y, anchor) {
    rocks++
    feel.rocked(x, y, anchor)
  },
  cleared(x, y) {
    play.clear()
    feel.cleared(x, y)
  },
  upgraded(kind, x, y, anchor) {
    play.upgrade()
    feel.upgraded(kind, x, y, anchor)
  },
  lucky(kind, dealt, x, y, anchor) {
    play.lucky(KIND_LOOKS[kind]!.voice, pan(x))
    feel.lucky(kind, dealt, x, y, anchor)
  },
  wished(kind) { play.place(KIND_LOOKS[kind]!.step, KIND_LOOKS[kind]!.voice, 0) },
  chancesRaised() { play.chances() },
  slateMade(kind, x, y, from, anchor) {
    if (KIND_LOOKS[kind]!.step === 1) play.special()
    else play.combine(2)
    feel.slateMade(kind, x, y, from, anchor)
  },
  slateTaken: feel.slateTaken,
  slateMoved(kind, x, y, from, anchor) {
    play.place(3, KIND_LOOKS[kind]!.voice, pan(x))
    feel.slateMoved(kind, x, y, from, anchor)
    picture.numbers.follow(from, anchor, worldX(x), worldZ(y))
  },

  waveStarted(wave) {
    feel.waveStarted(wave)
    // The finale has a sound of its own.
    const { boss, look } = sim.wave(wave)
    if (look <= BOSS) play[boss ? 'boss' : 'wave']()
  },
  finaleStarted() { play.finale() },
  spawned: feel.spawned,
  fired(kind, x, y, anchor) {
    play.fire(fireVoice(kind), KIND_LOOKS[kind]!.step, pan(x))
    feel.fired(kind, x, y, anchor)
  },
  hit(kind, x, y, id) {
    play.hit(sim.kinds[kind]!.splash > 0 ? BURST : KIND_LOOKS[kind]!.voice, pan(x))
    feel.hit(kind, x, y, id)
  },
  crit,
  critHeard(size, kill, x) { play.crit(size, kill, pan(x)) },
  beam(kind, x, y, x2, y2) {
    if (feel.beam(kind, x, y, x2, y2) && sim.kinds[kind]!.chainStarts > 0) play.storm(KIND_LOOKS[kind]!.shape, pan(x))
  },
  nova(kind, x, y, radius) {
    play.storm(KIND_LOOKS[kind]!.shape, pan(x))
    feel.nova(kind, x, y, radius)
  },
  cast(kind, spell, x, y, x2, y2, anchor) {
    const { shape } = sim.spells[spell]!
    if (shape === Shape.One) play.stun(pan(x))
    else if (shape === Shape.Around) play.hit(BURST, pan(x))
    else play.storm(BURST, pan(x))
    feel.cast(kind, spell, x, y, x2, y2, anchor)
  },
  blast(kind, x, y, radius) {
    play.hit(BURST, pan(x))
    feel.blast(kind, x, y, radius)
  },
  stunned(x, y) {
    play.stun(pan(x))
    feel.stunned(x, y)
  },
  lifted(kind, x, y) {
    play.storm(KIND_LOOKS[kind]!.shape, pan(x))
    feel.lifted(kind, x, y)
  },
  died(look, x, y, id, gold, streak) {
    play.death(Number(look >= BOSS), streak, pan(x))
    feel.paid(look, x, y, gold, id)
    feel.died(look, x, y, id)
  },
  goldFound(x, y, gold, anchor) {
    play.gold()
    feel.goldFound(x, y, gold, anchor)
  },
  levelled(kind, x, y) {
    play.level()
    feel.levelled(kind, x, y)
  },
  leaked(x, y) {
    play.leak()
    feel.leaked(x, y)
  },
  waveEnded() { play.waveEnd() },
  scored() { play.scored() },
  lost() { play.lost() },
}
