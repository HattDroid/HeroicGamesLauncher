import { readFileSync } from 'graceful-fs'
import { join } from 'path'
import { drawIcon, replaceIcons } from '../program_icon'

jest.mock('../logger')
jest.mock('../config')

describe('program icon', () => {
  it('draws the icon that Zero.exe is built with', () => {
    const file = join(__dirname, '..', '..', '..', 'public', 'program.ico')
    expect(drawIcon({}).ico.equals(readFileSync(file))).toBe(true)
  })

  it('replaces the icons inside a program and nothing else', () => {
    const [red, blue] = ['#c4161c', '#2f7fe0'].map((iconColor) =>
      drawIcon({ iconColor, logo: 'cut' })
    )
    const program = (images: Buffer[]) =>
      Buffer.concat([Buffer.from('start'), ...images, Buffer.from('end')])

    const changed = replaceIcons(program(red.images), blue.images)
    expect(changed?.equals(program(blue.images))).toBe(true)
    expect(replaceIcons(Buffer.from('no icons here'), blue.images)).toBeNull()
  })
})
