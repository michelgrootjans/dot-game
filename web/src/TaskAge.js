// How long a task has been on the board at `until`: its lead time once it reached a terminal band (Done, Defects),
// its current age while it is still in progress. Times are in seconds, like the CFD's time axis.
//
// terminalBands: bands that end a task's life; moves: { time, taskId, from, to } in order, from = null on creation
const taskAge = ({ terminalBands, moves, taskId, until }) => {
  let createdAt = null
  for (const move of moves) {
    if (move.time > until) break
    if (move.taskId !== taskId) continue
    if (move.from === null) createdAt = move.time
    if (createdAt !== null && terminalBands.includes(move.to)) return { seconds: move.time - createdAt, finished: true }
  }
  return createdAt === null ? null : { seconds: until - createdAt, finished: false }
}

module.exports = taskAge
