// What the simulation says has happened: read once here, told to the player in words, and handed to the look as moments for
// picture and sound.
import { setCloseness } from './audio'
import { COLOURS, CREATURES, KIND_LOOKS } from './content'
import * as crits from './crits'
import { $, make, number, retrigger, toast } from './dom'
import { fusionOf } from './fusion'
import { game, look, on, RoundName, sim, view } from './game'
import { named } from './icons'
import { sizeOf } from './look'
import { cheer, luckOf, luckyNews, wishedKind } from './luck'
import * as report from './report'
import { showEnd } from './screens'
import { moved } from './selection'
import { anchorAt, Event, EVENT } from './sim'

/** More events than this at once, as at high speed, are a crowd. */
const CROWD = 250
const BOSS = 6
/** Milliseconds within which a kill goes on with a streak. */
const STREAK = 1200

let streak = 0
let streakUntil = 0

function handleEvents(): void {
  const count = sim.takeEvents()
  const e = sim.events
  const { moments } = look
  moments.begin({ crowded: count > CROWD, ...fusionOf(e, count) })
  /** The biggest critical hit of these, which is the one to be heard. */
  let [worst, worstAt, fatal] = [-1, 0, false]
  if (count > 0) setCloseness(view.hearFrom())
  for (let i = 0; i < count; i++) {
    const at = i * EVENT
    const event = e[at]!
    const a = e[at + 1]!
    const x = e[at + 2]!
    const y = e[at + 3]!
    const [toX, toY] = [e[at + 4]!, e[at + 5]!]
    const value = e[at + 6]!
    const b = e[at + 7]!
    switch (event) {
      case Event.Placed:
        // Of one that came true the next event tells all.
        if (i + 1 < count && e[at + EVENT] === Event.Lucky) break
        moments.placed(a, x, y, b)
        break
      case Event.Kept:
        moments.kept(a, x, y, b)
        break
      case Event.Downgraded:
        moments.downgraded(a, x, y, b)
        break
      case Event.Combined:
        if (KIND_LOOKS[a]!.grand) {
          stoneMade(a, x, y, b)
          break
        }
        moments.combined(a, x, y, b)
        toast(`Combined into ${named(a)}`)
        break
      case Event.Rocked:
        report.usedUp(b)
        moments.rocked(x, y, b)
        break
      case Event.SpecialMade:
        report.specialMade(b)
        if (KIND_LOOKS[a]!.grand) {
          stoneMade(a, x, y, b)
          break
        }
        moments.specialMade(a, x, y, b)
        toast(`${named(a)} is made`)
        break
      case Event.SlateTaken:
        report.usedUp(b)
        moments.slateTaken(a, b)
        break
      case Event.SlateMade:
        moved(value, b)
        report.moved(value, b)
        report.specialMade(b)
        moments.slateMade(a, x, y, value, b)
        toast(`${named(a)} is made`)
        break
      case Event.Moved:
        moved(value, b)
        report.moved(value, b)
        moments.slateMoved(a, toX, toY, value, b)
        break
      case Event.Cast:
        moments.cast(a, value, x, y, toX, toY, b)
        break
      case Event.Blast:
        moments.blast(a, x, y, value)
        break
      case Event.Upgraded:
        moments.upgraded(a, x, y, b)
        toast(`Upgraded to ${named(a)}`)
        break
      case Event.Cleared:
        moments.cleared(x, y)
        break
      case Event.ChancesRaised:
        moments.chancesRaised()
        toast(`Better chances from the next hand on: level ${a}`)
        break
      case Event.LuckRaised:
        moments.chancesRaised()
        toast(value > 0 ? `Better luck: ${luckOf(a)} for each gem when you pick a lucky one` : 'The best chances, and Lucky Chance with them: pick a lucky gem before a draft')
        break
      case Event.Wished:
        moments.wished(wishedKind(a))
        toast(`${luckOf(game.state.luck)} for each gem to be ${named(wishedKind(a))}`)
        break
      case Event.Lucky:
        moments.lucky(a, value, x, y, b)
        cheer(a, x, y, look.flash.special)
        toast(luckyNews(a, value))
        break
      case Event.WaveStarted:
        report.waveStarted()
        moments.waveStarted(a)
        announce(a)
        break
      case Event.FinaleStarted:
        moments.finaleStarted()
        toast('The finale: hurt it as much as you can before it gets to the end')
        break
      case Event.Spawned:
        moments.spawned(a)
        break
      case Event.Fired:
        moments.fired(a, x, y, b)
        break
      case Event.Hit:
        moments.hit(a, x, y, b)
        if (e[at + EVENT] !== Event.Crit) crits.hit(value)
        break
      case Event.Beam:
        moments.beam(a, x, y, toX, toY)
        break
      case Event.Crit: {
        const kill = crits.kills(e, count, i)
        const force = crits.forceOf(a, value, kill)
        const size = sizeOf(force)
        moments.crit({ kind: a, from: anchorAt(toX, toY), x, y, damage: value, id: b, kill, force, size })
        if (size > worst || (size === worst && kill)) [worst, worstAt, fatal] = [size, x, kill]
        break
      }
      case Event.Stunned:
        moments.stunned(x, y)
        break
      case Event.Nova:
        moments.nova(a, x, y, value)
        break
      case Event.Lifted:
        moments.lifted(a, x, y)
        break
      case Event.Toll:
        report.tolled(value)
        if (value === 0) break
        moments.leaked(x, y)
        float(`−${value} ${value === 1 ? 'life' : 'lives'}`, x, y)
        retrigger($('hurt'), 'show')
        break
      case Event.GoldFound:
        moments.goldFound(x, y, value, b)
        break
      case Event.LevelUp:
        moments.levelled(a, x, y)
        break
      case Event.Died:
        streak = performance.now() < streakUntil ? streak + 1 : 0
        streakUntil = performance.now() + STREAK
        moments.died(a, x, y, b, value, streak)
        break
      case Event.Leaked:
        report.leaked(toX, toY, value, b)
        if (b === 0) break
        moments.leaked(x, y)
        retrigger($('hurt'), 'show')
        break
      case Event.WaveEnded:
        // The finale is followed by its score.
        if (a > game.state.waves) break
        moments.waveEnded()
        toast(`${RoundName(a)} is over: ${number(sim.stats().waves[a - 1]!.gold)} gold earned`)
        report.show(a)
        break
      case Event.Scored:
        moments.scored()
        report.dismiss()
        showEnd()
        break
      case Event.Lost:
        moments.lost()
        report.show(a)
        showEnd()
        break
    }
  }
  if (worst >= 0) moments.critHeard(worst, fatal, worstAt)
  moments.end()
}

/** The greatest thing there is to make, by either of its ways. */
function stoneMade(kind: number, x: number, y: number, anchor: number): void {
  look.moments.stoneMade(kind, x, y, anchor)
  setTimeout(() => toast(`The ${named(kind)} is made`), look.flash.special * 1000)
}

/** Shows the name of those who come alone. */
function announce(wave: number): void {
  const { colour, look: who } = sim.wave(wave)
  if (who < BOSS) return
  const title = $('title')
  title.innerHTML = `<b>${CREATURES[who]!.name}</b><span>${who === BOSS ? 'It costs a life at every waystone' : 'It cannot die. Hurt it.'}</span>`
  title.style.setProperty('--tint', COLOURS[colour]!.color)
  retrigger(title, 'show')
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
