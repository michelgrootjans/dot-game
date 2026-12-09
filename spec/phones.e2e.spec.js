/**
 * @jest-environment node
 */
const http = require('http')

// The presenter's phones page: the board with every player's phone underneath its column.
describe('The presenter phones page', () => {
  let server
  let baseUrl
  let gameId

  beforeAll(async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {})
    ;({ server } = require('../app'))
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
    baseUrl = `http://127.0.0.1:${server.address().port}`
  })

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve))
  })

  beforeEach(async () => {
    const response = await request('POST', '/games')
    gameId = response.location.split('/')[2]
  })

  const request = (method, path, cookie = '') =>
    new Promise((resolve, reject) => {
      http
        .request(`${baseUrl}${path}`, { method, headers: { cookie } }, (response) => {
          let body = ''
          response.setEncoding('utf8')
          response.on('data', (chunk) => (body += chunk))
          response.on('end', () => resolve({ status: response.statusCode, location: response.headers.location, body }))
        })
        .on('error', reject)
        .end()
    })

  const phoneSources = (html) => [...html.matchAll(/<iframe[^>]*src="([^"]+)"/g)].map((match) => match[1])
  const boardOf = (html) => html.slice(html.indexOf('<div id="board"'))
  const boardColumnIds = (html) => [...boardOf(html).matchAll(/data-column-id="([^"]+)"/g)].map((match) => match[1])

  it("shows every player's phone, watched and compact, in workflow order", async () => {
    const page = await request('GET', `/games/${gameId}/phones`)

    // Players get their columns in workflow order, each phone with its own session
    const playerPages = []
    for (let i = 0; i < 5; i++) playerPages.push((await request('GET', `/games/${gameId}/join`)).location)

    expect(page.status).toBe(200)
    expect(phoneSources(page.body)).toEqual(playerPages.map((path) => `${path}?watch&compact`))
  })

  it('shows the same board as the board page', async () => {
    const phones = await request('GET', `/games/${gameId}/phones`)
    const board = await request('GET', `/games/${gameId}`)

    expect(boardColumnIds(phones.body)).toEqual(boardColumnIds(board.body))
    expect(boardColumnIds(board.body).length).toBeGreaterThan(0)
  })

  it('leaves one board sub-column of space left of the board, for the backlog phone', async () => {
    const page = await request('GET', `/games/${gameId}/phones`)
    const subColumns = boardOf(page.body).match(/class="(board-sub-column|col board-column)/g).length

    expect(page.body).toContain(`--board-columns: ${subColumns}"`)
  })

  it('only has the start button and the minutes in its header, no stats or charts', async () => {
    const page = await request('GET', `/games/${gameId}/phones`)

    expect(page.body).toContain('id="start-iteration"')
    expect(page.body).toContain('id="iteration-length"')
    expect(page.body).not.toContain('id="cfd"')
    expect(page.body).not.toContain('iterations-stats-container')
  })

  it('does not take any column: the first player to scan still gets the first one', async () => {
    await request('GET', `/games/${gameId}/phones`)
    const join = await request('GET', `/games/${gameId}/join`)

    expect(join.location).toBe(`/games/${gameId}/c1`)
  })

  it('is linked from the invite page, but not from the board', async () => {
    const invite = await request('GET', `/games/${gameId}/invite`)
    const board = await request('GET', `/games/${gameId}`)

    expect(invite.body).toContain(`href="/games/${gameId}/phones"`)
    expect(board.body).not.toContain('/phones')
  })

  it('only shows what is needed to play on a compact phone, not on a real one', async () => {
    const compactClass = /<div class="container compact"/
    const join = await request('GET', `/games/${gameId}/join`)

    expect((await request('GET', `${join.location}?watch&compact`)).body).toMatch(compactClass)
    expect((await request('GET', `${join.location}?watch`)).body).not.toMatch(compactClass)
  })

  it('is not found for an unknown game', async () => {
    expect((await request('GET', '/games/unknown/phones')).status).toBe(404)
  })
})
