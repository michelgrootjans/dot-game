const taskLifecycle = require('../src/TaskLifecycle')

// Stacked bottom to top, like the CFD: downstream columns at the bottom
const bands = ['Defects', 'Done', 'Dev', 'Backlog']
const terminalBands = ['Done', 'Defects']

const created = (time, taskId) => ({ time, taskId, from: null, to: 'Backlog' })
const moved = (time, taskId, from, to) => ({ time, taskId, from, to })

const lifecycle = (moves, taskId, until) => taskLifecycle({ bands, terminalBands, moves, taskId, until })

it('has no points for a task that is not on the board', () => {
  expect(lifecycle([created(1, 'a')], 'x', 10)).toEqual([])
})

it('has no points for a task that is created after the given time', () => {
  expect(lifecycle([created(1, 'a'), created(5, 'b')], 'b', 3)).toEqual([])
})

it('starts at the top of the stack when the task is created, and runs flat to the end while nothing moves', () => {
  const moves = [created(1, 'a'), created(2, 'b'), created(3, 'c')]
  expect(lifecycle(moves, 'b', 10)).toEqual([
    { x: 2, y: 2 },
    { x: 10, y: 2 },
  ])
})

it('puts a point on the top edge of the band the task arrives in', () => {
  const moves = [created(1, 'a'), created(2, 'b'), moved(4, 'a', 'Backlog', 'Dev'), moved(6, 'b', 'Backlog', 'Dev')]
  expect(lifecycle(moves, 'b', 10)).toEqual([
    { x: 2, y: 2 },
    { x: 6, y: 2 },
    { x: 10, y: 2 },
  ])
})

it('stays flat when a task that arrived earlier leaves the band first', () => {
  const moves = [created(1, 'a'), created(2, 'b'), created(3, 'c'), moved(5, 'a', 'Backlog', 'Dev')]
  // c is now second in the backlog, which sits on top of Dev (1)
  expect(lifecycle(moves, 'c', 10)).toEqual([
    { x: 3, y: 3 },
    { x: 10, y: 3 },
  ])
})

it('rises when a task that arrived later overtakes it', () => {
  const moves = [created(1, 'a'), created(2, 'b'), created(3, 'c'), moved(5, 'c', 'Backlog', 'Dev')]
  // c overtook a and b: the Dev band (1) now sits below them, so b is at 1 + 2
  expect(lifecycle(moves, 'b', 10)).toEqual([
    { x: 2, y: 2 },
    { x: 10, y: 3 },
  ])
})

it('slopes when the task overtakes others', () => {
  const moves = [created(1, 'a'), created(2, 'b'), moved(4, 'b', 'Backlog', 'Dev')]
  expect(lifecycle(moves, 'b', 10)).toEqual([
    { x: 2, y: 2 },
    { x: 4, y: 1 },
    { x: 10, y: 1 },
  ])
})

it('adds no point for a move within the same band, and keeps the order of arrival there', () => {
  const moves = [
    created(1, 'a'),
    created(2, 'b'),
    moved(3, 'a', 'Backlog', 'Dev'),
    moved(4, 'b', 'Backlog', 'Dev'),
    moved(5, 'b', 'Dev', 'Dev'),
  ]
  expect(lifecycle(moves, 'b', 10)).toEqual([
    { x: 2, y: 2 },
    { x: 4, y: 2 },
    { x: 10, y: 2 },
  ])
})

it('stops at the Done bump once the task is done', () => {
  const moves = [created(1, 'a'), created(2, 'b'), moved(3, 'a', 'Backlog', 'Done'), moved(6, 'a', 'Done', 'Done')]
  expect(lifecycle(moves, 'a', 10)).toEqual([
    { x: 1, y: 1 },
    { x: 3, y: 1 },
  ])
})

it('stops at the Defects bump once the task is rejected', () => {
  const moves = [
    created(1, 'a'),
    created(2, 'b'),
    moved(3, 'a', 'Backlog', 'Done'),
    moved(4, 'b', 'Backlog', 'Defects'),
  ]
  expect(lifecycle(moves, 'b', 10)).toEqual([
    { x: 2, y: 2 },
    { x: 4, y: 1 },
  ])
})

it('ignores the moves after the given time', () => {
  const moves = [created(1, 'a'), moved(4, 'a', 'Backlog', 'Dev'), moved(6, 'a', 'Dev', 'Done')]
  expect(lifecycle(moves, 'a', 5)).toEqual([
    { x: 1, y: 1 },
    { x: 4, y: 1 },
    { x: 5, y: 1 },
  ])
})
