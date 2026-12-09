const { io } = require('socket.io-client')
const CreateTask = require('./CreateTask')
const StartIteration = require('./StartIteration')
const ProgressBar = require('./ProgressBar')
const Columns = require('./Column')
const Charts = require('./Charts')
const Workspace = require('./Workspace')
const IterationStats = require('./IterationStats')
const Testing = require('./Testing')
const Players = require('./Players')
const IterationTimeline = require('./IterationTimeline')
const ColumnCounters = require('./ColumnCounters')
const CardCascade = require('./CardCascade')

const $gameId = document.querySelector('[data-game-id]')

const getQuery = (gameId) => {
  const $workColumnId = document.querySelector('[data-work-column-id]')
  const workColumnId = $workColumnId?.dataset.workColumnId
  // Watching a player's screen from the board: follow the game without connecting as that column's player
  const watching = $workColumnId?.dataset.watching !== undefined

  return workColumnId && !watching ? { gameId, workColumnId } : { gameId }
}

const modules = [
  StartIteration,
  CreateTask,
  Columns,
  Workspace,
  Testing,
  Charts,
  ProgressBar,
  IterationStats,
  Players,
  IterationTimeline,
  ColumnCounters,
  CardCascade,
]

// Each module sets itself up on its own: a bug in one must not stop the page from following the game
const initializeGame = (gameId) =>
  modules.forEach((module) => {
    try {
      module.initialize(gameId)
    } catch (error) {
      console.error(error)
    }
  })

if ($gameId) {
  const gameId = $gameId.dataset.gameId

  const socket = io({ query: getQuery(gameId) })
  initializeGame(gameId)

  const publish = (event) => {
    console.log(event)
    document.dispatchEvent(new CustomEvent(event.type, { detail: event }))
  }

  const { workColumnId } = getQuery(gameId)
  const myColumnWasFreed = (event) => event.type === 'ColumnFreed' && event.columnId === workColumnId

  socket.on('message', (event) => {
    if (event.type === 'ColumnTaken' || myColumnWasFreed(event)) {
      window.location.href = `/games/${gameId}/join`
      return
    }
    publish(event)
  })
  socket.on('replay', (events) => events.forEach((event) => publish(event)))
}
