// The points of a task's arrow on the stacked CFD.
// Every time the task enters a band, its point sits on that band's bump: the top edge just after it arrived.
// While in progress, the arrow ends at the task's place in its current band, counted from the band's bottom edge
// in the order the tasks arrived there. With strict FIFO that is the height of its last bump, so the tail is flat.
//
// bands: band names stacked bottom to top; terminalBands: bands that end a task's arrow (Done, Defects)
// moves: { time, taskId, from, to } in order, from = null on creation; until: the time the arrow ends at
const taskLifecycle = ({ bands, terminalBands, moves, taskId, until }) => {
  const tasksIn = Object.fromEntries(bands.map((band) => [band, []]))
  const edgeBelow = (band) => bands.slice(0, bands.indexOf(band)).reduce((sum, b) => sum + tasksIn[b].length, 0)

  const points = []
  let currentBand = null

  for (const move of moves) {
    if (move.time > until) break
    if (move.from === move.to) continue

    if (move.from !== null) tasksIn[move.from] = tasksIn[move.from].filter((id) => id !== move.taskId)
    tasksIn[move.to].push(move.taskId)

    if (move.taskId === taskId) {
      currentBand = move.to
      points.push({ x: move.time, y: edgeBelow(move.to) + tasksIn[move.to].length })
    }
  }

  if (currentBand !== null && !terminalBands.includes(currentBand)) {
    points.push({ x: until, y: edgeBelow(currentBand) + tasksIn[currentBand].indexOf(taskId) + 1 })
  }

  return points
}

module.exports = taskLifecycle
