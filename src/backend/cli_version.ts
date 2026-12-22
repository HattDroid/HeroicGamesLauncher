import { app } from 'electron'

// Imported first in main.ts, so this exits before anything creates config files or opens a window
if (process.argv.includes('--version') || process.argv.includes('-v')) {
  console.log(`Zero Game Launcher ${app.getVersion()}`)
  process.exit(0)
}
