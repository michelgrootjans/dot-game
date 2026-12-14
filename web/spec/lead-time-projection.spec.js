const leadTimeProjection = require('../src/LeadTimeProjection')

it('meets the frozen scope after WIP / throughput seconds', () => {
  // 100 created, 19 done and 3 rejected after 120s: WIP 78 at 22 / 120 tasks per second
  const projection = leadTimeProjection({ now: 120, created: 100, done: 19, rejected: 3 })

  expect(projection.leadTime).toBeCloseTo(425.45, 2)
  expect(projection.finished).toEqual({ x: 120, y: 22 })
  expect(projection.scope).toEqual({ x: 120, y: 100 })
  expect(projection.meet.x).toBeCloseTo(545.45, 2)
  expect(projection.meet.y).toBe(100)
})

it('counts rejected tasks as leaving, like the finished curve', () => {
  const projection = leadTimeProjection({ now: 60, created: 10, done: 2, rejected: 4 })

  // WIP 4 at 6 / 60 tasks per second
  expect(projection.leadTime).toBe(40)
})

it('has no projection before the first task leaves', () => {
  expect(leadTimeProjection({ now: 30, created: 10, done: 0, rejected: 0 })).toBeNull()
})

it('has no projection when nothing is in progress', () => {
  expect(leadTimeProjection({ now: 30, created: 5, done: 5, rejected: 0 })).toBeNull()
})

it('has no projection at the very start', () => {
  expect(leadTimeProjection({ now: 0, created: 0, done: 0, rejected: 0 })).toBeNull()
})
