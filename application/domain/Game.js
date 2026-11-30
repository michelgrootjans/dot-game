const { v4: uuid } = require('uuid')

const { IterationStarted, IterationFinished } = require('../api/events/iteration')
const { TaskCreated, TaskMoved, TaskFinished, TaskRejected } = require('../api/events/task')
const { anyCardColor } = require('./Colors')
const { Puzzle } = require('./Puzzle')

const minutes = 60 * 1000

// A player column is owned by the player who joined it, until the facilitator frees it.
// Disconnecting (e.g. a phone switched off during the debrief) does not give up ownership.
const Column = (state) => {
  state.connections = state.connections || 0

  const isOpen = () => !state.ownerId
  const isOwnedBy = (playerId) => !!playerId && state.ownerId === playerId
  const claim = (playerId) => (state.ownerId = playerId)
  const connect = () => ++state.connections
  const disconnect = () => (state.connections = Math.max(0, state.connections - 1))
  const free = () => {
    state.ownerId = undefined
    state.connections = 0
  }
  const status = () => (isOpen() ? 'open' : state.connections > 0 ? 'connected' : 'disconnected')

  return {
    ...state,
    isOpen,
    isOwnedBy,
    claim,
    connect,
    disconnect,
    free,
    status,
  }
}

const Game = (state) => {
  const gameId = state.gameId
  const columns = state.columns.map(Column)

  const todoColumn = columns.find((column) => column.columnType === 'todo-column')
  const workColumns = columns.filter((column) => column.columnType === 'work-column')
  const testColumn = columns.find((column) => column.columnType === 'test-column')
  const doneColumn = columns.find((column) => column.columnType === 'done-column')
  const defectsColumn = columns.find((column) => column.columnType === 'fail-column')
  const playerColumns = [todoColumn, ...workColumns, testColumn]

  const puzzleColumns = columns.filter((column) => column.difficulty > 0)

  const isOpen = () => playerColumns.some((c) => c.isOpen())
  const findPlayerColumn = (columnId) => playerColumns.find((c) => c.columnId === columnId)
  const columnOwnedBy = (playerId) => playerColumns.find((c) => c.isOwnedBy(playerId))
  const isOwnedBy = (columnId, playerId) => findPlayerColumn(columnId)?.isOwnedBy(playerId) ?? false

  // Returns the player's own column, or claims the first open one. Undefined when the game is full.
  const joinAsPlayer = (playerId) => {
    const owned = columnOwnedBy(playerId)
    if (owned) return { columnId: owned.columnId, claimed: false }
    const open = playerColumns.find((c) => c.isOpen())
    if (!open) return { columnId: undefined, claimed: false }
    open.claim(playerId)
    return { columnId: open.columnId, claimed: true }
  }
  const connectPlayer = (playerId, columnId) => {
    const column = findPlayerColumn(columnId)
    if (!column?.isOwnedBy(playerId)) return { accepted: false }
    return { accepted: true, firstConnection: column.connect() === 1 }
  }
  const disconnectPlayer = (playerId, columnId) => {
    const column = findPlayerColumn(columnId)
    if (!column?.isOwnedBy(playerId)) return { accepted: false }
    return { accepted: true, lastConnection: column.disconnect() === 0 }
  }
  const freeColumn = (columnId) => {
    const column = findPlayerColumn(columnId)
    if (!column || column.isOpen()) return false
    column.free()
    return true
  }
  const seats = () => playerColumns.map((c) => ({ columnId: c.columnId, title: c.title, status: c.status() }))

  const findTask = (taskId) => state.tasks.find((t) => t.taskId === taskId)
  const findColumn = (columnId) => columns.find((c) => c.columnId === columnId)
  const inboxOf = (column) => {
    if (column === defectsColumn) return testColumn
    return columns.find((c) => c.nextColumnId === column.columnId)
  }
  const outboxOf = (work) => columns.find((c) => c.columnId === work.nextColumnId)

  const currentIteration = () => state.currentIteration
  const iterationIsRunning = () => currentIteration()
  const ids = () => ({ gameId, iterationId: currentIteration().iterationId })

  const startIteration = (iterationId = uuid(), duration = 5 * minutes, publish) => {
    if (iterationIsRunning()) return
    const startTime = Date.now()
    let iteration = { iterationId, duration: Number(duration), startTime }

    publish(IterationStarted({ ...state, ...iteration, gameId }))
    state.currentIteration = iteration
    state.tasks = []
  }

  const endIteration = (publish) => {
    if (!iterationIsRunning()) return
    const iteration = currentIteration()
    iteration.endTime = Date.now()
    iteration.actualDuration = iteration.endTime - iteration.startTime

    delete state.currentIteration
    publish(IterationFinished({ ...iteration, gameId }))
  }

  const createTask = (taskId, publish) => {
    if (!iterationIsRunning()) return

    const tasks = {}
    for (const column of puzzleColumns) {
      tasks[column.columnId] = Puzzle().generate(column.difficulty)
    }

    const task = {
      taskId,
      createdAt: (Date.now() - currentIteration().startTime),
      color: anyCardColor(),
      columnId: todoColumn.columnId,
      payload: { tasks },
    }
    state.tasks.push(task)
    publish(TaskCreated({ ...task, column: todoColumn, ...ids() }))
  }

  const moveTask = (command, publish) => {
    if (!iterationIsRunning()) return

    const task = findTask(command.taskId)
    if (command.payload) task.payload = { ...task.payload, ...command.payload }
    const column = findColumn(task.columnId)

    if (!column.nextColumnId) return

    const nextColumn = findColumn(column.nextColumnId)
    task.columnId = nextColumn.columnId
    task.lastMovementAt = (Date.now() - currentIteration().startTime)

    publish(TaskMoved({ ...task, from: column, to: nextColumn, ...ids() }))
    if (task.columnId === doneColumn.columnId) {
      task.finishedAt = (Date.now() - currentIteration().startTime)
      publish(TaskFinished({ ...task, column: doneColumn, ...ids() }))
    }
  }

  const rejectTask = (command, publish) => {
    if (!iterationIsRunning()) return

    const task = findTask(command.taskId)
    if (command.payload) task.payload = { ...task.payload, ...command.payload }
    const column = findColumn(task.columnId)

    task.columnId = defectsColumn.columnId
    task.finishedAt = (Date.now() - currentIteration().startTime)
    task.lastMovementAt = task.finishedAt

    publish(TaskMoved({ ...task, from: column, to: defectsColumn, ...ids() }))
    publish(TaskRejected({ ...task, column: defectsColumn, ...ids() }))
  }

  const findWork = (columnId) => {
    const work = findColumn(columnId)
    const inbox = inboxOf(work)
    const outbox = outboxOf(work)
    return { gameId, inbox, work, outbox, defects: defectsColumn }
  }

  const activeColumns = columns.filter((column) => ![doneColumn, defectsColumn].includes(column))

  const columnGroups = []
  let i = 0
  while (i < activeColumns.length) {
    const col = activeColumns[i]
    const next = activeColumns[i + 1]
    if (next && next.columnType === 'wait-column') {
      columnGroups.push({ main: col, wait: next })
      i += 2
    } else {
      columnGroups.push({ main: col, wait: null })
      i++
    }
  }

  return {
    ...state,
    activeColumns,
    columnGroups,
    endColumns: [doneColumn, defectsColumn],
    playerColumns,

    isOpen,
    isOwnedBy,
    joinAsPlayer,
    connectPlayer,
    disconnectPlayer,
    freeColumn,
    seats,

    startIteration,
    endIteration,
    createTask,
    moveTask,
    rejectTask,
    findWork,
  }
}
module.exports = Game
