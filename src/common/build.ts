// The bundler fills these in, see electron.vite.config.ts

/** Several builds can have the same version, this tells them apart */
export const commit = process.env.COMMIT ?? ''

/** When this program was built, in seconds */
export const built = Number(process.env.BUILT ?? 0)
