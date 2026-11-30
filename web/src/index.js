import { io } from 'socket.io-client'
import CreateTask from './CreateTask'
import StartIteration from './StartIteration'
import ProgressBar from './ProgressBar'
import Columns from './Column'
import Charts from './Charts'
import Workspace from './Workspace'
import IterationStats from './IterationStats'
import Testing from './Testing'
import Players from './Players'
import IterationTimeline from './IterationTimeline'
import ColumnCounters from './ColumnCounters'

const $gameId = document.querySelector('[data-game-id]')

const getQuery = (gameId) => {
  const $workColumnId = document.querySelector('[data-work-column-id]')
  const workColumnId = $workColumnId?.dataset.workColumnId
  // Watching a player's screen from the board: follow the game without connecting as that column's player
  const watching = $workColumnId?.dataset.watching !== undefined

  return workColumnId && !watching ? { gameId, workColumnId } : { gameId }
}

const initializeGame = (gameId) => {
  StartIteration.initialize(gameId)
  CreateTask.initialize(gameId)
  Columns.initialize()
  Workspace.initialize()
  Testing.initialize()
  Charts.initialize(gameId)
  ProgressBar.initialize()
  IterationStats.initialize(gameId)
  Players.initialize(gameId)
  IterationTimeline.initialize()
  ColumnCounters.initialize()
}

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
