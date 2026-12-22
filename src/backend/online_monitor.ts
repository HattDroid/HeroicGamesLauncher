import { ConnectivityStatus } from 'common/types'
import { net } from 'electron'
import { addListener, addHandler, sendFrontendMessage } from 'backend/ipc'
import { logInfo, LogPrefix } from './logger'
import axios from 'axios'
import EventEmitter from 'node:events'

let status: ConnectivityStatus
let abortController: AbortController | undefined
let retryTimer: NodeJS.Timeout | undefined
let retryIn = 0
const defaultTimeBetweenRetries = 5
let timeBetweenRetries = defaultTimeBetweenRetries
const connectivityEmitter = new EventEmitter()

// handle setting the status, dispatch events for backend and frontend, and trigger pings
const setStatus = (newStatus: ConnectivityStatus) => {
  logInfo(`Connectivity: ${newStatus}`, LogPrefix.Connection)

  status = newStatus

  // start pinging if needed or cancel pings
  if (status === 'check-online') {
    pingSites()
  } else {
    retryIn = 0
    timeBetweenRetries = defaultTimeBetweenRetries
    abortController?.abort()
    clearTimeout(retryTimer)
  }

  // events
  sendFrontendMessage('connectivity-changed', { status, retryIn })
  connectivityEmitter.emit(status)
}

const retry = (seconds: number) => {
  retryIn = seconds
  // dispatch event with retry countdown
  sendFrontendMessage('connectivity-changed', {
    status: 'check-online',
    retryIn: seconds
  })

  clearTimeout(retryTimer)
  if (seconds) {
    retryTimer = setTimeout(() => retry(seconds - 1), 1000)
  } else {
    pingSites()
  }
}

const pingedSites = [
  'https://github.com',
  'https://store.epicgames.com',
  'https://gog.com',
  'https://cloudflare-dns.com/'
]

const pingSites = () => {
  logInfo(`Pinging external endpoints`, LogPrefix.Connection)
  abortController?.abort()
  abortController = new AbortController()
  const { signal } = abortController

  Promise.any(
    pingedSites.map(async (url) =>
      axios.head(url, {
        timeout: 10000,
        signal,
        headers: { 'Cache-Control': 'no-cache' }
      })
    )
  )
    // This also cancels the remaining pings
    .then(() => {
      if (!signal.aborted) setStatus('online')
    })
    .catch((error) => {
      // The status was decided in the meantime
      if (signal.aborted) return
      logInfo(['All ping requests failed:', error], LogPrefix.Connection)
      retry(timeBetweenRetries)
      timeBetweenRetries += defaultTimeBetweenRetries
    })
}

export const initOnlineMonitor = () => {
  // listen to events from the frontend
  addListener('connectivity-changed', (event, newStatus) =>
    setStatus(newStatus)
  )

  // set initial status and ping external sites
  setStatus(net.isOnline() ? 'check-online' : 'offline')

  // listen to the frontend asking for current status
  addHandler('get-connectivity-status', () => ({ status, retryIn }))

  addListener('set-connectivity-online', () => setStatus('online'))
}

export const onConnectivityChange = (
  callback: (status: ConnectivityStatus) => unknown
) => {
  connectivityEmitter.on('online', () => callback('online'))
  connectivityEmitter.on('offline', () => callback('offline'))
  connectivityEmitter.on('check-online', () => callback('check-online'))
}

export const runOnceWhenOnline = (callback: () => unknown) => {
  if (isOnline()) {
    callback()
  } else {
    connectivityEmitter.once('online', () => callback())
  }
}

export const isOnline = () => status === 'online'
