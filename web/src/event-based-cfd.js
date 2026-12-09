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

// Draws the selected task's arrow over the bands: one arrow per segment, from bump to bump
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
      const angle = Math.atan2(to.y - from.y, to.x - from.x)
      ctx.beginPath()
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(to.x, to.y)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(to.x, to.y)
      ctx.lineTo(to.x - 8 * Math.cos(angle - Math.PI / 7), to.y - 8 * Math.sin(angle - Math.PI / 7))
      ctx.lineTo(to.x - 8 * Math.cos(angle + Math.PI / 7), to.y - 8 * Math.sin(angle + Math.PI / 7))
      ctx.closePath()
      ctx.fill()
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

  const chart = new Chart(context, {
    ...config,
    options: { ...config.options, plugins: { ...config.options.plugins, lifecycle: { points: lifecyclePoints } } },
    plugins: [lifecyclePlugin],
  })

  const recordSnapshot = (iterationId, timestamp) => {
    const data = iterationData[iterationId]
    data.history.push({ time: (timestamp - data.startTime) / 1000, ...data.counts })
  }

  const render = (iterationId, upToSeconds = Infinity) => {
    const data = iterationData[iterationId]
    if (!data) return
    const points =
      upToSeconds === Infinity
        ? data.history
        : data.history.filter((p) => p.time <= upToSeconds)
    chart.data.datasets.forEach((ds) => {
      ds.data = points.map((p) => ({ x: p.time, y: p[ds.label] ?? 0 }))
    })
    shownUntil = upToSeconds === Infinity ? (data.history.at(-1)?.time ?? 0) : upToSeconds
    chart.update()
  }

  const initialize = (detail) => {
    displayIterationId = detail.iterationId
    iterationData[detail.iterationId] = {
      startTime: detail.startTime,
      counts: Object.fromEntries(detail.columns.map((c) => [c.taskName, 0])),
      history: [],
      moves: [],
      terminalBands: detail.columns
        .filter((c) => c.columnType === 'done-column' || c.columnType === 'fail-column')
        .map((c) => c.taskName),
    }
    selectedTaskId = null
    chart.data.datasets = detail.columns
      .filter((c) => c.columnType !== 'wait-column')
      .reverse()
      .map((c) => createDataset(c.taskName, c.backgroundColor, c.borderColor))
    chart.options.scales.x.suggestedMax = detail.duration / 1000
    delete chart.options.scales.x.max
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
    chart.options.scales.x.max = Math.round(detail.actualDuration / 1000)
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
    initialize,
    update,
    clear,
    scrubTo,
  }
}

module.exports = Cfd
