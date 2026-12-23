/**
 * @jest-environment jsdom
 */
import { fireEvent, render } from '@testing-library/react'

import CachedImage from '..'

// jsdom never loads images, so stub the bits that tell React the image
// is already complete (e.g. served from the browser/memory cache).
let mockComplete = false
let mockNaturalWidth = 0

beforeEach(() => {
  mockComplete = false
  mockNaturalWidth = 0
  Object.defineProperty(HTMLImageElement.prototype, 'complete', {
    configurable: true,
    get: () => mockComplete
  })
  Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', {
    configurable: true,
    get: () => mockNaturalWidth
  })
})

afterAll(() => {
  for (const name of ['complete', 'naturalWidth']) {
    Reflect.deleteProperty(HTMLImageElement.prototype, name)
  }
})

const cover = (name: string, onLoad: () => void) => (
  <CachedImage
    src={`https://example.com/${name}.jpg`}
    alt="cover"
    onLoad={onLoad}
  />
)

describe('CachedImage', () => {
  it('marks an already-complete cached image as loaded on mount', () => {
    mockComplete = true
    mockNaturalWidth = 315
    const onLoad = jest.fn()

    const { getByAltText } = render(cover('cover', onLoad))

    const img = getByAltText('cover')
    expect(img.className).toContain('loaded')
    expect(img.className).not.toContain('loading')
    expect(onLoad).toHaveBeenCalledTimes(1)
    expect(onLoad.mock.calls[0][0].currentTarget).toBe(img)
  })

  it('does not call onLoad twice when the load event arrives after the cached check', () => {
    mockComplete = true
    mockNaturalWidth = 315
    const onLoad = jest.fn()

    const { getByAltText } = render(cover('cover', onLoad))

    fireEvent.load(getByAltText('cover'))

    expect(onLoad).toHaveBeenCalledTimes(1)
  })

  it('stays loading until the load event fires for a pending image', () => {
    const onLoad = jest.fn()

    const { getByAltText } = render(cover('cover', onLoad))

    const img = getByAltText('cover')
    expect(img.className).toContain('loading')
    expect(onLoad).not.toHaveBeenCalled()

    fireEvent.load(img)

    expect(img.className).toContain('loaded')
    expect(onLoad).toHaveBeenCalledTimes(1)
  })

  it('does not mark a complete but broken image (naturalWidth 0) as loaded', () => {
    mockComplete = true
    mockNaturalWidth = 0
    const onLoad = jest.fn()

    const { getByAltText } = render(cover('cover', onLoad))

    expect(getByAltText('cover').className).toContain('loading')
    expect(onLoad).not.toHaveBeenCalled()
  })

  it('marks the new image as loaded when src changes to an already-cached one', () => {
    const onLoad = jest.fn()

    const { getByAltText, rerender } = render(cover('first', onLoad))
    expect(getByAltText('cover').className).toContain('loading')

    mockComplete = true
    mockNaturalWidth = 315
    rerender(cover('second', onLoad))

    expect(getByAltText('cover').className).toContain('loaded')
    expect(onLoad).toHaveBeenCalledTimes(1)
  })
})
