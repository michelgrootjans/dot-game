const { CreateGame } = require('../application/api/commands/game')
const { JoinGame, ConnectPlayer, DisconnectPlayer, FreeColumn } = require('../application/api/commands/player')
const TestApplication = require('./TestApplication')

// See docs/joining-and-reconnecting.md
//
// Player columns in a default game, in join order: c1 (todo), c2, c4, c6 (work), c8 (test)
describe('Joining and reconnecting', () => {
  let application

  beforeEach(() => {
    jest.useFakeTimers()
    application = TestApplication()
    application.execute(CreateGame({ gameId: 'g1' }))
  })

  // HTTP: scanning the QR code, or opening /join
  const join = (playerId) => application.execute(JoinGame({ gameId: 'g1', playerId }))
  // Socket: the column page connects / disconnects
  const connect = (playerId, columnId) => application.execute(ConnectPlayer({ gameId: 'g1', playerId, columnId }))
  const disconnect = (playerId, columnId) => application.execute(DisconnectPlayer({ gameId: 'g1', playerId, columnId }))
  // Facilitator: "Free this column" on the invite page
  const free = (columnId) => application.execute(FreeColumn({ gameId: 'g1', columnId }))

  const statusOf = (columnId) =>
    application
      .findGame('g1')
      .seats()
      .find((s) => s.columnId === columnId).status
  const joinAndConnect = (playerId) => {
    const columnId = join(playerId)
    connect(playerId, columnId)
    return columnId
  }
  const fillTheGame = () => ['bob', 'alice', 'carol', 'dave', 'erin'].map(joinAndConnect)

  it('players are assigned the free columns in order, starting with todo', () => {
    expect(fillTheGame()).toEqual(['c1', 'c2', 'c4', 'c6', 'c8'])
  })

  it('a game with every column taken is full', () => {
    fillTheGame()
    expect(join('frank')).toBeUndefined()
  })

  it('a player who joins again (refresh, rescan) keeps their column', () => {
    joinAndConnect('bob')
    joinAndConnect('alice')

    expect(join('alice')).toBe('c2')
  })

  it('a player who disconnects during the debrief gets their own column back, even when an earlier column is free', () => {
    // Round 1
    expect(joinAndConnect('bob')).toBe('c1')
    expect(joinAndConnect('alice')).toBe('c2')

    // Debrief: phones off
    disconnect('alice', 'c2')
    disconnect('bob', 'c1')

    // Round 2 prep: alice wakes up first
    expect(join('alice')).toBe('c2')
    expect(connect('alice', 'c2')).toBe(true)
  })

  it('a disconnected column stays held: a newcomer scanning during the debrief finds the game full', () => {
    fillTheGame()
    disconnect('alice', 'c2')

    expect(statusOf('c2')).toBe('disconnected')
    expect(join('frank')).toBeUndefined()
  })

  it('nobody can connect to a column they do not own', () => {
    joinAndConnect('bob')

    expect(connect('mallory', 'c1')).toBe(false)
    expect(connect('mallory', 'c2')).toBe(false)
    expect(statusOf('c2')).toBe('open')
  })

  it("a column stays connected while one of its owner's connections is still open", () => {
    // The phone wakes up and reconnects before the server notices the old socket is gone
    joinAndConnect('bob')
    connect('bob', 'c1')
    disconnect('bob', 'c1')

    expect(statusOf('c1')).toBe('connected')

    disconnect('bob', 'c1')
    expect(statusOf('c1')).toBe('disconnected')
  })

  it('the facilitator frees the column of a player who left, and the next newcomer gets it', () => {
    fillTheGame()
    disconnect('carol', 'c4')

    free('c4')

    expect(statusOf('c4')).toBe('open')
    expect(joinAndConnect('frank')).toBe('c4')
    expect(statusOf('c4')).toBe('connected')
  })

  it('a player whose column was given away is treated as a newcomer when they come back', () => {
    fillTheGame()
    disconnect('carol', 'c4')
    free('c4')
    joinAndConnect('frank')

    expect(connect('carol', 'c4')).toBe(false)
    expect(join('carol')).toBeUndefined()
  })

  it('the old owner disconnecting from a freed column does not affect the new owner', () => {
    fillTheGame()
    free('c4') // carol is still connected, e.g. the facilitator freed the wrong column
    joinAndConnect('frank')

    disconnect('carol', 'c4')

    expect(statusOf('c4')).toBe('connected')
  })

  it('publishes seat changes so the invite page can show them', () => {
    joinAndConnect('bob')
    disconnect('bob', 'c1')
    free('c1')

    expect(application.eventsFor('g1').map(({ type, columnId }) => ({ type, columnId }))).toEqual([
      { type: 'GameCreated', columnId: undefined },
      { type: 'PlayerJoined', columnId: 'c1' },
      { type: 'PlayerConnected', columnId: 'c1' },
      { type: 'PlayerDisconnected', columnId: 'c1' },
      { type: 'ColumnFreed', columnId: 'c1' },
    ])
  })
})
