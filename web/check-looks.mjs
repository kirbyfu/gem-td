// Checks who may import whom: `pnpm check` or `mise run web:check`. A look builds on the few modules listed here, which neither
// know the running game nor wait for it: one that did would wait for the look in turn, and the page would never start.
// The page in turn knows a look only by what look.ts says. docs/LOOKS.md.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize, relative } from 'node:path'

const COMMON = ['audio', 'content', 'dom', 'look', 'places', 'sim', 'slates', 'view']
const root = join(import.meta.dirname, 'src')
const wrong = []

for (const file of readdirSync(root, { recursive: true }).filter((name) => name.endsWith('.ts'))) {
  const text = readFileSync(join(root, file), 'utf8')
  const own = /^looks\/([^/]+)\//.exec(file)?.[1]
  for (const [, type, from] of text.matchAll(/^(?:import|export) (type )?(?:[^'"\n]* from )?'(\.[^']+)'/gm)) {
    if (from.includes('/build/')) continue
    const to = relative(root, normalize(join(root, dirname(file), from)))
    if (own ? to.startsWith(`looks/${own}/`) || COMMON.includes(to) : !to.startsWith('looks/')) continue
    wrong.push(`web/src/${file} imports ${type ? 'types from ' : ''}${to}`)
  }
}
// The same for what those bring with them.
for (const name of COMMON) {
  for (const [, from] of readFileSync(join(root, `${name}.ts`), 'utf8').matchAll(/^(?:import|export) (?!type )(?:[^'"\n]* from )?'\.\/([^']+)'/gm)) {
    if (!COMMON.includes(from)) wrong.push(`web/src/${name}.ts, which looks build on, imports ${from}`)
  }
}
for (const line of wrong) console.error(line)
process.exit(wrong.length > 0 ? 1 : 0)
