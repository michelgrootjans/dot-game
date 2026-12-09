// Little's Law drawn on the CFD. Freeze the scope at `now`: no more tasks arrive, so everything created so far is
// all there is to do. The finished curve (done + rejected) keeps rising at the average throughput since the start,
// counting done tasks only, like the stats do. It meets the frozen scope after WIP / throughput seconds: the predicted
// lead time of the last task that arrived. The stats show the average lead time instead, from the average WIP.
//
// now: seconds since the iteration started; created, done, rejected: task counts at that time
const leadTimeProjection = ({ now, created, done, rejected }) => {
  const finished = done + rejected
  const wip = created - finished
  if (now <= 0 || done === 0 || wip <= 0) return null

  const leadTime = (wip * now) / done
  return {
    leadTime,
    // Where the finished curve is now, where the scope froze, and where they meet
    finished: { x: now, y: finished },
    scope: { x: now, y: created },
    meet: { x: now + leadTime, y: created },
  }
}

module.exports = leadTimeProjection
