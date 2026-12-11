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
    startedBetween: (from, until) => timestamp > from && timestamp <= until,
    endedBetween: (from, until) => endedAt > from && endedAt <= until,
    timeInProgress: (from, until) => Math.max(0, Math.min(endedAt, until) - Math.max(timestamp, from)),
    leadTime: () => endedAt - timestamp,
  }
}

// Besides the totals, the iteration measures what Little's Law relates: average WIP, throughput and lead time.
// Each is measured on its own, so they only agree (WIP = throughput x lead time) while the system is stable: about as
// many cards come in as go out. They cover the second half of the iteration, to leave out the start-up, and count
// every card that leaves the board, done or rejected.
const IterationStats = (iterationId, details) => {
  const startTime = details.timestamp
  let halfTime = startTime + details.duration / 2
  const tasks = []

  const findTask = ({ taskId }) => tasks.find((t) => t.taskId === taskId)
  const startTask = (details) => tasks.push(Task(details))
  const finishTask = (details) => findTask(details).finish(details.timestamp)
  const rejectTask = (details) => findTask(details).reject(details.timestamp)
  // An iteration can be stopped early
  const finishIteration = ({ timestamp }) => (halfTime = startTime + (timestamp - startTime) / 2)

  const defects = () => tasks.filter((t) => t.rejected()).length
  const success = () => tasks.filter((t) => t.done()).length
  const total = () => success() + defects()

  // The measurements from half-time until now, or null before half-time. Times are in minutes
  const flow = (now) => {
    if (!(now > halfTime)) return null

    const ended = tasks.filter((t) => t.endedBetween(halfTime, now))
    const sum = (numbers) => numbers.reduce((total, number) => total + number, 0)
    const elapsed = now - halfTime

    return {
      cardsIn: tasks.filter((t) => t.startedBetween(halfTime, now)).length,
      cardsOut: ended.length,
      averageWip: sum(tasks.map((t) => t.timeInProgress(halfTime, now))) / elapsed,
      throughput: ended.length / (elapsed / MINUTE),
      // Measured from the cards that left the board: null as long as there are none
      leadTime: ended.length === 0 ? null : sum(ended.map((t) => t.leadTime())) / ended.length / MINUTE,
    }
  }

  return {
    iterationId,
    defects,
    success,
    total,
    flow,
    startTask,
    finishTask,
    rejectTask,
    finishIteration,
  }
}

const initialize = () => {
  const $container = document.getElementById('iterations-stats-container')
  const $template = document.getElementById('iteration-stats-template')
  if (!($container && $template)) return

  // The board page shows only throughput and lead time until its button shows the rest of the stats, and the charts
  const $toggleDetails = document.getElementById('toggle-details')

  const applyAdvancedView = (visible) => {
    document
      .querySelectorAll('.stats-advanced.collapse, .toggle-chart.collapse')
      .forEach((element) => element.classList.toggle('show', visible))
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
    $currentIteration.querySelector(`.total`).textContent = currentIteration.total()
    $currentIteration.querySelector(`.defects`).textContent = currentIteration.defects()
    $currentIteration.querySelector(`.success`).textContent = currentIteration.success()

    const flow = currentIteration.flow(detail.timestamp)
    const show = (selector, text) => ($currentIteration.querySelector(selector).textContent = text)
    show('.cards-in-out', flow ? `${flow.cardsIn} / ${flow.cardsOut}` : '-')
    show('.wip', flow ? round(flow.averageWip, 2) : '-')
    show('.throughput', flow ? round(flow.throughput, 2) : '-')
    show('.lead-time', flow && flow.leadTime !== null ? round(flow.leadTime, 2) : '-')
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
  document.addEventListener('IterationFinished', ({ detail }) => {
    currentIteration.finishIteration(detail)
    updateIteration(detail)
  })
}

module.exports = {
  initialize,
  IterationStats,
}
