import { quoteIfNecessary, removeQuoteIfNecessary } from '../utils'

jest.mock('electron')
jest.mock('../logger')
jest.mock('../dialog/dialog')

test.each([
  ['path/without/spaces', 'path/without/spaces'],
  ['path/with /spaces', '"path/with /spaces"'],
  ['"path/quoted/without/spaces"', '"path/quoted/without/spaces"'],
  ['"path/quoted/with /spaces"', '"path/quoted/with /spaces"']
])('quoteIfNecessary turns %s into %s', (input, output) =>
  expect(quoteIfNecessary(input)).toBe(output)
)

test.each([
  ['path/without/quotes', 'path/without/quotes'],
  ['"path/with/quotes"', 'path/with/quotes']
])('removeQuoteIfNecessary turns %s into %s', (input, output) =>
  expect(removeQuoteIfNecessary(input)).toBe(output)
)
