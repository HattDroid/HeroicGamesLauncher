/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'

import { TableInput } from '..'

const longKey = '/home/some-user/.local/bin/a-rather-long-wrapper-script'
const longValue = '--some-option="a path with spaces/and a long argument"'

function renderTableInput() {
  return render(
    <TableInput
      label="Wrapper command:"
      htmlId="wrapperOptions"
      header={{ key: 'Wrapper', value: 'Arguments' }}
      rows={[{ key: longKey, value: longValue }]}
      onChange={jest.fn()}
    />
  )
}

describe('TableInput row tooltip', () => {
  it('exposes the full truncated key and value as title', () => {
    const { container } = renderTableInput()

    expect(
      container.querySelector('.tableFieldWrapper__key')?.getAttribute('title')
    ).toBe(longKey)
    expect(
      container
        .querySelector('.tableFieldWrapper__value')
        ?.getAttribute('title')
    ).toBe(longValue)
  })

  it('exposes the full value as title on the inputs when editing', () => {
    renderTableInput()

    fireEvent.click(screen.getByTitle('Edit'))

    expect(screen.getByDisplayValue(longKey).getAttribute('title')).toBe(
      longKey
    )
    expect(screen.getByDisplayValue(longValue).getAttribute('title')).toBe(
      longValue
    )
  })
})
