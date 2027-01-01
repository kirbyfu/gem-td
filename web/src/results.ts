// What the end of a run tells: the score, who did the damage, where the gold came from, and a few records. Reads one plain
// record so both a run just over and an old one from history share the exact same screen. The dialog round it is in screens.ts.
import { play } from './audio'
import { COLOURS, CREATURES, DIFFICULTIES, KIND_LOOKS, kindName, TYPES } from './content'
import { $, button, make, number } from './dom'
import { game, isTower, roundMark, RoundName, roundName, sim, view } from './game'
import { iconOf, named } from './icons'
import { select } from './selection'
import { Option, PACE, Phase, QUALITIES, TICK, type Dealt, type Stats, type Top } from './sim'

/** Plain data read by the results screen, whether from the run just over or from history. */
export interface RunResults {
  phase: number
  wave: number
  waves: number
  number: number
  numbers: number
  mode: number
  difficulty: number
  options: number
  score: number
  /** Exact damage to the finale behind `score`. */
  scored: number
  gold: number
  kills: number
  luck: number
  dev: boolean
  stats: Stats
  dealt: readonly Dealt[]
}

/** Reads the finished run that is currently in the simulation into one plain record. */
export function liveResults(): RunResults {
  const { phase, wave, waves, number: waveNumber, numbers, mode, difficulty, options, score, gold, kills, luck, dev } = game.state
  return { phase, wave, waves, number: waveNumber, numbers, mode, difficulty, options, score, scored: sim.scored(), gold, kills, luck, dev, stats: sim.stats(), dealt: sim.dealt() }
}

/** Rows of a ranking before the rest is asked for. */
const FIRST = 10
/** Seconds the score takes to count up. */
const COUNTING = 0.9
/** Seconds until everything has arrived, with the bars of the look's stylesheet. */
const ARRIVING = 1.5

const some = (count: number, one: string, many = `${one}s`): string => `${number(count)} ${count === 1 ? one : many}`
const hasSlates = (data: RunResults): boolean => (data.options & Option.Slates) !== 0

/** Everything over the buttons. `verdict` says how the score compares or when it was played, `close` shows the board. */
export function results(data: RunResults, verdict: HTMLElement, close: () => void): HTMLElement[] {
  const body = make('div', 'columns')
  const side = make('div', 'side')
  side.append(...gold(data), ...records(data))
  body.append(ranking(data, close), side)
  return [hero(data, verdict), body]
}

// ---------- The score, or what took the last life ----------

function hero(data: RunResults, verdict: HTMLElement): HTMLElement {
  const { stats } = data
  const top = make('div', 'hero')
  if (data.phase === Phase.Over) {
    const score = make('div', 'big', number(data.score))
    score.dataset.score = String(data.score)
    // Cut off as the simulation cuts the score off, so that the sum can be checked by hand.
    const tenths = Math.floor(data.scored * 10 + 0.0001) / 10
    const { taken } = sim.wave(data.wave)
    const how = `${tenths.toLocaleString('en', { maximumFractionDigits: 1 })} damage to ${CREATURES[FINALE]!.name}${taken === 1 ? '' : `, which takes ${Math.round(taken * 100)}% of it on ${DIFFICULTIES[data.difficulty]!.name}`}`
    top.append(make('h2', '', 'All waves held'), score, make('p', 'how', how), verdict)
  } else {
    const { look, count, colour, flies, boss, number: waveNumber } = sim.wave(data.wave)
    const { lives, through } = stats.waves[data.wave - 1] ?? { lives: 0, through: 0 }
    const { name, plural } = CREATURES[look]!
    const weak = TYPES.filter((_, type) => sim.kinds[type * QUALITIES]!.damageType === colour).map((type) => type.name).join(' and ')
    const who = count === 1 ? `The ${name}` : `${through} of ${count} ${plural}`
    top.append(
      make('h2', '', 'They got through'), make('div', 'big', boss ? `${RoundName(data.wave, data.waves)} <small>after wave ${waveNumber - 1}</small>` : `Wave ${data.number} <small>of ${data.numbers}</small>`),
      make('p', 'how', `${who} got through and took your last ${lives === 1 ? 'life' : `${lives} lives`}. ${count === 1 ? 'It is' : 'They are'} weak to ${COLOURS[colour]!.name}${weak ? ` (${weak})` : ''}${flies ? ' and fly over the maze' : ''}.`),
      verdict,
    )
  }
  if (stats.since > 1) top.append(make('p', 'since', `Opened in ${roundName(stats.since, data.waves)} without its history: all but damage and creatures stopped counts from there.`))
  return top
}
const FINALE = 7

// ---------- Who did the damage ----------

interface Row { one: Dealt; share: number; shown: number }

/** The towers that did any, the most first. The whole numbers shown add up to the whole total shown. */
function ranked(all: readonly Dealt[], what: 'damage' | 'finale'): { rows: Row[]; total: number; idle: number } {
  const done = all.filter((one) => one[what] > 0).sort((a, b) => b[what] - a[what])
  const sum = done.reduce((sum, one) => sum + one[what], 0)
  const total = Math.floor(sum + 0.0001)
  const rows = done.map((one) => ({ one, share: one[what] / sum, shown: Math.floor(one[what]) }))
  // What cutting off has lost goes to those that lost the most by it.
  const left = total - rows.reduce((sum, row) => sum + row.shown, 0)
  for (const row of rows.toSorted((a, b) => (b.one[what] % 1) - (a.one[what] % 1)).slice(0, left)) row.shown++
  return { rows, total, idle: all.length - done.length }
}

const percent = (share: number): string => (share < 0.0005 ? '<0.1%' : `${(share * 100).toFixed(1)}%`)

function ranking(data: RunResults, close: () => void): HTMLElement {
  const all = data.dealt
  const scored = data.phase === Phase.Over
  const slates = hasSlates(data)
  const section = make('section', 'ranking')
  let what: 'damage' | 'finale' = scored ? 'finale' : 'damage'
  let whole = false

  const rowOf = ({ one, share, shown }: Row, i: number, most: number): HTMLElement => {
    const { anchor, kind, level } = one
    const row = button(`${iconOf(kind)}<span class="name">${kindName(kind)}${level > 0 ? ` <em title="Level ${level}">★${level}</em>` : ''}</span><b>${number(shown)}</b><span class="share">${percent(share)}</span><span class="bar"><i></i></span>`, () => {
      close()
      if (isTower(anchor)) {
        select([anchor])
        view.centre([anchor])
      }
    })
    row.style.setProperty('--tint', KIND_LOOKS[kind]!.color)
    row.style.setProperty('--long', `${(share / most) * 100}%`)
    row.style.setProperty('--i', String(Math.min(i, FIRST)))
    row.dataset.anchor = String(anchor)
    row.title = 'Show it on the board'
    const item = make('li')
    item.append(row)
    return item
  }

  const draw = (): void => {
    const { rows, total, idle } = ranked(all, what)
    const head = make('div', 'head')
    head.append(make('h3', '', what === 'finale' ? `Damage to ${CREATURES[FINALE]!.name}` : 'Damage in the whole run'))
    if (scored) {
      const pick = make('div', 'joined')
      pick.append(...([['finale', 'Finale'], ['damage', 'Whole run']] as const).map(([value, text]) => {
        const one = button(text, () => {
          if (what === value) return
          what = value
          play.click()
          draw()
          section.querySelector<HTMLElement>('.joined .on')?.focus()
        }, value === what ? 'on' : '')
        one.setAttribute('aria-pressed', String(value === what))
        return one
      }))
      head.append(pick)
    }
    const list = make('ol')
    list.append(...rows.slice(0, whole ? rows.length : FIRST).map((row, i) => rowOf(row, i, rows[0]!.share)))
    const rest = rows.slice(FIRST)
    const foot = make('p', 'total', `<span>${rows.length === 0 ? 'Nothing was hurt' : some(rows.length, slates ? 'gem or slate' : 'gem', slates ? 'gems and slates' : 'gems')}${idle > 0 ? `<em title="Those may still have helped the others">, ${number(idle)} more did none</em>` : ''}</span><b>${number(total)}</b><span class="share">${rows.length > 0 ? '100%' : ''}</span>`)
    section.replaceChildren(head, list)
    section.classList.toggle('whole', whole)
    if (rest.length > 0) {
      const more = button(whole ? `Show the first ${FIRST}` : `Show ${rest.length} more <em>${percent(rest.reduce((sum, row) => sum + row.share, 0))}</em>`, () => {
        whole = !whole
        play.click()
        draw()
        section.querySelector<HTMLElement>('.more')?.focus()
      }, 'more')
      section.append(more)
    }
    section.append(foot)
  }
  draw()
  return section
}

// ---------- Gold ----------

function gold(data: RunResults): HTMLElement[] {
  const { stats } = data
  const earned = stats.killGold + stats.foundGold
  const spent = stats.onChances + stats.onUpgrades
  // Only the dev mode gives or takes any other.
  const other = data.gold - (stats.start + earned - spent)
  const line = (what: string, amount: number): string => `<div><dt>${what}</dt><dd>${number(amount)}</dd></div>`
  const box = make('div', 'ledger', `
    <dl><div class="sum"><dt>Earned</dt><dd>${number(earned)}</dd></div>${line('Kills', stats.killGold)}${line('Found by gems', stats.foundGold)}</dl>
    <dl><div class="sum"><dt>Spent</dt><dd>${number(spent)}</dd></div>${line(data.luck > 0 ? 'Chances and luck' : 'Better chances', stats.onChances)}${line('Upgrades', stats.onUpgrades)}</dl>
    <p>${stats.since > 1 ? 'Opened' : 'Began'} with ${number(stats.start)}${other === 0 ? '' : `, ${other > 0 ? 'got' : 'lost'} ${number(Math.abs(other))} in the dev mode`}, <b>${number(data.gold)} left</b></p>`)
  return [make('h3', '', 'Gold'), box, ...(data.wave > stats.since ? [chart(data)] : [])]
}

/** Gold earned in each wave. Pointing at a wave, or the arrow keys, tell its number. */
function chart(data: RunResults): HTMLElement {
  const { waves, since } = data.stats
  const shown = waves.slice(since - 1, data.wave).map(({ gold }, i) => ({ gold, wave: since + i }))
  const most = shown.reduce((best, one) => (one.gold > best.gold ? one : best), { gold: 0, wave: since })
  const figure = make('figure', 'chart', `<figcaption><span>Earned per wave</span><output></output></figcaption><div class="bars" tabindex="0" role="img">${shown.map(({ gold }) => `<i><b style="height:${most.gold > 0 ? (gold / most.gold) * 100 : 0}%"></b></i>`).join('')}</div><div class="axis"></div>`)
  const bars = figure.querySelector<HTMLElement>('.bars')!
  const text = figure.querySelector('output')!
  bars.setAttribute('aria-label', `Gold earned in each wave from ${roundMark(since, data.waves)} to ${roundMark(data.wave, data.waves)}, the most in ${roundName(most.wave, data.waves)}. The arrow keys go through them.`)
  figure.querySelector('.axis')!.append(...shown.flatMap(({ wave }, i) => {
    const { boss, number } = sim.wave(wave)
    if (wave !== since && (boss || number % 10 !== 0)) return []
    const label = make('span', '', roundMark(wave, data.waves))
    label.style.left = `clamp(5px, ${((i + 0.5) / shown.length) * 100}%, 100% - 8px)`
    return [label]
  }))
  let at = -1
  const point = (i: number): void => {
    bars.children[at]?.classList.remove('on')
    at = i
    bars.children[at]?.classList.add('on')
    const one = shown[at]
    text.textContent = one ? `${RoundName(one.wave, data.waves)}: ${number(one.gold)}` : `Most: ${number(most.gold)} in ${roundName(most.wave, data.waves)}`
  }
  point(-1)
  bars.onpointermove = bars.onpointerdown = ({ clientX }) => {
    const { left, width } = bars.getBoundingClientRect()
    point(Math.max(0, Math.min(shown.length - 1, Math.floor(((clientX - left) / width) * shown.length))))
  }
  bars.onpointerleave = ({ pointerType }) => { if (pointerType !== 'touch') point(-1) }
  bars.onblur = () => point(-1)
  bars.onkeydown = (event) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    point(at < 0 ? (step > 0 ? 0 : shown.length - 1) : Math.max(0, Math.min(shown.length - 1, at + step)))
  }
  return figure
}

// ---------- Records ----------

/** Waves listed by name before the rest are only counted. */
const LISTED = 5

function records(data: RunResults): HTMLElement[] {
  const { stats } = data
  const rows: [string, string][] = []
  const lost = stats.waves.flatMap(({ lives }, i) => (lives > 0 ? [{ lives, wave: i + 1 }] : []))
  const count = lost.reduce((sum, { lives }) => sum + lives, 0)
  // Those that cost the most, in the order they came.
  const worst = lost.toSorted((a, b) => b.lives - a.lives).slice(0, LISTED).sort((a, b) => a.wave - b.wave)
  const waves = worst.map(({ lives, wave }) => `${roundMark(wave, data.waves)}${lives > 1 ? ` (${lives})` : ''}`).join(', ')
  rows.push(['Lives lost', count === 0 ? '<b>none</b>' : `<b>${count}</b> in wave${lost.length > 1 ? 's' : ''} ${waves}${lost.length > LISTED ? ` and ${lost.length - LISTED} more` : ''}`])
  const hit = ({ damage, kind, wave }: Top): string => `<b>${number(damage)}</b> ${named(kind)}, ${roundName(wave, data.waves)}`
  if (stats.crit.damage > 0) rows.push(['Biggest critical hit', hit(stats.crit)])
  if (stats.hit.damage > 0) rows.push([stats.crit.damage > 0 ? 'Biggest other hit' : 'Biggest hit', hit(stats.hit)])
  if (stats.route > 0) rows.push(['Longest route', `<b>${number(stats.route / 10)}</b> tiles, ${roundName(stats.routeWave, data.waves)}`])
  const made = [some(stats.specials, 'special'), ...(hasSlates(data) ? [some(stats.slates, 'slate')] : []), some(stats.upgrades, 'upgrade')]
  rows.push(['Made', `${made.map((text) => text.replace(/^[\d,]+/, '<b>$&</b>')).join(', ')}`])
  rows.push(['Gems placed', `<b>${number(stats.placed)}</b>, combined ${stats.combined === 1 ? 'once' : `${number(stats.combined)} times`}`])
  rows.push(['Creatures stopped', `<b>${number(data.kills)}</b>`])
  const seconds = Math.round((stats.ticks * TICK) / PACE)
  const clock = seconds >= 3600 ? `${Math.floor(seconds / 3600)} h ${Math.floor(seconds / 60) % 60} min` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
  rows.push(['Time in waves', `<b>${clock}</b> at normal speed`])
  return [make('h3', '', 'The run'), make('dl', 'records', rows.map(([what, value]) => `<div><dt>${what}</dt><dd>${value}</dd></div>`).join(''))]
}

// ---------- The entrance ----------

let stop = (): void => {}

/** Lets the score count up and the bars grow. A click or a key shows it all at once, and so does the wish for less motion. */
export function arrive(): void {
  stop()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const end = $('end')
  const big = end.querySelector<HTMLElement>('[data-score]')
  const score = Number(big?.dataset.score)
  const start = performance.now()
  let frame = 0
  const done = (): void => {
    cancelAnimationFrame(frame)
    end.classList.remove('arriving')
    if (big) big.textContent = number(score)
    for (const type of ['pointerdown', 'keydown']) removeEventListener(type, done, true)
    stop = () => {}
  }
  const step = (now: number): void => {
    const passed = Math.max(0, now - start) / 1000
    if (passed >= ARRIVING) return done()
    if (big) big.textContent = number(score * (1 - (1 - Math.min(1, passed / COUNTING)) ** 3))
    frame = requestAnimationFrame(step)
  }
  stop = done
  end.classList.add('arriving')
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, done, true)
  step(start)
}
