import { useEffect } from 'react'
import { create } from 'zustand'

import type { GameTarget } from 'common/types'

interface NewGame extends GameTarget {
  /** Not set until the user decides */
  isChosen?: boolean
}

/** The window that adds several games is open while there is a list */
export const useAddGames = create<{ games?: NewGame[] }>()(() => ({}))

export const closeAddGames = () => useAddGames.setState({ games: undefined })

export const addTargets = (targets: GameTarget[]) =>
  useAddGames.setState(({ games = [] }) => ({
    // Every target once
    games: [...games, ...targets].filter(
      ({ target }, index, all) =>
        all.findIndex((game) => game.target === target) === index
    )
  }))

export const changeNewGame = (target: string, changed: Partial<NewGame>) =>
  useAddGames.setState(({ games }) => ({
    games: games?.map((game) =>
      game.target === target ? { ...game, ...changed } : game
    )
  }))

export const addFiles = async (paths: string[]) => {
  const targets = await window.api.readGameFiles(paths)
  if (targets.length) addTargets(targets)
}

/** Opens the window for files that are dropped anywhere on Zero */
export function useGameDrop() {
  useEffect(() => {
    if (window.platform === 'darwin') return
    const onDrag = (event: DragEvent) => {
      const { types, files } = event.dataTransfer!
      if (!types.includes('Files')) return
      event.preventDefault()
      if (event.type === 'drop') {
        void addFiles([...files].map((file) => window.api.getFilePath(file)))
      }
    }
    window.addEventListener('dragover', onDrag)
    window.addEventListener('drop', onDrag)
    return () => {
      window.removeEventListener('dragover', onDrag)
      window.removeEventListener('drop', onDrag)
    }
  }, [])
}
