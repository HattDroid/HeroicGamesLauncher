import { getFolderSize } from '../../utilities'
import { testSkipOnWindows } from 'backend/__tests__/skip'

jest.mock('backend/logger')

// run test
describe('Utilities - Rest', () => {
  testSkipOnWindows('get folder size successful', () => {
    const size = getFolderSize('.')
    expect(typeof size).toBe('number')
    expect(size).not.toBeNaN()
    expect(size).not.toBeNull()
    expect(size).toBeGreaterThan(0)
  })

  testSkipOnWindows(
    'get folder size of non existing folder returns NaN',
    () => {
      const size = getFolderSize('./not_existing')
      expect(typeof size).toBe('number')
      expect(size).toBeNaN()
    }
  )
})
