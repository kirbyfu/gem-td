// What moments sound like. What they look like is in feel.ts.
import { fireVoice, KIND_LOOKS } from '../../content'
import type { Moments, Stage } from '../../look'
import { Shape } from '../../sim'
import { RUBY } from './audio-effects'
import { play } from './sound'

const BOSS = 6

export function hearOf({ sim, view }: Stage): Partial<Moments> {
  const pan = (x: number): number => view.ear(x)
  const look = (kind: number) => KIND_LOOKS[kind]!
  let rocks = 0
  let wait = 0

  return {
    begin(batch) { [rocks, wait] = [0, batch.wait] },
    // Rocks are heard together, when they fall.
    end() { if (rocks > 0) play.rocks(rocks, wait) },
    rocked() { rocks++ },

    placed(kind, x) { play.place(look(kind).step, look(kind).voice, pan(x)) },
    kept(kind) { play.keep(look(kind).step) },
    downgraded() { play.downgrade() },
    combined(kind) { play.combine(look(kind).step) },
    specialMade() { play.special() },
    stoneMade() { play.divine() },
    cleared() { play.clear() },
    upgraded() { play.upgrade() },
    lucky(kind, _dealt, x) { play.lucky(look(kind).voice, pan(x)) },
    wished(kind) { play.place(look(kind).step, look(kind).voice, 0) },
    chancesRaised() { play.chances() },
    slateMade(kind, x) {
      // One made from other slates is a special in all but name.
      if (look(kind).step === 1) play.special()
      else play.combine(2)
      play.slate(pan(x))
    },
    slateMoved(_kind, x) { play.slate(pan(x)) },

    waveStarted(wave) {
      // The finale has a sound of its own.
      const { boss, look: creature } = sim.wave(wave)
      if (creature <= BOSS) play[boss ? 'boss' : 'wave']()
    },
    finaleStarted() { play.finale() },
    fired(kind, x) { play.fire(fireVoice(kind), look(kind).step, pan(x)) },
    hit(kind, x) { play.hit(sim.kinds[kind]!.splash > 0 ? RUBY : look(kind).voice, pan(x)) },
    critHeard(size, kill, x) { play.crit(size, kill, pan(x)) },
    beam(kind, x) { if (sim.kinds[kind]!.chainStarts > 0) play.storm(look(kind).shape, pan(x)) },
    nova(kind, x) { play.storm(look(kind).shape, pan(x)) },
    cast(_kind, spell, x) {
      const { shape } = sim.spells[spell]!
      if (shape === Shape.One) play.stun(pan(x))
      else if (shape === Shape.Around) play.hit(RUBY, pan(x))
      else play.storm(RUBY, pan(x))
    },
    blast(_kind, x) { play.hit(RUBY, pan(x)) },
    stunned(x) { play.stun(pan(x)) },
    lifted(kind, x) { play.storm(look(kind).shape, pan(x)) },
    died(creature, x, _y, _id, _gold, streak) { play.death(Number(creature >= BOSS), streak, pan(x)) },
    goldFound() { play.gold() },
    levelled() { play.level() },
    leaked() { play.leak() },
    waveEnded() { play.waveEnd() },
    scored() { play.scored() },
    lost() { play.lost() },
  }
}
