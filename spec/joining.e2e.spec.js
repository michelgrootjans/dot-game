/**
 * @jest-environment node
 */
const http = require('http')
const { io } = require('socket.io-client')

// End-to-end wiring for docs/joining-and-reconnecting.md: session cookie, /join redirects, socket handshake.
// The joining rules themselves are specified in joining.spec.js.
describe('Joining and reconnecting over HTTP and sockets', () => {
  let server
  let baseUrl
  let gameId
  const sockets = []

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

  // Minimal HTTP client: no redirect following, returns status, location and the session cookie
  const request = (method, path, cookie = '') =>
    new Promise((resolve, reject) => {
      http
        .request(`${baseUrl}${path}`, { method, headers: { cookie } }, (response) => {
          response.resume()
          resolve({
            status: response.statusCode,
            location: response.headers.location,
            setCookie: (response.headers['set-cookie'] || [])[0],
          })
        })
        .on('error', reject)
        .end()
    })
  const freeColumn = (columnId) => request('POST', `/api/games/${gameId}/columns/${columnId}/free`)

  afterEach(() => sockets.splice(0).forEach((socket) => socket.disconnect()))

  // A phone: a browser with its own cookie jar
  const Phone = () => {
    let cookie = ''
    const get = async (path) => {
      const response = await request('GET', path, cookie)
      if (response.setCookie) cookie = response.setCookie.split(';')[0]
      return response
    }
    const scan = async (path = `/games/${gameId}/join`) => {
      let response = await get(path)
      while (response.status === 302) {
        path = response.location
        response = await get(path)
      }
      return path
    }
    const openSocket = (columnId) =>
      new Promise((resolve) => {
        const socket = io(baseUrl, {
          query: { gameId, workColumnId: columnId },
          extraHeaders: { cookie },
          transports: ['websocket'],
          reconnection: false,
        })
        sockets.push(socket)
        const messages = []
        socket.on('message', (event) => messages.push(event))
        socket.on('replay', () => setTimeout(() => resolve({ socket, messages }), 50))
      })
    return { scan, openSocket }
  }

  const columnTaken = ({ messages }) => messages.some((m) => m.type === 'ColumnTaken')
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50))

  it('a phone that scans the QR code is assigned the first free column', async () => {
    const bob = Phone()
    const alice = Phone()

    expect(await bob.scan()).toBe(`/games/${gameId}/c1`)
    expect(await alice.scan()).toBe(`/games/${gameId}/c2`)
  })

  it('a phone that was switched off reconnects to its own column, even when an earlier column is free', async () => {
    const bob = Phone()
    const alice = Phone()
    await bob.scan()
    const alicePage = await alice.scan()
    const bobSocket = await bob.openSocket('c1')
    const aliceSocket = await alice.openSocket('c2')

    aliceSocket.socket.disconnect()
    bobSocket.socket.disconnect()
    await settle()

    const reconnected = await alice.openSocket('c2')
    expect(columnTaken(reconnected)).toBe(false)
    expect(await alice.scan()).toBe(alicePage)
  })

  it('a stranger cannot take a held column, by URL or by socket', async () => {
    const bob = Phone()
    await bob.scan()
    const mallory = Phone()

    expect(await mallory.scan(`/games/${gameId}/c1`)).toBe(`/games/${gameId}/c2`)
    expect(columnTaken(await mallory.openSocket('c1'))).toBe(true)
  })

  it('when the game is full, a newcomer sees the full page until the facilitator frees a column', async () => {
    const players = [Phone(), Phone(), Phone(), Phone(), Phone()]
    for (const player of players) await player.scan()
    const frank = Phone()

    expect(await frank.scan()).toBe(`/games/${gameId}/full`)

    await freeColumn('c4')

    expect(await frank.scan()).toBe(`/games/${gameId}/c4`)
  })

  it('the player of a freed column is sent back to /join', async () => {
    const carol = Phone()
    await carol.scan()
    const page = await carol.openSocket('c1')

    await freeColumn('c1')
    await settle()

    expect(page.messages).toContainEqual({ type: 'ColumnFreed', gameId, columnId: 'c1' })
  })

  it('the facilitator can watch any column from the board, without taking it', async () => {
    const bob = Phone()
    await bob.scan()
    const facilitator = Phone()

    expect(await facilitator.scan(`/games/${gameId}/c1?watch`)).toBe(`/games/${gameId}/c1?watch`)
    expect(await facilitator.scan(`/games/${gameId}/c4?watch`)).toBe(`/games/${gameId}/c4?watch`)
    expect(await Phone().scan()).toBe(`/games/${gameId}/c2`)
  })

  it('the session cookie survives the browser being closed during the debrief', async () => {
    const response = await request('GET', `/games/${gameId}/join`)
    expect(response.setCookie).toMatch(/Expires=/)
  })
})
