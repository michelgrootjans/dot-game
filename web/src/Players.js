const API = require('./API')

// Shows, per player column, whether it is open, held by a connected player, or held by a disconnected player.
// On the invite page, the facilitator can free a held column so a newcomer can take it.
const statusAfter = {
  PlayerJoined: 'disconnected',
  PlayerConnected: 'connected',
  PlayerDisconnected: 'disconnected',
  ColumnFreed: 'open',
}

const initialize = (gameId) => {
  const $playerTemplate = document.getElementById('player-template')
  if (!$playerTemplate) return

  const api = API(gameId)

  const showStatus = (columnId, status) => {
    document.querySelectorAll(`[data-column-id="${columnId}"] .participants`).forEach(($participants) => {
      $participants.replaceChildren()
      if (status !== 'open') {
        const $player = $playerTemplate.content.firstElementChild.cloneNode(true)
        $player.classList.add(`participant-${status}`)
        $player.title = status
        $participants.append($player)
      }
    })
    document.querySelectorAll(`[data-free-column="${columnId}"]`).forEach(($button) => {
      $button.hidden = status === 'open'
    })
  }

  Object.entries(statusAfter).forEach(([eventType, status]) =>
    document.addEventListener(eventType, ({ detail }) => showStatus(detail.columnId, status))
  )

  document
    .querySelectorAll('[data-free-column]')
    .forEach(($button) => $button.addEventListener('click', () => api.column.free($button.dataset.freeColumn)))
}

module.exports = { initialize }
