import { contextBridge } from 'electron'
import api from './api'
import { flatpakRuntimeVersion, isFlatpak, isSteamDeck, isSteamDeckGameMode } from 'backend/constants/environment'

contextBridge.exposeInMainWorld('api', api)
contextBridge.exposeInMainWorld('isSteamDeckGameMode', isSteamDeckGameMode)
contextBridge.exposeInMainWorld('isFlatpak', isFlatpak)
contextBridge.exposeInMainWorld('isSteamDeck', isSteamDeck)
contextBridge.exposeInMainWorld('platform', process.platform)
contextBridge.exposeInMainWorld('flatpakRuntimeVersion', flatpakRuntimeVersion)
