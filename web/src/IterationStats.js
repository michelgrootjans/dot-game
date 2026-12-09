const round = (number, decimalPlaces) => {
  const factorOfTen = Math.pow(10, decimalPlaces)
  return Math.round(number * factorOfTen) / factorOfTen
}

const Task = (task) => {
  const taskId = task.taskId
  let state = 'in-progress'

  const finish = () => (state = 'done')
  const reject = () => (state = 'rejected')

  return {
    taskId,
    done: () => state === 'done',
    rejected: () => state === 'rejected',
    inProgress: () => state === 'in-progress',
    finish,
    reject,
  }
}

const IterationStats = (iterationId, details) => {
  const startTime = details.timestamp
  const tasks = []

  // The area under the WIP curve (tasks × milliseconds) up to the last event: WIP only changes on events
  let wipArea = 0
  let lastTimestamp = startTime
  const wipAreaUntil = (now) => wipArea + wip() * (now - lastTimestamp)
  const advanceTo = ({ timestamp }) => {
    wipArea = wipAreaUntil(timestamp)
    lastTimestamp = timestamp
  }

  const startTask = (details) => {
    advanceTo(details)
    tasks.push(Task(details))
  }
  const finishTask = (details) => {
    advanceTo(details)
    tasks.find((t) => t.taskId === details.taskId).finish()
  }
  const rejectTask = (details) => {
    advanceTo(details)
    tasks.find((t) => t.taskId === details.taskId).reject()
  }

  const finishIteration = (details) => {}
  const tasksDone = () => tasks.filter((t) => t.done())
  const tasksRejected = () => tasks.filter((t) => t.rejected())
  const tasksInProgress = () => tasks.filter((t) => t.inProgress())

  const wip = () => tasksInProgress().length
  const defects = () => tasksRejected().length
  const success = () => tasksDone().length
  const total = () => success() + defects()

  const throughput = (now) => (60 * 1000 * success()) / (now - startTime)
  // Little's Law: the average WIP since the start over the throughput, in seconds. The throughput counts only done
  // tasks, so every rejected task makes the lead time per good delivery longer. The elapsed time cancels out.
  const averageWip = (now) => wipAreaUntil(now) / (now - startTime)
  const leadTime = (now) => (success() === 0 ? Infinity : (60 * averageWip(now)) / throughput(now))

  return {
    iterationId,
    defects,
    success,
    total,
    wip,
    throughput,
    leadTime,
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
    $currentIteration.querySelector(`.wip`).textContent = currentIteration.wip()
    $currentIteration.querySelector(`.throughput`).textContent = round(currentIteration.throughput(detail.timestamp), 2)
    $currentIteration.querySelector(`.lead-time`).textContent = round(currentIteration.leadTime(detail.timestamp), 1)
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
