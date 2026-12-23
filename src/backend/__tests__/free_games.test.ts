import { parseFeed } from '../discounts/free_games'

jest.mock('backend/ipc', () => ({
  addHandler: jest.fn(),
  addListener: jest.fn(),
  sendFrontendMessage: jest.fn()
}))

const entry = `<entry>
  <id>https://feed.eikowagenknecht.com/lootscraper/11129</id>
  <title>Epic Games (Game, PC) - Fortune &amp; Seller</title>
    <content type="xhtml"><div><img src="https://cdn1.epicgames.com/fortune.jpg?a=1&#x26;b=2" /><ul><li><b>Offer valid from:</b> 2026-12-23 16:00</li><li><b>Offer valid to:</b> 2026-12-24 16:00</li></ul></div></content>
  <link href="https://store.epicgames.com/en-US/p/fortune-seller-218103"/>
</entry>`

describe('parseFeed', () => {
  it('reads the offers', () => {
    const feed = `<feed><title>Free</title>${entry}</feed>`
    expect(parseFeed(feed, 'epic')).toEqual([
      {
        id: 'https://feed.eikowagenknecht.com/lootscraper/11129',
        store: 'epic',
        title: 'Fortune & Seller',
        url: 'https://store.epicgames.com/en-US/p/fortune-seller-218103',
        image: 'https://cdn1.epicgames.com/fortune.jpg?a=1&b=2',
        until: '2026-12-24T16:00Z'
      }
    ])
  })

  it('has nothing to show for a store without offers', () => {
    expect(parseFeed('<feed><title>Free</title></feed>', 'gog')).toEqual([])
  })

  it('skips offers whose link is not a web page', () => {
    const feed = entry.replace('https://store.', 'file://store.')
    expect(parseFeed(feed, 'epic')).toEqual([])
  })
})
