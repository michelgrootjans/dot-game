const {
  Chart,
  ArcElement,
  LineElement,
  BarElement,
  PointElement,
  BarController,
  BubbleController,
  DoughnutController,
  LineController,
  PieController,
  PolarAreaController,
  RadarController,
  ScatterController,
  CategoryScale,
  LinearScale,
  LogarithmicScale,
  RadialLinearScale,
  TimeScale,
  TimeSeriesScale,
  Decimation,
  Filler,
  Legend,
  Title,
  Tooltip,
  SubTitle,
} = require('chart.js')
Chart.register(
  ArcElement,
  LineElement,
  BarElement,
  PointElement,
  BarController,
  BubbleController,
  DoughnutController,
  LineController,
  PieController,
  PolarAreaController,
  RadarController,
  ScatterController,
  CategoryScale,
  LinearScale,
  LogarithmicScale,
  RadialLinearScale,
  TimeScale,
  TimeSeriesScale,
  Decimation,
  Filler,
  Legend,
  Title,
  Tooltip,
  SubTitle
)

const taskLifecycle = require('./TaskLifecycle')
const taskAge = require('./TaskAge')
const leadTimeProjection = require('./LeadTimeProjection')

const drawArrowHead = (ctx, from, to) => {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  ctx.beginPath()
  ctx.moveTo(to.x, to.y)
  ctx.lineTo(to.x - 8 * Math.cos(angle - Math.PI / 7), to.y - 8 * Math.sin(angle - Math.PI / 7))
  ctx.lineTo(to.x - 8 * Math.cos(angle + Math.PI / 7), to.y - 8 * Math.sin(angle + Math.PI / 7))
  ctx.closePath()
  ctx.fill()
}

// Draws the predicted lead time of the last task that arrived as Little's Law sees it: the scope frozen at its current height, the finished
// curve rising on at its average slope, and a labelled arrow along the scope up to where the two meet
const projectionPlugin = (state) => ({
  id: 'projection',
  afterDatasetsDraw(chart) {
    const { shown, projection, scopeColor, finishedColor } = state()
    if (!shown || !projection) return
    const { ctx, scales, chartArea } = chart
    const pixel = ({ x, y }) => ({ x: scales.x.getPixelForValue(x), y: scales.y.getPixelForValue(y) })
    const finished = pixel(projection.finished)
    const scope = pixel(projection.scope)
    const meet = pixel(projection.meet)

    ctx.save()
    // While the time axis stretches, the lines run off its right edge
    ctx.beginPath()
    ctx.rect(chartArea.left, chartArea.top - 20, chartArea.right - chartArea.left, chartArea.bottom - chartArea.top + 20)
    ctx.clip()
    ctx.lineWidth = 2
    ctx.setLineDash([6, 4])

    ctx.strokeStyle = scopeColor
    ctx.beginPath()
    ctx.moveTo(scope.x, scope.y)
    ctx.lineTo(meet.x, meet.y)
    ctx.stroke()

    ctx.strokeStyle = finishedColor
    ctx.beginPath()
    ctx.moveTo(finished.x, finished.y)
    ctx.lineTo(meet.x, meet.y)
    ctx.stroke()

    // The arrow runs just above the scope line, so both stay visible
    const arrowY = scope.y - 6
    const from = { x: scope.x, y: arrowY }
    const to = { x: meet.x, y: arrowY }
    ctx.setLineDash([])
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'black'
    ctx.fillStyle = 'black'
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
    drawArrowHead(ctx, from, to)
    drawArrowHead(ctx, to, from)

    ctx.font = '12px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    // In minutes, like the lead time in the stats, although the time axis is in seconds
    const minutes = Math.round((projection.leadTime / 60) * 100) / 100
    ctx.fillText(`${minutes} min`, (from.x + to.x) / 2, arrowY - 4)
    ctx.restore()
  },
})

// Draws the selected task's arrow over the bands: one arrow per segment, from bump to bump,
// labelled above with its lead time, or its age while it is still in progress
const lifecyclePlugin = {
  id: 'lifecycle',
  afterDatasetsDraw(chart, args, options) {
    const points = options.points?.() ?? []
    if (points.length < 2) return
    const { ctx, scales } = chart
    const pixels = points.map(({ x, y }) => ({ x: scales.x.getPixelForValue(x), y: scales.y.getPixelForValue(y) }))
    ctx.save()
    ctx.strokeStyle = 'black'
    ctx.fillStyle = 'black'
    ctx.lineWidth = 1.5
    for (let i = 1; i < pixels.length; i++) {
      const from = pixels[i - 1]
      const to = pixels[i]
      ctx.beginPath()
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(to.x, to.y)
      ctx.stroke()
      drawArrowHead(ctx, from, to)
    }

    const age = options.age?.()
    if (age) {
      const seconds = Math.round(age.seconds * 10) / 10
      const text = age.finished ? `lead time ${seconds} s` : `age ${seconds} s`
      ctx.font = '12px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      const halfWidth = ctx.measureText(text).width / 2
      const { left, right, top } = chart.chartArea
      const middle = (Math.min(...pixels.map((p) => p.x)) + Math.max(...pixels.map((p) => p.x))) / 2
      const x = Math.min(Math.max(middle, left + halfWidth), right - halfWidth)
      const y = Math.max(Math.min(...pixels.map((p) => p.y)) - 6, top + 14)
      ctx.fillText(text, x, y)
    }
    ctx.restore()
  },
}

const createDataset = (taskName, backgroundColor, borderColor) => ({
  label: taskName,
  type: 'line',
  data: [],
  fill: true,
  stepped: true,
  pointRadius: 0,
  backgroundColor: backgroundColor,
  borderColor: borderColor,
  borderWidth: 1,
})

const config = {
  type: 'line',
  data: {
    datasets: [],
  },
  options: {
    animation: false,
    // Fill the chart's fixed-height container: keeping the aspect ratio makes a wide chart grow taller and taller
    maintainAspectRatio: false,
    scales: {
      x: {
        type: 'linear',
        min: 0,
        suggestedMax: 60,
        ticks: { stepSize: 10, precision: 0 },
      },
      y: {
        type: 'linear',
        stacked: true,
        min: 0,
        suggestedMax: 10,
        ticks: { stepSize: 5 },
        title: {
          display: true,
          text: '#items',
          align: 'end',
        },
      },
    },
    plugins: {
      legend: {
        display: true,
        position: 'left',
        align: 'start',
        reverse: true,
      },
    },
  },
}

const Cfd = (context) => {
  const iterationData = {}
  let displayIterationId = null
  let selectedTaskId = null
  // The time the chart is drawn up to: its latest step, or the time scrubbed back to
  let shownUntil = 0

  const lifecyclePoints = () => {
    const data = iterationData[displayIterationId]
    if (!data || selectedTaskId === null) return []
    return taskLifecycle({
      bands: chart.data.datasets.map((ds) => ds.label),
      terminalBands: data.terminalBands,
      moves: data.moves,
      taskId: selectedTaskId,
      until: shownUntil,
    })
  }

  const selectedTaskAge = () => {
    const data = iterationData[displayIterationId]
    if (!data || selectedTaskId === null) return null
    return taskAge({ terminalBands: data.terminalBands, moves: data.moves, taskId: selectedTaskId, until: shownUntil })
  }

  // Little's Law at the time the chart is drawn up to, from the counts shown there
  let projection = null
  const projectAt = (data, record) => {
    if (!record) return null
    const sum = (bands) => bands.reduce((total, band) => total + (record[band] ?? 0), 0)
    return leadTimeProjection({
      now: shownUntil,
      created: sum(chart.data.datasets.map((ds) => ds.label)),
      done: sum(data.doneBands),
      rejected: sum(data.failBands),
    })
  }

  // The scope line takes the colour of the top band (the backlog), the projection that of the Done band
  const projectionState = () => {
    const doneBands = iterationData[displayIterationId]?.doneBands ?? []
    return {
      // Also while the axis shrinks back, so the lines slide out of view
      shown: leadTimeShown || frame !== null,
      projection,
      scopeColor: chart.data.datasets.at(-1)?.borderColor,
      finishedColor: chart.data.datasets.find((ds) => doneBands.includes(ds.label))?.borderColor,
    }
  }

  const chart = new Chart(context, {
    ...config,
    options: { ...config.options, plugins: { ...config.options.plugins, lifecycle: { points: lifecyclePoints, age: selectedTaskAge } } },
    plugins: [lifecyclePlugin, projectionPlugin(projectionState)],
  })

  // The lead time is only drawn on request: the time axis then stretches until the projection meets the scope
  let leadTimeShown = false
  // The animation frame stretching or shrinking the time axis, if any
  let frame = null
  const STRETCH_MILLISECONDS = 1500

  const endOfIteration = (data) => data.endSeconds ?? data.durationSeconds
  const targetMax = (data) =>
    leadTimeShown && projection ? Math.max(endOfIteration(data), Math.ceil(projection.meet.x / 10) * 10) : endOfIteration(data)

  const applyTimeAxis = (data, max) => {
    const x = chart.options.scales.x
    if (data.endSeconds === undefined && max === data.durationSeconds) {
      delete x.max
      x.suggestedMax = max
    } else {
      x.max = max
    }
    // Every 10 seconds while that fits, otherwise let Chart.js pick a step
    if (max <= 150) x.ticks.stepSize = 10
    else delete x.ticks.stepSize
    // Leave room above the scope for the lead time's arrow and label, also while the axis shrinks back
    const y = chart.options.scales.y
    const scope = projection?.scope.y ?? 0
    y.suggestedMax = (leadTimeShown || frame !== null) && projection ? Math.max(10, scope * 1.1, scope + 3) : 10
  }

  // Moves the time axis gradually from where it is to where it should be, following the target if it moves meanwhile
  const animateTimeAxis = () => {
    const data = iterationData[displayIterationId]
    if (frame !== null) cancelAnimationFrame(frame)
    if (!data) {
      frame = null
      return
    }
    const from = chart.scales.x.max
    let start = null
    const step = (now) => {
      start ??= now
      const progress = Math.min(1, (now - start) / STRETCH_MILLISECONDS)
      const eased = 1 - Math.pow(1 - progress, 3)
      const to = targetMax(data)
      frame = progress < 1 ? requestAnimationFrame(step) : null
      applyTimeAxis(data, progress < 1 ? from + (to - from) * eased : to)
      chart.update()
    }
    frame = requestAnimationFrame(step)
  }

  const showLeadTime = (shown) => {
    leadTimeShown = shown
    animateTimeAxis()
  }

  const recordSnapshot = (iterationId, timestamp) => {
    const data = iterationData[iterationId]
    data.history.push({ time: (timestamp - data.startTime) / 1000, ...data.counts })
  }

  const render = (iterationId, upToSeconds = Infinity) => {
    const data = iterationData[iterationId]
    if (!data) return
    const points = upToSeconds === Infinity ? data.history : data.history.filter((p) => p.time <= upToSeconds)
    chart.data.datasets.forEach((ds) => {
      ds.data = points.map((p) => ({ x: p.time, y: p[ds.label] ?? 0 }))
    })
    shownUntil = upToSeconds === Infinity ? data.history.at(-1)?.time ?? 0 : upToSeconds
    projection = projectAt(data, points.at(-1))
    // A running animation takes the new target along by itself
    if (frame === null) applyTimeAxis(data, targetMax(data))
    chart.update()
  }

  const initialize = (detail) => {
    if (frame !== null) cancelAnimationFrame(frame)
    frame = null
    displayIterationId = detail.iterationId
    iterationData[detail.iterationId] = {
      startTime: detail.startTime,
      counts: Object.fromEntries(detail.columns.map((c) => [c.taskName, 0])),
      history: [],
      moves: [],
      terminalBands: detail.columns.filter((c) => c.columnType === 'done-column' || c.columnType === 'fail-column').map((c) => c.taskName),
      doneBands: detail.columns.filter((c) => c.columnType === 'done-column').map((c) => c.taskName),
      failBands: detail.columns.filter((c) => c.columnType === 'fail-column').map((c) => c.taskName),
      durationSeconds: detail.duration / 1000,
      endSeconds: undefined,
    }
    selectedTaskId = null
    chart.data.datasets = detail.columns
      .filter((c) => c.columnType !== 'wait-column')
      .reverse()
      .map((c) => createDataset(c.taskName, c.backgroundColor, c.borderColor))
    recordSnapshot(detail.iterationId, detail.startTime)
    render(detail.iterationId)
  }

  const update = (iterationId) => {
    displayIterationId = iterationId
    render(iterationId)
  }

  const scrubTo = (iterationId, timestamp) => {
    const data = iterationData[iterationId]
    if (!data) return
    render(iterationId, (timestamp - data.startTime) / 1000)
  }

  document.addEventListener('TaskCreated', ({ detail }) => {
    const data = iterationData[detail.iterationId]
    if (!data) return
    data.counts[detail.column.taskName]++
    data.moves.push({ time: (detail.timestamp - data.startTime) / 1000, taskId: detail.taskId, from: null, to: detail.column.taskName })
    recordSnapshot(detail.iterationId, detail.timestamp)
    if (detail.iterationId === displayIterationId) render(detail.iterationId)
  })

  document.addEventListener('IterationFinished', ({ detail }) => {
    const data = iterationData[detail.iterationId]
    if (!data) return
    recordSnapshot(detail.iterationId, detail.endTime)
    // A fractional max (e.g. 120.001s) makes Chart.js space the ticks evenly up to it, giving 10.00008, 20.0002, ...
    data.endSeconds = Math.round(detail.actualDuration / 1000)
    if (detail.iterationId === displayIterationId) render(detail.iterationId)
  })

  document.addEventListener('TaskMoved', ({ detail }) => {
    const data = iterationData[detail.iterationId]
    if (!data) return
    data.counts[detail.from.taskName]--
    data.counts[detail.to.taskName]++
    data.moves.push({
      time: (detail.timestamp - data.startTime) / 1000,
      taskId: detail.taskId,
      from: detail.from.taskName,
      to: detail.to.taskName,
    })
    recordSnapshot(detail.iterationId, detail.timestamp)
    if (detail.iterationId === displayIterationId) render(detail.iterationId)
  })

  const clear = () => chart.clear()

  const highlight = (taskId) => {
    selectedTaskId = taskId
    chart.update()
  }

  return {
    highlight,
    showLeadTime,
    initialize,
    update,
    clear,
    scrubTo,
  }
}

module.exports = Cfd
