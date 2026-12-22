// Checks types and lint rules, and reports the errors as annotations, which
// are readable without a login.
import { spawnSync } from 'node:child_process'

const run = (command) =>
  spawnSync(`pnpm exec ${command}`, {
    shell: true,
    encoding: 'utf8',
    maxBuffer: 2 ** 28
  }).stdout

const types = run('tsc --noEmit --pretty false')
  .split('\n')
  .filter((line) => line.trim())

let lint
try {
  lint = JSON.parse(run('eslint --quiet --format json src')).flatMap(
    ({ filePath, messages }) =>
      messages.map(
        ({ line, message, ruleId }) =>
          `${filePath.replace(`${process.cwd()}/`, '')}(${line}): ${message} [${ruleId}]`
      )
  )
} catch (error) {
  lint = [`eslint did not run: ${error}`]
}

for (const [name, lines] of Object.entries({ types, lint })) {
  console.log(`::notice::${name}: ${lines.length} lines of errors`)
  for (let i = 0; i < Math.min(lines.length, 40); i += 10) {
    const text = lines.slice(i, i + 10).join('\n')
    console.log(
      `::error::${text.replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`
    )
  }
}
if (types.length || lint.length) process.exit(1)
