/**
 * @jest-environment jsdom
 */
import fallbackCard from 'frontend/assets/fallback_card.jpg'
import EpicLogo from 'frontend/assets/epic-logo.svg?react'

it('maps plain assets to urls and ?react assets to components', () => {
  expect(typeof fallbackCard).toBe('string')
  expect(typeof EpicLogo).toBe('function')
})
