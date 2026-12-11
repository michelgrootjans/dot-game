/**
 * @jest-environment jsdom
 */
const fs = require('fs')
const path = require('path')
const { IterationStats, initialize } = require('../src/IterationStats')

const MINUTE = 60 * 1000
const at = (minutes, details = {}) => ({ timestamp: minutes * MINUTE, ...details })

// A 4 minute iteration, so its second half runs from minute 2 to 4
const iteration = () => {
  const stats = IterationStats(1, at(0, { duration: 4 * MINUTE }))
  return {
    start: (taskId, minutes) => stats.startTask(at(minutes, { taskId })),
    finish: (taskId, minutes) => stats.finishTask(at(minutes, { taskId })),
    reject: (taskId, minutes) => stats.rejectTask(at(minutes, { taskId })),
    end: (minutes) => stats.finishIteration(at(minutes)),
    flow: (minutes) => stats.flow(minutes * MINUTE),
    stats,
  }
}

describe('flow', () => {
  it('is unknown in the first half', () => {
    const { start, finish, flow } = iteration()
    start('a', 0)
    finish('a', 1)

    expect(flow(1)).toBeNull()
    expect(flow(2)).toBeNull()
  })

  it('has no lead time as long as no card left the board in the second half', () => {
    const { start, finish, flow } = iteration()
    start('a', 0)
    start('b', 0)
    finish('a', 1)

    expect(flow(3)).toMatchObject({ cardsOut: 0, throughput: 0, leadTime: null })
  })

  it('counts the cards that came in and went out in the second half', () => {
    const { start, finish, flow } = iteration()
    start('a', 0)
    start('b', 1)
    finish('a', 1)
    start('c', 2.5)
    start('d', 3)
    finish('b', 3)

    expect(flow(4)).toMatchObject({ cardsIn: 2, cardsOut: 1, throughput: 0.5 })
  })

  it('averages the WIP over the second half', () => {
    // WIP 1 from 2 to 3, 2 from 3 to 3.5, 1 from 3.5 to 4
    const { start, finish, flow } = iteration()
    start('a', 0)
    start('b', 3)
    finish('a', 3.5)

    expect(flow(4).averageWip).toBeCloseTo(1.25, 5)
  })

  it('measures the whole lead time of the cards that left in the second half', () => {
    // 3 minutes and 1 minute; the card that left in the first half does not count
    const { start, finish, flow } = iteration()
    start('early', 0)
    finish('early', 0.5)
    start('a', 0)
    start('b', 2.5)
    finish('a', 3)
    finish('b', 3.5)

    expect(flow(4).leadTime).toBeCloseTo(2, 5)
  })

  it('counts rejected cards like done cards', () => {
    const { start, finish, reject, flow, stats } = iteration()
    start('a', 1)
    start('b', 1)
    finish('a', 3)
    reject('b', 4)

    expect(flow(4)).toMatchObject({ cardsOut: 2, throughput: 1, leadTime: 2.5 })
    expect([stats.success(), stats.defects(), stats.total()]).toEqual([1, 1, 2])
  })

  it('takes the second half of the time played when the iteration stops early', () => {
    const { start, finish, end, flow } = iteration()
    start('a', 0)
    finish('a', 1.5)
    end(2)

    expect(flow(2)).toMatchObject({ cardsOut: 1, throughput: 1, averageWip: 0.5, leadTime: 1.5 })
  })
})

describe("Little's Law", () => {
  const predicted = ({ averageWip, throughput }) => averageWip / throughput

  it('holds when as many cards come in as go out', () => {
    // A card comes in every 0.1 minute, and each takes 0.5 minute
    const { start, finish, flow } = iteration()
    for (let i = 0; i < 40; i++) start(i, i / 10)
    for (let i = 0; i < 35; i++) finish(i, i / 10 + 0.5)

    expect(predicted(flow(4))).toBeCloseTo(flow(4).leadTime, 1)
  })

  it('does not hold when cards come in faster than they go out', () => {
    // A card comes in every 0.1 minute, but only one leaves every 0.5 minute
    const { start, finish, flow } = iteration()
    for (let i = 0; i < 40; i++) start(i, i / 10)
    for (let i = 0; i < 7; i++) finish(i, i / 2 + 0.75)

    expect(predicted(flow(4))).toBeGreaterThan(2 * flow(4).leadTime)
  })
})

it('shows the flow of the second half in the table', () => {
  const partial = path.join(__dirname, '..', 'views', 'partials', 'iteration-stats.handlebars')
  document.body.innerHTML = fs.readFileSync(partial, 'utf8')
  initialize()
  const publish = (type, minutes, detail = {}) => document.dispatchEvent(new CustomEvent(type, { detail: at(minutes, detail) }))
  const shown = () =>
    ['.cards-in-out', '.wip', '.throughput', '.lead-time'].map((selector) => document.querySelector(`.iteration ${selector}`).textContent)

  publish('IterationStarted', 0, { iterationId: 'i1', duration: 4 * MINUTE })
  publish('TaskCreated', 1, { taskId: 'a' })
  expect(shown()).toEqual(['-', '-', '-', '-'])

  publish('TaskCreated', 3, { taskId: 'b' })
  expect(shown()).toEqual(['1 / 0', '1', '0', '-'])

  publish('TaskRejected', 3.5, { taskId: 'a' })
  publish('IterationFinished', 4)
  expect(shown()).toEqual(['1 / 1', '1.25', '0.5', '2.5'])
})
