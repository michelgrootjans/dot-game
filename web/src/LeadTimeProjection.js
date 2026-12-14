// Little's Law drawn on the CFD. Freeze the scope at `now`: no more tasks arrive, so everything created so far is
// all there is to do. The finished curve (done + rejected) keeps rising at its average slope since the start. It meets
// the frozen scope after WIP / throughput seconds, when the board is empty: the predicted lead time of the last task
// that arrived. The stats show the average lead time of all tasks over the same window.
//
// now: seconds since the iteration started; created, done, rejected: task counts at that time
const leadTimeProjection = ({ now, created, done, rejected }) => {
  const finished = done + rejected
  const wip = created - finished
  if (now <= 0 || finished === 0 || wip <= 0) return null

  const leadTime = (wip * now) / finished
  return {
    leadTime,
    // Where the finished curve is now, where the scope froze, and where they meet
    finished: { x: now, y: finished },
    scope: { x: now, y: created },
    meet: { x: now + leadTime, y: created },
  }
}

module.exports = leadTimeProjection
