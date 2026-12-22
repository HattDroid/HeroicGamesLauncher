import React from 'react'

import type { LibraryContextType } from 'frontend/types'

// Everything reading it is inside of the library, which provides all of it
export default React.createContext({} as LibraryContextType)
