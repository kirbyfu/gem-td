// What the simulation says has happened, as sound and motion.
import { COMBINE_FLASH, play, SPECIAL_FLASH } from './audio'
import { hearFrom, pan } from './audio-mood'
import { worldX, worldZ } from './board'
import { fireVoice, KIND_LOOKS } from './content'
import { named } from './icons'
import { $, make, number, retrigger, toast } from './dom'
import * as crits from './crits'
import * as feel from './feel'
import { cheer, luckOf, luckyNews, wishedKind } from './luck'
import { game, on, RoundName, sim, view } from './game'
import * as report from './report'
import { showEnd } from './screens'
import { moved } from './selection'
import { anchorAt, Event, EVENT, Shape } from './sim'

/** More events than this at once, as at high speed, get fewer sparks. */
const CROWD = 250
const BOSS = 6
/** The gem type whose hits sound like a burst: the ruby. */
const BURST = 5

let streak = 0
let streakUntil = 0

function handleEvents(): void {
  const count = sim.takeEvents()
  const e = sim.events
  feel.begin(e, count, count > CROWD ? 0.4 : 1)
  let rocks = 0
  /** Seconds until they fall: a combine first draws its gems together. */
  let settle = 0
  /** The biggest critical hit of these, which is the one to be heard. */
  let [worst, worstAt, fatal] = [-1, 0, false]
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
        // Of one that came true the next event tells all.
        if (i + 1 < count && e[at + EVENT] === Event.Lucky) break
        play.place(KIND_LOOKS[a]!.step, KIND_LOOKS[a]!.voice, pan(x))
        feel.placed(a, x, y, b)
        break
      case Event.Kept:
      case Event.Combined:
      case Event.Downgraded: {
        const combined = event === Event.Combined
        const { step, grand } = KIND_LOOKS[a]!
        if (grand && combined) {
          stoneMade(a, x, y, b)
          settle = SPECIAL_FLASH
          break
        }
        if (combined) {
          play.combine(step)
          settle = COMBINE_FLASH
        }
        else if (event === Event.Kept) play.keep(step)
        else play.downgrade()
        if (combined) toast(`Combined into ${named(a)}`)
        if (combined) feel.combined(a, x, y, b)
        else feel.kept(a, x, y, b)
        break
      }
      case Event.Rocked:
        rocks++
        report.usedUp(b)
        feel.rocked(x, y, b)
        break
      case Event.SpecialMade:
        settle = SPECIAL_FLASH
        if (KIND_LOOKS[a]!.grand) {
          report.specialMade(b)
          stoneMade(a, x, y, b)
          break
        }
        play.special()
        report.specialMade(b)
        feel.specialMade(a, x, y, b)
        toast(`${named(a)} is made`)
        break
      case Event.SlateTaken:
        report.usedUp(b)
        feel.slateTaken(a, b)
        break
      case Event.SlateMade: {
        const combined = KIND_LOOKS[a]!.step === 1
        if (combined) play.special()
        else play.combine(2)
        settle = combined ? SPECIAL_FLASH : COMBINE_FLASH
        moved(value, b)
        report.moved(value, b)
        report.specialMade(b)
        feel.slateMade(a, x, y, value, b)
        toast(`${named(a)} is made`)
        break
      }
      case Event.Moved: {
        const [toX, toY] = [e[at + 4]!, e[at + 5]!]
        play.place(3, KIND_LOOKS[a]!.voice, pan(toX))
        moved(value, b)
        report.moved(value, b)
        feel.slateMoved(a, toX, toY, value, b)
        view.numbers.follow(value, b, worldX(toX), worldZ(toY))
        break
      }
      case Event.Cast: {
        const { shape } = sim.spells[value]!
        if (shape === Shape.One) play.stun(pan(x))
        else if (shape === Shape.Around) play.hit(BURST, pan(x))
        else play.storm(BURST, pan(x))
        feel.cast(a, value, x, y, e[at + 4]!, e[at + 5]!, b)
        break
      }
      case Event.Blast:
        play.hit(BURST, pan(x))
        feel.blast(a, x, y, value)
        break
      case Event.Upgraded:
        play.upgrade()
        feel.upgraded(a, x, y, b)
        toast(`Upgraded to ${named(a)}`)
        break
      case Event.Cleared:
        play.clear()
        feel.cleared(x, y)
        break
      case Event.ChancesRaised:
        play.chances()
        toast(`Better chances from the next hand on: level ${a}`)
        break
      case Event.LuckRaised:
        play.chances()
        toast(value > 0 ? `Better luck: ${luckOf(a)} for each gem when you pick a lucky one` : 'The best chances, and Lucky Chance with them: pick a lucky gem before a draft')
        break
      case Event.Wished:
        play.place(KIND_LOOKS[wishedKind(a)]!.step, a, 0)
        toast(`${luckOf(game.state.luck)} for each gem to be ${named(wishedKind(a))}`)
        break
      case Event.Lucky:
        play.lucky(KIND_LOOKS[a]!.voice, pan(x))
        feel.lucky(a, value, x, y, b)
        cheer(a, x, y, SPECIAL_FLASH)
        toast(luckyNews(a, value))
        break
      case Event.WaveStarted:
        report.waveStarted()
        feel.waveStarted(a)
        // The finale has a sound of its own.
        if (a <= game.state.waves) play[sim.wave(a).boss ? 'boss' : 'wave']()
        break
      case Event.FinaleStarted:
        play.finale()
        toast('The finale: hurt it as much as you can before it gets to the end')
        break
      case Event.Spawned:
        feel.spawned(a)
        break
      case Event.Fired: {
        play.fire(fireVoice(a), KIND_LOOKS[a]!.step, pan(x))
        feel.fired(a, x, y, b)
        break
      }
      case Event.Hit: {
        const splash = sim.kinds[a]!.splash
        play.hit(splash > 0 ? BURST : KIND_LOOKS[a]!.voice, pan(x))
        feel.hit(a, x, y, splash, b)
        if (e[at + EVENT] !== Event.Crit) crits.hit(value)
        break
      }
      case Event.Beam:
        if (feel.beam(a, x, y, e[at + 4]!, e[at + 5]!) && sim.kinds[a]!.chainStarts > 0) play.storm(KIND_LOOKS[a]!.shape, pan(x))
        break
      case Event.Crit: {
        const kill = crits.kills(e, count, i)
        const size = crits.crit(a, x, y, value, b, kill, anchorAt(e[at + 4]!, e[at + 5]!))
        if (size > worst || (size === worst && kill)) [worst, worstAt, fatal] = [size, x, kill]
        break
      }
      case Event.Stunned:
        play.stun(pan(x))
        feel.stunned(x, y)
        break
      case Event.Nova:
        play.storm(KIND_LOOKS[a]!.shape, pan(x))
        feel.nova(a, x, y, value)
        break
      case Event.Lifted:
        play.storm(KIND_LOOKS[a]!.shape, pan(x))
        feel.lifted(a, x, y)
        break
      case Event.Toll:
        report.tolled(value)
        if (value === 0) break
        play.leak()
        feel.leaked(x, y)
        float(`−${value} ${value === 1 ? 'life' : 'lives'}`, x, y)
        retrigger($('hurt'), 'show')
        break
      case Event.GoldFound:
        play.gold()
        feel.goldFound(x, y, value, b)
        break
      case Event.LevelUp:
        play.level()
        feel.levelled(a, x, y)
        break
      case Event.Died: {
        const boss = a >= BOSS
        streak = performance.now() < streakUntil ? streak + 1 : 0
        streakUntil = performance.now() + 1200
        play.death(Number(boss), streak, pan(x))
        feel.paid(a, x, y, value, b)
        feel.died(a, x, y, b)
        break
      }
      case Event.Leaked:
        report.leaked(e[at + 4]!, e[at + 5]!, value, b)
        if (b === 0) break
        play.leak()
        feel.leaked(x, y)
        retrigger($('hurt'), 'show')
        break
      case Event.WaveEnded:
        // The finale is followed by its score.
        if (a > game.state.waves) break
        play.waveEnd()
        toast(`${RoundName(a)} is over: ${number(sim.stats().waves[a - 1]!.gold)} gold earned`)
        report.show(a)
        break
      case Event.Scored:
        play.scored()
        report.dismiss()
        showEnd()
        break
      case Event.Lost:
        play.lost()
        report.show(a)
        showEnd()
        break
    }
  }
  if (rocks > 0) play.rocks(rocks, settle)
  if (worst >= 0) play.crit(worst, fatal, pan(worstAt))
}

/** The greatest thing there is to make, by either of its ways. */
function stoneMade(kind: number, x: number, y: number, anchor: number): void {
  play.divine()
  feel.stoneMade(kind, x, y, anchor)
  setTimeout(() => toast(`The ${named(kind)} is made`), SPECIAL_FLASH * 1000)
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
// The name of a boss that has just come has no place in another run.
on('start', () => $('title').classList.remove('show'))
