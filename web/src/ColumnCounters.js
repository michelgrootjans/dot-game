// Shows the number of cards next to each column title, so the board and the phones show the same counts.
// Watches the DOM instead of game events, so live play, replays and the timeline slider all stay in sync.
const createCounter = ($title, countedColumns) => {
  const $count = document.createElement('span')
  $count.className = 'column-count'
  $title.append($count)
  return { $count, countedColumns }
}

const boardCounters = ($board) => Array.from($board.querySelectorAll('h2')).map(($title) => createCounter($title, [$title.parentElement]))

// A player's phone shows the board column they work on: their own column, plus their outbox
// when the board groups it under the same header (a wait column, not the next player's column)
const phoneCounters = ($container) => {
  const $title = $container.querySelector('h1')
  if (!$title) return []
  const $outbox = document.getElementById('outbox')
  const countedColumns = [
    $container.querySelector(`[data-column-id="${$container.dataset.workColumnId}"]`),
    $outbox?.dataset.columnType === 'wait-column' ? $outbox : null,
  ].filter(Boolean)
  return [createCounter($title, countedColumns)]
}

const initialize = () => {
  const $board = document.getElementById('board')
  const $phone = document.querySelector('[data-work-column-id]')
  const counters = $board ? boardCounters($board) : $phone ? phoneCounters($phone) : []
  if (!counters.length) return

  const update = () => {
    counters.forEach(({ $count, countedColumns }) => {
      $count.textContent = countedColumns.reduce((sum, $column) => sum + $column.querySelectorAll('.tasks > *').length, 0)
    })
  }

  update()
  document.querySelectorAll('.tasks').forEach(($tasks) => {
    new MutationObserver(update).observe($tasks, { childList: true })
  })
}

module.exports = { initialize }
