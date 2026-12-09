const leadTimeProjection = require('../src/LeadTimeProjection')

it('meets the frozen scope after WIP / throughput seconds', () => {
  // 100 created, 19 done and 3 rejected after 120s: WIP 78 at 19 / 120 tasks per second
  const projection = leadTimeProjection({ now: 120, created: 100, done: 19, rejected: 3 })

  expect(projection.leadTime).toBeCloseTo(492.63, 2)
  expect(projection.finished).toEqual({ x: 120, y: 22 })
  expect(projection.scope).toEqual({ x: 120, y: 100 })
  expect(projection.meet.x).toBeCloseTo(612.63, 2)
  expect(projection.meet.y).toBe(100)
})

it('counts only done tasks for the throughput, but rejected tasks leave the WIP', () => {
  const projection = leadTimeProjection({ now: 60, created: 10, done: 2, rejected: 4 })

  // WIP 4 at 2 / 60 tasks per second
  expect(projection.leadTime).toBe(120)
})

it('has no projection before the first task is done', () => {
  expect(leadTimeProjection({ now: 30, created: 10, done: 0, rejected: 2 })).toBeNull()
})

it('has no projection when nothing is in progress', () => {
  expect(leadTimeProjection({ now: 30, created: 5, done: 5, rejected: 0 })).toBeNull()
})

it('has no projection at the very start', () => {
  expect(leadTimeProjection({ now: 0, created: 0, done: 0, rejected: 0 })).toBeNull()
})
