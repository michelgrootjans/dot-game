const { Server } = require('socket.io')
const { ConnectPlayer, DisconnectPlayer } = require('./application/api/commands/player')

let init = (server, events, application, sessionMiddleware) => {
  const io = new Server(server)

  // Share the HTTP session, so the socket knows which player's phone it belongs to
  io.use((socket, next) => sessionMiddleware(socket.request, {}, next))

  const publish = (event) => {
    console.log('socketapi.publish(event)', { event })
    io.to(event.gameId).emit('message', event)
  }

  io.on('connection', (socket) => {
    const { gameId, workColumnId } = socket.handshake.query
    const playerId = socket.request.session?.playerId

    socket.join(gameId)
    socket.emit('replay', events.eventsFor(gameId))

    if (workColumnId) {
      const columnId = workColumnId
      if (application.execute(ConnectPlayer({ gameId, playerId, columnId }))) {
        socket.on('disconnect', () => application.execute(DisconnectPlayer({ gameId, playerId, columnId })))
      } else {
        socket.emit('message', { type: 'ColumnTaken', gameId })
      }
    }
  })

  return { publish }
}

module.exports = { init }
