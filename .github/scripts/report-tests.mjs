// Reports failed tests as annotations, which are readable without a login.
import { readFileSync } from 'node:fs'

const { testResults, numPassedTests, numFailedTests } = JSON.parse(
  readFileSync('jest.json', 'utf8')
)
const failed = testResults
  .filter(({ status }) => status === 'failed')
  .map(({ name, message, assertionResults }) => {
    const names = assertionResults
      .filter(({ status }) => status === 'failed')
      .map(({ fullName }) => `  ${fullName}`)
    const file = name.replace(`${process.cwd()}/`, '')
    // eslint-disable-next-line no-control-regex
    const reason = message.replace(/\u001b\[[0-9;]*m/g, '').slice(0, 700)
    return [file, ...names, reason].join('\n')
  })
const escape = (text) => text.replace(/%/g, '%25').replace(/\r?\n/g, '%0A')
console.log(
  `::notice::${numPassedTests} tests passed, ${numFailedTests} failed`
)
for (const text of failed.slice(0, 9)) console.log(`::error::${escape(text)}`)
if (failed.length) process.exit(1)
