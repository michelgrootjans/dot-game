// The phone's Inbox and Outbox lay their cards out like a game of solitaire: the next card up on top,
// every card after it tucked under the one before, peeking out as a strip (see mobile.css).
// CSS can only stack later cards on top of earlier ones, so each card gets its place in the stack here.
// Watches the DOM instead of game events, so live play, replays and the timeline slider all stay in sync.
const restack = ($tasks) => {
  const $cards = Array.from($tasks.children)
  $cards.forEach(($card, index) => ($card.style.zIndex = $cards.length - index))
}

const initialize = () => {
  document.querySelectorAll('#inbox .tasks, #outbox .tasks').forEach(($tasks) => {
    restack($tasks)
    new MutationObserver(() => restack($tasks)).observe($tasks, { childList: true })
  })
}

module.exports = { initialize }
