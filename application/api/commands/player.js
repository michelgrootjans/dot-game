// Scanning the QR code / opening /join. Returns the player's column, or undefined when the game is full.
const JoinGame = (options) => ({ ...options, type: 'JoinGame' })
// The column page's socket connects. Returns false when the player does not own that column.
const ConnectPlayer = (options) => ({ ...options, type: 'ConnectPlayer' })
// The column page's socket disconnects. The player keeps their column.
const DisconnectPlayer = (options) => ({ ...options, type: 'DisconnectPlayer' })
// The facilitator gives a column back to the pool, so a newcomer can take it.
const FreeColumn = (options) => ({ ...options, type: 'FreeColumn' })

module.exports = {
  JoinGame,
  ConnectPlayer,
  DisconnectPlayer,
  FreeColumn,
}
