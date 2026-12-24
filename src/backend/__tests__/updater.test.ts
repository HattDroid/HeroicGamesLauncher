import { generateKeyPairSync, sign } from 'crypto'
import { readBuild } from '../updater'

jest.mock('../logger')
jest.mock('../config')
jest.mock('../ipc')

const newKeys = () =>
  generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  })

describe('updater', () => {
  const { publicKey, privateKey } = newKeys()
  const build = { version: '0.5.0', built: 1, sha256: 'abc' }
  const info = JSON.stringify(build)
  const signature = sign(null, Buffer.from(info), privateKey).toString('base64')

  it('accepts what was signed with the private key', () => {
    expect(readBuild({ info, signature }, publicKey)).toEqual(build)
  })

  it.each([
    {
      reason: 'changed',
      signed: { info: info.replace('abc', 'abd'), signature },
      key: publicKey
    },
    { reason: 'not signed', signed: { info, signature: '' }, key: publicKey },
    {
      reason: 'signed by someone else',
      signed: { info, signature },
      key: newKeys().publicKey
    }
  ])('rejects a build that is $reason', ({ signed, key }) => {
    expect(() => readBuild(signed, key)).toThrow('signature')
  })
})
