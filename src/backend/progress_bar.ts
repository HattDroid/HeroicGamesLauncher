import { GameStatus } from 'common/types'
import { backendEvents } from './backend_events'
import { getMainWindow } from './main_window'

const handleProgressUpdate = ({ progress }: GameStatus) => {
  if (progress?.percent) {
    getMainWindow()?.setProgressBar(progress.percent / 100)
  }
}

backendEvents.on('gameStatusUpdate', ({ appName, status, context }) => {
  // A download may be in progress
  if (status === 'queued') return

  // Replaces the listener, each install starts a new one
  backendEvents.off(`progressUpdate-${appName}`, handleProgressUpdate)
  if (['done', 'error', 'playing'].includes(status) || context === 'paused') {
    getMainWindow()?.setProgressBar(-1)
    return
  }
  getMainWindow()?.setProgressBar(2) // indeterminate
  backendEvents.on(`progressUpdate-${appName}`, handleProgressUpdate)
})
