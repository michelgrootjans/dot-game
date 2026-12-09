const { IterationStats } = require('../src/IterationStats')

const MINUTE = 60 * 1000
const at = (minutes, details = {}) => ({ timestamp: minutes * MINUTE, ...details })

it('has an infinite lead time before the first task is done', () => {
  const stats = IterationStats(1, at(0))
  stats.startTask(at(0, { taskId: 'a' }))

  expect(stats.leadTime(1 * MINUTE)).toBe(Infinity)
})

it('divides the average WIP by the throughput', () => {
  // WIP 1 from 0 to 1, 2 from 1 to 2, 1 from 2 to 4: area 5 task-minutes over 4 minutes, 2 done in 4 minutes,
  // which is 150 seconds: the mean of their lead times (2 and 3 minutes)
  const stats = IterationStats(1, at(0))
  stats.startTask(at(0, { taskId: 'a' }))
  stats.startTask(at(1, { taskId: 'b' }))
  stats.finishTask(at(2, { taskId: 'a' }))
  stats.finishTask(at(4, { taskId: 'b' }))

  expect(stats.leadTime(4 * MINUTE)).toBeCloseTo(150, 5)
})

it('matches the current WIP over the throughput when the WIP stays flat', () => {
  // WIP stays 2: one task arrives whenever one is done
  const stats = IterationStats(1, at(0))
  stats.startTask(at(0, { taskId: 'a' }))
  stats.startTask(at(0, { taskId: 'b' }))
  stats.finishTask(at(1, { taskId: 'a' }))
  stats.startTask(at(1, { taskId: 'c' }))
  stats.finishTask(at(2, { taskId: 'b' }))
  stats.startTask(at(2, { taskId: 'd' }))

  expect(stats.leadTime(2 * MINUTE)).toBeCloseTo((60 * stats.wip()) / stats.throughput(2 * MINUTE), 5)
  expect(stats.leadTime(2 * MINUTE)).toBeCloseTo(120, 5)
})

it('keeps counting the WIP until now', () => {
  // WIP 2 from 0 to 1, 1 from 1 to 3: area 4 task-minutes over 3 minutes, 1 done in 3 minutes
  const stats = IterationStats(1, at(0))
  stats.startTask(at(0, { taskId: 'a' }))
  stats.startTask(at(0, { taskId: 'b' }))
  stats.finishTask(at(1, { taskId: 'a' }))

  expect(stats.leadTime(3 * MINUTE)).toBeCloseTo(240, 5)
})

it('makes rejected tasks lengthen the lead time per good delivery', () => {
  // Both tasks spend 1 minute in the system, but only one is done: 2 task-minutes per good delivery
  const stats = IterationStats(1, at(0))
  stats.startTask(at(0, { taskId: 'a' }))
  stats.startTask(at(0, { taskId: 'b' }))
  stats.finishTask(at(1, { taskId: 'a' }))
  stats.rejectTask(at(1, { taskId: 'b' }))

  expect(stats.leadTime(1 * MINUTE)).toBeCloseTo(120, 5)
})
