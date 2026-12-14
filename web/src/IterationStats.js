const round = (number, decimalPlaces) => {
  const factorOfTen = Math.pow(10, decimalPlaces)
  return Math.round(number * factorOfTen) / factorOfTen
}

const MINUTE = 60 * 1000

const Task = ({ taskId, timestamp }) => {
  let state = 'in-progress'
  let endedAt = Infinity

  const end = (newState, at) => {
    state = newState
    endedAt = at
  }

  return {
    taskId,
    done: () => state === 'done',
    rejected: () => state === 'rejected',
    finish: (at) => end('done', at),
    reject: (at) => end('rejected', at),
    startedBy: (time) => timestamp <= time,
    endedBy: (time) => endedAt <= time,
    timeInProgress: (until) => Math.max(0, Math.min(endedAt, until) - timestamp),
  }
}

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0)

// Besides the rejected cards and the success rate, the iteration shows what Little's Law relates: average WIP, throughput and lead time. Little's
// Law holds exactly over a window that starts and ends with an empty board, because no card then straddles its edges:
// the area between the arrivals and the departures is both the WIP summed over time and the lead times summed over the
// cards. The board starts empty. To make it end empty, the stats pretend no more cards come in from now on, and the
// board drains at the throughput so far. Every card that leaves the board counts, done or rejected.
const IterationStats = (iterationId, details) => {
  const startTime = details.timestamp
  const tasks = []

  const findTask = ({ taskId }) => tasks.find((t) => t.taskId === taskId)
  const startTask = (details) => tasks.push(Task(details))
  const finishTask = (details) => findTask(details).finish(details.timestamp)
  const rejectTask = (details) => findTask(details).reject(details.timestamp)

  const defects = () => tasks.filter((t) => t.rejected()).length
  const success = () => tasks.filter((t) => t.done()).length
  // The share of the cards that left the board that made it to Done, or null as long as no card left the board
  const successRate = () => {
    const left = success() + defects()
    return left === 0 ? null : success() / left
  }

  // The iteration from its start until the board would be empty, or null as long as no card left the board.
  // Times are in minutes
  const flow = (now) => {
    const elapsed = now - startTime
    const created = tasks.filter((t) => t.startedBy(now))
    const finished = created.filter((t) => t.endedBy(now))
    if (!(elapsed > 0) || finished.length === 0) return null

    const wip = created.length - finished.length
    const drain = wip / (finished.length / elapsed)
    const emptyAt = elapsed + drain
    // The WIP drops in a straight line while the board drains: a triangle
    const area = sum(created.map((t) => t.timeInProgress(now))) + (wip * drain) / 2

    return {
      averageWip: area / emptyAt,
      // Equals the throughput so far, as the board drains at that rate
      throughput: created.length / (emptyAt / MINUTE),
      leadTime: area / created.length / MINUTE,
    }
  }

  return {
    iterationId,
    defects,
    success,
    successRate,
    flow,
    startTask,
    finishTask,
    rejectTask,
  }
}

const initialize = () => {
  const $container = document.getElementById('iterations-stats-container')
  const $template = document.getElementById('iteration-stats-template')
  if (!($container && $template)) return

  // The board page shows only throughput and lead time until its button shows the rest of the stats, and the charts
  const $toggleDetails = document.getElementById('toggle-details')

  const applyAdvancedView = (visible) => {
    document.querySelectorAll('.stats-advanced.collapse, .toggle-chart.collapse').forEach((element) => element.classList.toggle('show', visible))
  }

  let visible = !$toggleDetails
  if ($toggleDetails) {
    $toggleDetails.addEventListener('click', () => {
      visible = !visible
      $toggleDetails.textContent = visible ? 'Hide stats & charts' : 'Show stats & charts'
      $toggleDetails.setAttribute('aria-pressed', String(visible))
      applyAdvancedView(visible)
    })
  }

  const iterations = []
  let currentIteration = undefined
  let $currentIteration = undefined

  const renderIteration = (detail) => {
    $currentIteration = $template.content.firstElementChild.cloneNode(true)
    $currentIteration.dataset.iterationId = detail.iterationId
    $currentIteration.querySelector('.iteration-name').innerText = currentIteration.iterationId
    $container.append($currentIteration)
    applyAdvancedView(visible)
  }

  const updateIteration = (detail) => {
    const show = (selector, text) => ($currentIteration.querySelector(selector).textContent = text)
    const successRate = currentIteration.successRate()
    show('.defects', currentIteration.defects())
    show('.success', successRate === null ? '-' : `${Math.round(successRate * 100)}%`)

    const flow = currentIteration.flow(detail.timestamp)
    show('.wip', flow ? round(flow.averageWip, 2) : '-')
    show('.throughput', flow ? round(flow.throughput, 2) : '-')
    show('.lead-time', flow ? round(flow.leadTime, 2) : '-')
  }

  document.addEventListener('IterationStarted', ({ detail }) => {
    currentIteration = IterationStats(iterations.length + 1, detail)
    iterations.push(currentIteration)
    renderIteration(detail)
  })
  document.addEventListener('TaskCreated', ({ detail }) => {
    currentIteration.startTask(detail)
    updateIteration(detail)
  })
  document.addEventListener('TaskFinished', ({ detail }) => {
    currentIteration.finishTask(detail)
    updateIteration(detail)
  })
  document.addEventListener('TaskRejected', ({ detail }) => {
    currentIteration.rejectTask(detail)
    updateIteration(detail)
  })
  document.addEventListener('IterationFinished', ({ detail }) => updateIteration(detail))
}

module.exports = {
  initialize,
  IterationStats,
}
