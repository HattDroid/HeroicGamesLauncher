// Writes the files that tell installed versions about this build. They only
// accept them with a signature of the private key in UPDATE_KEY.
import { createHash, createPublicKey, sign } from 'crypto'
import { readFileSync, writeFileSync } from 'fs'

const { UPDATE_KEY, BUILT } = process.env
if (UPDATE_KEY) {
  const key = createPublicKey(UPDATE_KEY).export({ type: 'spki', format: 'pem' })
  if (!readFileSync('src/backend/updater.ts', 'utf-8').includes(key)) {
    throw new Error('UPDATE_KEY does not belong to the key in updater.ts')
  }
  const { version } = JSON.parse(readFileSync('package.json', 'utf-8'))
  const builds = {
    'update.json': 'Zero-Windows-Portable.zip',
    'update-linux.json': 'Zero-Linux-Portable.tar.gz'
  }
  for (const [name, file] of Object.entries(builds)) {
    const hash = createHash('sha256').update(readFileSync(`dist/${file}`))
    const sha256 = hash.digest('hex')
    const info = JSON.stringify({ version, built: Number(BUILT), sha256 })
    const signature = sign(null, Buffer.from(info), UPDATE_KEY)
    writeFileSync(
      `dist/${name}`,
      JSON.stringify({ info, signature: signature.toString('base64') })
    )
  }
} else {
  console.log('::warning::No UPDATE_KEY, installed versions will not see this')
}
