const JoinGameHandler = (games, publish) => {
  const execute = ({ gameId, playerId }) => {
    const game = games.find(gameId)
    if (!game || !playerId) return undefined
    const { columnId, claimed } = game.joinAsPlayer(playerId)
    if (claimed) publish({ type: 'PlayerJoined', gameId, columnId })
    return columnId
  }
  return { execute }
}

const ConnectPlayerHandler = (games, publish) => {
  const execute = ({ gameId, playerId, columnId }) => {
    const game = games.find(gameId)
    if (!game) return false
    const { accepted, firstConnection } = game.connectPlayer(playerId, columnId)
    if (firstConnection) publish({ type: 'PlayerConnected', gameId, columnId })
    return accepted
  }
  return { execute }
}

const DisconnectPlayerHandler = (games, publish) => {
  const execute = ({ gameId, playerId, columnId }) => {
    const game = games.find(gameId)
    if (!game) return
    const { lastConnection } = game.disconnectPlayer(playerId, columnId)
    if (lastConnection) publish({ type: 'PlayerDisconnected', gameId, columnId })
  }
  return { execute }
}

const FreeColumnHandler = (games, publish) => {
  const execute = ({ gameId, columnId }) => {
    const game = games.find(gameId)
    if (game?.freeColumn(columnId)) publish({ type: 'ColumnFreed', gameId, columnId })
  }
  return { execute }
}

module.exports = { JoinGameHandler, ConnectPlayerHandler, DisconnectPlayerHandler, FreeColumnHandler }
