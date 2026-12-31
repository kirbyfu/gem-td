// Times frames of the real page at the design's limits (150 towers, 500 creatures, 1000 shots) at 1440p on the real
// GPU. Needs `mise run dev` running and nothing else, or the numbers mean little.
// Usage: node frames.mjs [frames] [slates]     (with `slates` every fifth tower is one; `LOOK=...` for another look, whose
// picture has to have its `renderer`)
import { launch, openPage } from './page.mjs'

const BUDGET = 1000 / 60
const frames = Number(process.argv[2] ?? 900)
const LOAD = [150, 500, 1000]

const browser = await launch()
const { page, ask, problems } = await openPage(browser, { size: [2560, 1440], query: `?seed=1&difficulty=1${process.argv[3] === 'slates' ? '&slates' : ''}` })
const gpu = await ask(async () => {
  const { vendor, architecture, description } = (await navigator.gpu?.requestAdapter())?.info ?? {}
  return { backend: window.gemtd.picture.renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2', name: [vendor, architecture, description].filter(Boolean).join(' ') }
})
// With sound, which costs time too.
await page.click('[data-speed="1"]')
console.log(`${gpu.backend}, ${gpu.name || 'unknown GPU'}`)
if (/swiftshader|llvmpipe|software/i.test(gpu.name)) throw new Error('this is not a real GPU')

const times = await ask(async ({ frames, load }) => {
  const { picture, sim, view, refresh, advance } = window.gemtd
  const tick = sim.tick.bind(sim)
  sim.tick = (count) => {
    tick(count)
    sim.stress(...load)
  }
  sim.stress(...load)
  refresh()
  const next = () => new Promise(requestAnimationFrame)

  // As played: the time from one frame to the next, which can't be less than the screen's.
  const played = []
  for (let i = 0, last = 0; i < frames + 100; i++) {
    const now = await next()
    if (i >= 100) played.push(now - last)
    last = now
  }

  // One frame at a time, with nothing overlapping: the script's work, then the GPU until it is done.
  view.loop(null)
  const { renderer } = picture
  const pixel = new Uint8Array(4)
  /** Waits for the GPU: with WebGL by asking for a pixel. */
  const done = async () => {
    if (renderer.backend?.device) return renderer.backend.device.queue.onSubmittedWorkDone()
    const gl = renderer.getContext()
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
  }
  const script = []
  const whole = []
  for (let i = 0; i < frames; i++) {
    await next()
    const start = performance.now()
    // 42 ticks to 60 frames.
    const now = i * 0.7
    if (Math.floor(now) > Math.floor(now - 0.7)) advance(1)
    view.render(sim, now % 1, 1 / 60)
    script.push(performance.now() - start)
    await done()
    whole.push(performance.now() - start)
  }
  return { played, script, whole, loads: [sim.towerCount, sim.creatureCount, sim.shotCount] }
}, { frames, load: LOAD })

const report = (name, all) => {
  all.sort((a, b) => a - b)
  const at = (share) => all[Math.min(all.length - 1, Math.floor(all.length * share))]
  console.log(`${name}: median ${at(0.5).toFixed(1)} ms, p99 ${at(0.99).toFixed(1)} ms, most ${all.at(-1).toFixed(1)} ms`)
  return at(0.99)
}
const [towers, creatures, shots] = times.loads
console.log(`${towers} towers, ${creatures} creatures, ${shots} shots, ${frames} frames at 2560x1440`)
report('script alone', times.script)
report('script and GPU, one after the other', times.whole)
const p99 = report('from frame to frame, as played', times.played)
await page.screenshot({ path: new URL('../build/shots/stress.png', import.meta.url).pathname })
console.log(p99 < BUDGET * 1.5 ? 'keeps up with 60 frames a second' : 'DROPS below 60 frames a second')
if (problems.length) console.log([...new Set(problems)].join('\n'))
await browser.close()
