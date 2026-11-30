const { CreateGame } = require('../application/api/commands/game')
const initialState = require('../application/domain/initial-state')
const TestApplication = require('./TestApplication')
const {DEFAULT_TASK_NAMES} = require("../application/domain/defaults");

describe('Game', () => {
  let application = undefined

  beforeEach(() => {
    application = TestApplication()
    jest.useFakeTimers()
  })

  it('defaults to 5 players', () => {
    application.execute(CreateGame({ gameId: 'g1' }))
    expect(application.findGame('g1')).toMatchObject(initialState({taskNames: DEFAULT_TASK_NAMES}))
  })

  it('can initialize with 5 players', () => {
    application.execute(CreateGame({ gameId: 'g1', taskNames: ['t1', 't2', 't3', 't4'] }))
    expect(application.findGame('g1')).toMatchObject(initialState({taskNames: ['t1', 't2', 't3', 't4']}))
  })

  it('can initialize with 4 players', () => {
    application.execute(CreateGame({ gameId: 'g1', taskNames: ['t1', 't2', 't3', 't4'] }))
    expect(application.findGame('g1')).toMatchObject(initialState({taskNames: ['t1', 't2', 't3', 't4']}))
  })

})
