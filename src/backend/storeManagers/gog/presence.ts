import { app } from 'electron'
import { logError, logInfo, LogPrefix } from 'backend/logger'
import { axiosClient } from 'backend/utils'
import { GOGUser } from './user'
import { isOnline } from 'backend/online_monitor'
import { GlobalConfig } from 'backend/config'
import { backendEvents } from 'backend/backend_events'

interface PresencePayload {
  application_type: string
  force_update: boolean
  presence: 'online' | 'offline'
  version: string
  game_id?: string
}

let currentGame = ''
let interval: NodeJS.Timeout | undefined

function setCurrentGame(game: string) {
  currentGame = game
}

/** The status address and login, if presence can be changed right now */
async function getStatusRequest(ignoreSetting = false) {
  const { disablePlaytimeSync, disableGOGPresence } =
    GlobalConfig.get().getSettings()
  if (
    disablePlaytimeSync ||
    (disableGOGPresence && !ignoreSetting) ||
    !GOGUser.isLoggedIn() ||
    !isOnline()
  )
    return
  const credentials = await GOGUser.getCredentials()
  if (!credentials) return
  return {
    url: `https://presence.gog.com/users/${credentials.user_id}/status`,
    config: { headers: { Authorization: `Bearer ${credentials.access_token}` } }
  }
}

async function setPresence() {
  try {
    const request = await getStatusRequest()
    if (!request) return

    interval ??= setInterval(setPresence, 5 * 60 * 1000)

    const payload: PresencePayload = {
      application_type: 'Heroic Games Launcher',
      force_update: false,
      presence: 'online',
      version: app.getVersion(),
      game_id: currentGame || undefined
    }
    const { status } = await axiosClient.post(
      request.url,
      payload,
      request.config
    )
    if (status === 204) logInfo('GOG presence set', LogPrefix.Gog)
  } catch (e) {
    logError(['Failed to set gog presence', e], LogPrefix.Gog)
  }
}

async function deletePresence(force = false) {
  try {
    const request = await getStatusRequest(force)
    if (!request) return

    clearInterval(interval)
    interval = undefined
    const { status } = await axiosClient.delete(request.url, request.config)
    if (status === 204) logInfo('GOG presence deleted', LogPrefix.Gog)
  } catch (e) {
    logError(['Failed to delete gog presence', e], LogPrefix.Gog)
  }
}

// React immediately when the user toggles GOG presence on/off in settings
backendEvents.on('settingChanged', ({ key, newValue }) => {
  if (key === 'disableGOGPresence') {
    if (newValue) {
      void deletePresence(true)
    } else {
      void setPresence()
    }
  }
})

export default {
  setCurrentGame,
  setPresence,
  deletePresence
}
