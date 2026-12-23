import { randomUUID } from 'crypto'
import { TextDecoder, TextEncoder } from 'util'
import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import resources from '../../public/locales/en.json'

// jsdom does not provide these, but react-router v7 needs the text ones as soon
// as a router is imported.
Object.assign(global, { TextDecoder, TextEncoder })
Object.assign(global.crypto, { randomUUID })

// Tests see the English texts
void i18next.use(initReactI18next).init({
  lng: 'en',
  resources: { en: resources },
  initImmediate: false,
  interpolation: { escapeValue: false }
})
