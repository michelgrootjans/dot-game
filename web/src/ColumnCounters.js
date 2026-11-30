// Shows the number of cards next to each column title on the board.
// Watches the DOM instead of game events, so live play, replays and the timeline slider all stay in sync.
const initialize = () => {
  const $board = document.getElementById('board')
  if (!$board) return

  const counters = Array.from($board.querySelectorAll('h2')).map(($title) => {
    const $column = $title.parentElement
    const $count = document.createElement('span')
    $count.className = 'column-count'
    $title.append($count)
    return { $column, $count }
  })

  const update = () => {
    counters.forEach(({ $column, $count }) => {
      $count.textContent = $column.querySelectorAll('.tasks > *').length
    })
  }

  update()
  $board.querySelectorAll('.tasks').forEach(($tasks) => {
    new MutationObserver(update).observe($tasks, { childList: true })
  })
}

module.exports = { initialize }
