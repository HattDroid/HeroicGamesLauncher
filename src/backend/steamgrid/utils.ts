import axios from 'axios'
import { SGDBGame, SGDBGrid } from 'common/types'
import { app, safeStorage } from 'electron'
import { logWarning, LogPrefix } from 'backend/logger'

const SGDB_API_URL = 'https://www.steamgriddb.com/api/v2'

interface SGDBResponse<T> {
  success: boolean
  data: T
  errors?: string[]
}

const userAgent = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeroicGamesLauncher/${app.getVersion()}`

/**
 * Search for a game using autocomplete.
 * @param apiKey SteamGridDB API Key
 * @param query Game name query
 * @returns List of games found
 */
export async function searchGame(
  apiKey: string,
  query: string
): Promise<SGDBGame[]> {
  const response = await axios.get<SGDBResponse<SGDBGame[]>>(
    `${SGDB_API_URL}/search/autocomplete/${encodeURIComponent(query)}`,
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'User-Agent': userAgent
      }
    }
  )

  if (!response.data.success) {
    throw new Error(response.data.errors?.join(', ') || 'Search failed')
  }

  return response.data.data
}

/**
 * Get grids for a specific game.
 * @param apiKey SteamGridDB API Key
 * @param args Request arguments
 * @returns List of grids
 */
type ArtworkArgs = {
  gameId: number
  dimensions?: string[]
  styles?: string[]
  nsfw?: string
}

async function getArtwork(
  type: 'grids' | 'heroes',
  apiKey: string,
  { gameId, dimensions, styles }: ArtworkArgs
): Promise<SGDBGrid[]> {
  const params: Record<string, string> = {}
  if (dimensions?.length) params.dimensions = dimensions.join(',')
  if (styles?.length) params.styles = styles.join(',')

  const { data } = await axios.get<SGDBResponse<SGDBGrid[]>>(
    `${SGDB_API_URL}/${type}/game/${gameId}`,
    {
      params,
      headers: { Authorization: `Bearer ${apiKey}`, 'User-Agent': userAgent }
    }
  )
  if (!data.success) {
    throw new Error(data.errors?.join(', ') || `Failed to get ${type}`)
  }
  return data.data
}

export const getGrids = async (apiKey: string, args: ArtworkArgs) =>
  getArtwork('grids', apiKey, args)

export const getHeroes = async (apiKey: string, args: ArtworkArgs) =>
  getArtwork('heroes', apiKey, args)

const CIPHERTEXT_PREFIX = 'sgdb:v1:'

function encryptionAvailable(): boolean {
  try {
    return safeStorage.isEncryptionAvailable()
  } catch {
    return false
  }
}

export function isEncryptedValue(stored: string): boolean {
  return stored.startsWith(CIPHERTEXT_PREFIX)
}

export function encryptApiKey(plain: string): string {
  if (!plain) return ''
  if (!encryptionAvailable()) {
    logWarning(
      'safeStorage unavailable, storing SteamGridDB API key in plaintext',
      LogPrefix.Backend
    )
    return plain
  }
  const ciphertext = safeStorage.encryptString(plain).toString('base64')
  return `${CIPHERTEXT_PREFIX}${ciphertext}`
}

export function decryptApiKey(stored: string): string {
  if (!stored) return ''
  if (!isEncryptedValue(stored)) {
    // Legacy plaintext from before encryption was introduced.
    return stored
  }
  if (!encryptionAvailable()) return ''
  try {
    const buf = Buffer.from(stored.slice(CIPHERTEXT_PREFIX.length), 'base64')
    return safeStorage.decryptString(buf)
  } catch (error) {
    logWarning(
      ['Failed to decrypt SteamGridDB API key:', error],
      LogPrefix.Backend
    )
    return ''
  }
}
