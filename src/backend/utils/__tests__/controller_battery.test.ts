import { parseWindowsBatteries } from '../controller_battery'

describe('parseWindowsBatteries', () => {
  test('keeps the percentage of Bluetooth controllers', () => {
    expect(
      parseWindowsBatteries('[{"name":"Xbox Wireless Controller","percent":0}]')
    ).toEqual([
      { name: 'Xbox Wireless Controller', capacity: 0, status: 'Discharging' }
    ])
  })

  test('marks XInput levels as approximate', () => {
    expect(
      parseWindowsBatteries('[{"level":2,"name":"Xbox controller 1"}]\r\n')
    ).toEqual([
      {
        name: 'Xbox controller 1',
        capacity: 60,
        status: 'Discharging',
        approximate: true
      }
    ])
  })

  test.each(['', '[]', 'not json', '[{"percent":50}]', '{"level":9}'])(
    'reports nothing for %p',
    (output) => expect(parseWindowsBatteries(output)).toEqual([])
  )
})
