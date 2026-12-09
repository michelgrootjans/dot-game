const taskAge = require('../src/TaskAge')

const terminalBands = ['Done', 'Defects']

const created = (time, taskId) => ({ time, taskId, from: null, to: 'Backlog' })
const moved = (time, taskId, from, to) => ({ time, taskId, from, to })

const age = (moves, taskId, until) => taskAge({ terminalBands, moves, taskId, until })

it('has no age for a task that is not on the board', () => {
  expect(age([created(1, 'a')], 'x', 10)).toBeNull()
})

it('has no age for a task that is created after the given time', () => {
  expect(age([created(1, 'a'), created(5, 'b')], 'b', 3)).toBeNull()
})

it('is the time since creation while the task is in progress', () => {
  const moves = [created(2, 'a'), moved(4, 'a', 'Backlog', 'Dev')]
  expect(age(moves, 'a', 10)).toEqual({ seconds: 8, finished: false })
})

it('is the lead time once the task is done', () => {
  const moves = [created(2, 'a'), moved(4, 'a', 'Backlog', 'Dev'), moved(7, 'a', 'Dev', 'Done')]
  expect(age(moves, 'a', 10)).toEqual({ seconds: 5, finished: true })
})

it('is the lead time once the task is rejected', () => {
  const moves = [created(2, 'a'), moved(6, 'a', 'Backlog', 'Defects')]
  expect(age(moves, 'a', 10)).toEqual({ seconds: 4, finished: true })
})

it('keeps the first arrival in a terminal band when the task moves within it', () => {
  const moves = [created(2, 'a'), moved(6, 'a', 'Backlog', 'Done'), moved(8, 'a', 'Done', 'Done')]
  expect(age(moves, 'a', 10)).toEqual({ seconds: 4, finished: true })
})

it('ignores the moves after the given time', () => {
  const moves = [created(2, 'a'), moved(6, 'a', 'Backlog', 'Done')]
  expect(age(moves, 'a', 5)).toEqual({ seconds: 3, finished: false })
})
