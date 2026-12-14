/**
 * @jest-environment jsdom
 */
const fs = require('fs')
const path = require('path')
const { IterationStats, initialize } = require('../src/IterationStats')

const MINUTE = 60 * 1000
const at = (minutes, details = {}) => ({ timestamp: minutes * MINUTE, ...details })

const iteration = () => {
  const stats = IterationStats(1, at(0))
  return {
    start: (taskId, minutes) => stats.startTask(at(minutes, { taskId })),
    finish: (taskId, minutes) => stats.finishTask(at(minutes, { taskId })),
    reject: (taskId, minutes) => stats.rejectTask(at(minutes, { taskId })),
    flow: (minutes) => stats.flow(minutes * MINUTE),
    stats,
  }
}

describe('flow', () => {
  it('is unknown as long as no card left the board', () => {
    const { start, flow } = iteration()
    start('a', 0)

    expect(flow(0)).toBeNull()
    expect(flow(1)).toBeNull()
  })

  it('measures the iteration so far when the board is empty', () => {
    // 1 and 2 minutes on the board
    const { start, finish, flow } = iteration()
    start('a', 0)
    finish('a', 1)
    start('b', 1)
    finish('b', 3)

    expect(flow(3)).toEqual({ averageWip: 1, throughput: 2 / 3, leadTime: 1.5 })
    expect(flow(4)).toEqual({ averageWip: 0.75, throughput: 0.5, leadTime: 1.5 })
  })

  it('drains the board at the throughput so far', () => {
    // 1 card out in 2 minutes leaves 2 cards to drain in 4 minutes. On the board: 1 + 2 + 2 minutes so far, then a
    // triangle of 2 cards x 4 minutes / 2
    const { start, finish, flow } = iteration()
    start('a', 0)
    start('b', 0)
    start('c', 0)
    finish('a', 1)

    expect(flow(2)).toEqual({ averageWip: 1.5, throughput: 0.5, leadTime: 3 })
  })

  it('counts rejected cards as leaving the board', () => {
    const { start, finish, reject, flow, stats } = iteration()
    start('a', 0)
    start('b', 0)
    finish('a', 1)
    reject('b', 2)

    expect(flow(2)).toEqual({ averageWip: 1.5, throughput: 1, leadTime: 1.5 })
    expect([stats.success(), stats.defects()]).toEqual([1, 1])
  })

  it('shows the share of the cards that left the board as a success', () => {
    const { start, finish, reject, stats } = iteration()
    expect(stats.successRate()).toBeNull()

    ;['a', 'b', 'c', 'd'].forEach((taskId) => start(taskId, 0))
    finish('a', 1)
    finish('b', 1)
    finish('c', 1)
    reject('d', 1)

    expect(stats.successRate()).toBe(0.75)
  })

  it('ignores cards that come in later', () => {
    const { start, finish, flow } = iteration()
    start('a', 0)
    finish('a', 1)
    start('b', 3)

    expect(flow(2)).toEqual({ averageWip: 0.5, throughput: 0.5, leadTime: 1 })
  })
})

describe("Little's Law", () => {
  const holds = ({ averageWip, throughput, leadTime }) => expect(averageWip).toBeCloseTo(throughput * leadTime, 10)

  it('holds when as many cards come in as go out', () => {
    // A card comes in every 0.1 minute, and each takes 0.5 minute
    const { start, finish, flow } = iteration()
    for (let i = 0; i < 20; i++) start(i, i / 10)
    for (let i = 0; i < 15; i++) finish(i, i / 10 + 0.5)

    holds(flow(2))
  })

  it('holds when cards come in faster than they go out', () => {
    // A card comes in every 0.1 minute, but only one leaves every 0.5 minute
    const { start, finish, flow } = iteration()
    for (let i = 0; i < 20; i++) start(i, i / 10)
    for (let i = 0; i < 3; i++) finish(i, i / 2 + 0.75)

    holds(flow(2))
  })
})

it('shows the flow in the table', () => {
  const partial = path.join(__dirname, '..', 'views', 'partials', 'iteration-stats.handlebars')
  document.body.innerHTML = fs.readFileSync(partial, 'utf8')
  initialize()
  const publish = (type, minutes, detail = {}) => document.dispatchEvent(new CustomEvent(type, { detail: at(minutes, detail) }))
  const shown = () => ['.wip', '.throughput', '.lead-time'].map((selector) => document.querySelector(`.iteration ${selector}`).textContent)

  publish('IterationStarted', 0, { iterationId: 'i1', duration: 4 * MINUTE })
  publish('TaskCreated', 0, { taskId: 'a' })
  publish('TaskCreated', 0, { taskId: 'b' })
  publish('TaskCreated', 0, { taskId: 'c' })
  expect(shown()).toEqual(['-', '-', '-'])

  publish('TaskRejected', 1, { taskId: 'a' })
  publish('IterationFinished', 2)
  expect(shown()).toEqual(['1.5', '0.5', '3'])
})
