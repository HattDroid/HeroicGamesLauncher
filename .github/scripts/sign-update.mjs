// Writes update.json, which tells installed versions about this build. They
// only accept it with a signature of the private key in UPDATE_KEY.
import { createHash, createPublicKey, sign } from 'crypto'
import { readFileSync, writeFileSync } from 'fs'

const { UPDATE_KEY, BUILT } = process.env
if (UPDATE_KEY) {
  const key = createPublicKey(UPDATE_KEY).export({ type: 'spki', format: 'pem' })
  if (!readFileSync('src/backend/updater.ts', 'utf-8').includes(key)) {
    throw new Error('UPDATE_KEY does not belong to the key in updater.ts')
  }
  const zip = readFileSync('dist/Zero-Windows-Portable.zip')
  const info = JSON.stringify({
    version: JSON.parse(readFileSync('package.json', 'utf-8')).version,
    built: Number(BUILT),
    sha256: createHash('sha256').update(zip).digest('hex')
  })
  const signature = sign(null, Buffer.from(info), UPDATE_KEY).toString('base64')
  writeFileSync('dist/update.json', JSON.stringify({ info, signature }))
} else {
  console.log('::warning::No UPDATE_KEY, installed versions will not see this')
}
