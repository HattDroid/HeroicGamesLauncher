import { randomUUID } from 'crypto'
import { TextDecoder, TextEncoder } from 'util'

// jsdom does not provide these, but react-router v7 needs the text ones as soon
// as a router is imported.
Object.assign(global, { TextDecoder, TextEncoder })
Object.assign(global.crypto, { randomUUID })
