// Fails the build if a credential name or key prefix reached the browser bundle (CLAUDE.md rule 1).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const FORBIDDEN = ['TURSO_', 'sk-ant', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'AIza']
const files = readdirSync('dist', { recursive: true })
  .map((name) => join('dist', String(name)))
  .filter((path) => statSync(path).isFile())
if (files.length === 0) throw new Error('dist/ is empty. Run npm run build first.')

const leaks = files.flatMap((path) => {
  const text = readFileSync(path, 'latin1')
  return FORBIDDEN.filter((needle) => text.includes(needle)).map((needle) => `${path}: ${needle}`)
})
if (leaks.length > 0) {
  console.error(`Credential text found in the browser bundle:\n${leaks.join('\n')}`)
  process.exit(1)
}
console.log(`No credentials in ${files.length} files.`)
