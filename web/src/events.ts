// What the simulation says has happened, as sound and motion.
import * as THREE from 'three/webgpu'
import { COMBINE_FLASH, play, SPECIAL_FLASH } from './audio'
import { hearFrom, pan } from './audio-mood'
import { armourColors, faintColors, kindColors } from './view'
import { KIND_LOOKS, kindName } from './content'
import { $, make, retrigger, toast } from './dom'
import { game, on, sim, view } from './game'
import * as report from './report'
import { showEnd } from './screens'
import { Event, EVENT } from './sim'

const DUST = new THREE.Color('#8b93a5')
const HURT = new THREE.Color('#ff4a40')
const GOLD = new THREE.Color('#ffd45e')
const STUN = new THREE.Color('#ffe14d')
const CRIT = new THREE.Color('#fff6d8')

/** More events than this at once, as at high speed, get fewer sparks. */
const CROWD = 250
const BOSS = 6

let streak = 0
let streakUntil = 0
/** The armour colour of the creatures on the board, for sparks when they die. */
let armour = armourColors[7]!

function handleEvents(): void {
  const count = sim.takeEvents()
  const e = sim.events
  const thin = count > CROWD ? 0.4 : 1
  let rocks = 0
  /** Seconds until they fall: a combine first draws its gems together. */
  let settle = 0
  if (count > 0) hearFrom()
  for (let i = 0; i < count; i++) {
    const at = i * EVENT
    const event = e[at]!
    const a = e[at + 1]!
    const x = e[at + 2]!
    const y = e[at + 3]!
    const value = e[at + 6]!
    const b = e[at + 7]!
    switch (event) {
      case Event.Placed:
        game.drafted.push(b)
        play.place(KIND_LOOKS[a]!.step, KIND_LOOKS[a]!.voice, pan(x))
        view.drop(b)
        view.effects.ring(x, y, 0.4, 1.3 + KIND_LOOKS[a]!.step * 0.3, 0.35, kindColors[a]!)
        view.effects.burst(x, y, 0.1, DUST, 10, 2.2)
        break
      case Event.Kept:
      case Event.Combined:
      case Event.Downgraded: {
        const combined = event === Event.Combined
        const { step } = KIND_LOOKS[a]!
        if (combined) {
          play.combine(step)
          settle = COMBINE_FLASH
        }
        else if (event === Event.Kept) play.keep(step)
        else play.downgrade()
        view.drop(b)
        view.effects.ring(x, y, 0.4, combined ? 4 : 2.4, 0.7, kindColors[a]!)
        view.effects.burst(x, y, 0.6, kindColors[a]!, combined ? 46 : 20, 4)
        if (combined) {
          view.jolt(0.1)
          toast(`Combined into ${kindName(a)}`)
        }
        break
      }
      case Event.Rocked:
        rocks++
        report.usedUp(b)
        view.drop(b)
        view.effects.burst(x, y, 0.3, DUST, 8, 1.6)
        break
      case Event.SpecialMade:
        play.special()
        settle = SPECIAL_FLASH
        report.specialMade(b)
        view.drop(b)
        view.jolt(0.2)
        view.effects.ring(x, y, 0.4, 5.5, 0.9, kindColors[a]!)
        view.effects.ring(x, y, 0.2, 3, 0.6, GOLD)
        view.effects.burst(x, y, 0.7, kindColors[a]!, 70, 5, 0.12)
        toast(`${kindName(a)} is made`)
        break
      case Event.Upgraded:
        play.upgrade()
        view.drop(b)
        view.effects.ring(x, y, 0.3, 3.4, 0.7, GOLD)
        view.effects.burst(x, y, 0.8, GOLD, 40, 4.5)
        toast(`Upgraded to ${kindName(a)}`)
        break
      case Event.Cleared:
        play.clear()
        view.effects.burst(x, y, 0.2, DUST, 16, 2.6, 0.12)
        view.effects.ring(x, y, 0.2, 0.9, 0.25, DUST)
        break
      case Event.ChancesRaised:
        play.chances()
        toast(`Better chances from the next hand on: level ${a}`)
        break
      case Event.WaveStarted:
        game.drafted = []
        report.waveStarted()
        armour = armourColors[sim.wave(a).colour]!
        // The finale has a sound of its own.
        if (a <= game.state.waves) play[sim.wave(a).boss ? 'boss' : 'wave']()
        view.jolt(0.12)
        break
      case Event.FinaleStarted:
        play.finale()
        view.jolt(0.4)
        toast('The finale: hurt it as much as you can before it gets to the end')
        break
      case Event.Fired: {
        const { shape, step } = KIND_LOOKS[a]!
        play.fire(shape, step, pan(x))
        view.recoil(b)
        // Towers that hit all in range send no beams.
        const kind = sim.kinds[a]!
        if (kind.targets >= 1000) view.effects.ring(x, y, 0.5, kind.range, 0.3, faintColors[a]!)
        break
      }
      case Event.Hit: {
        const splash = sim.kinds[a]!.splash
        play.hit(splash > 0 ? 5 : KIND_LOOKS[a]!.voice, pan(x))
        if (splash > 0) view.effects.ring(x, y, 0.2, splash, 0.25, splash > 1.6 ? faintColors[a]! : kindColors[a]!)
        view.effects.burst(x, y, view.airborne ? 1.3 : 0.5, kindColors[a]!, Math.ceil(3 * thin), 2, 0.07)
        break
      }
      case Event.Beam:
        view.beam(x, y, e[at + 4]!, e[at + 5]!, 0.05 + KIND_LOOKS[a]!.step * 0.012, kindColors[a]!)
        break
      case Event.Crit:
        play.crit(pan(x))
        view.effects.burst(x, y, view.airborne ? 1.5 : 0.8, CRIT, Math.ceil(9 * thin), 4.5, 0.11)
        view.effects.ring(x, y, 0.1, 0.8, 0.18, CRIT)
        break
      case Event.Stunned:
        play.stun(pan(x))
        view.effects.ring(x, y, 0.8, 0.3, 0.3, STUN)
        break
      case Event.Storm:
        play.storm(KIND_LOOKS[a]!.shape, pan(x))
        view.effects.burst(x, y, 1, kindColors[a]!, Math.ceil(14 * thin), 3, 0.1)
        view.effects.ring(x, y, 1.2, 0.2, 0.4, kindColors[a]!)
        break
      case Event.GoldFound:
        play.gold()
        view.effects.burst(x, y, 0.9, GOLD, 18, 3)
        float(`+${value} gold`, x, y)
        break
      case Event.LevelUp:
        play.level()
        view.effects.ring(x, y, 0.4, 1.4, 0.5, kindColors[a]!)
        view.effects.burst(x, y, 0.9, CRIT, 8, 2.5, 0.07)
        break
      case Event.Died: {
        const boss = a >= BOSS
        streak = performance.now() < streakUntil ? streak + 1 : 0
        streakUntil = performance.now() + 1200
        play.death(Number(boss), streak, pan(x))
        view.effects.burst(x, y, view.airborne ? 1.4 : 0.5, armour, boss ? 90 : Math.ceil(12 * thin), boss ? 6 : 3, boss ? 0.2 : 0.11)
        if (boss) {
          view.jolt(0.5)
          view.effects.ring(x, y, 0.5, 7, 0.9, armour)
        }
        break
      }
      case Event.Leaked:
        report.leaked(e[at + 4]!, e[at + 5]!, value, b)
        if (b === 0) break
        play.leak()
        view.jolt(0.25)
        view.effects.ring(x, y, 0.5, 4, 0.6, HURT)
        retrigger($('hurt'), 'show')
        break
      case Event.WaveEnded:
        // The finale is followed by its score.
        if (a > game.state.waves) break
        play.waveEnd()
        toast(`Wave ${a} is over: +${value} gold`)
        report.show(a)
        break
      case Event.Scored:
        play.scored()
        report.dismiss()
        showEnd(true)
        break
      case Event.Lost:
        play.lost()
        report.show(a)
        showEnd(false)
        break
    }
  }
  if (rocks > 0) play.rocks(rocks, settle)
}

/** A few words that rise from the board. */
function float(text: string, x: number, y: number): void {
  const at = view.projectTile(x, y, 1)
  const element = make('div', 'float', text)
  element.style.left = `${at.x}px`
  element.style.top = `${at.y}px`
  element.onanimationend = () => element.remove()
  $('leaks').after(element)
}

on('events', handleEvents)
