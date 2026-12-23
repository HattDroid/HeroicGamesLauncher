import { createContext } from 'react'
import { GameContextType } from 'frontend/types'

// Everything reading it is inside of the game page, which provides all of it
export default createContext({} as GameContextType)
