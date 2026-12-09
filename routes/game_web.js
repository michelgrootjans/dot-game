const express = require('express')

const { CreateGame } = require('../application/api/commands/game')
const { FindWork } = require('../application/api/commands/iteration')
const { JoinGame } = require('../application/api/commands/player')
const { v4: uuid } = require('uuid')
const router = express.Router()

const allParams = (request) => ({ ...request.body, ...request.params })
const basePath = (req) => req.protocol + '://' + req.get('host')

// A player is a phone, identified by its session. See docs/joining-and-reconnecting.md
const playerIdOf = (req) => {
  if (!req.session.playerId) req.session.playerId = uuid()
  return req.session.playerId
}

const init = (application) => {
  router.post('/', function (req, res, next) {
    const command = CreateGame(req.body)
    application.execute(command)
    res.redirect(`/games/${command.gameId}/invite`)
  })

  router.get('/:gameId/invite', function (req, res, next) {
    const gameId = allParams(req).gameId
    const game = application.findGame(gameId)
    if (game) {
      const linkForParticipants = `${basePath(req)}/games/${gameId}/join`
      res.render('games/invite', {
        game,
        linkForParticipants,
        layout: 'desktop',
        title: 'Join the Dot Game',
      })
    } else {
      res.status(404).render('games/not-found', { layout: 'desktop', title: 'Game Not Found' })
    }
  })

  router.get('/:gameId/join', function (req, res, next) {
    const gameId = req.params.gameId
    const game = application.findGame(gameId)
    if (!game) {
      res.status(404).render('games/not-found', { layout: 'mobile', title: 'Game Not Found' })
      return
    }
    const columnId = application.execute(JoinGame({ gameId, playerId: playerIdOf(req) }))
    if (columnId) {
      res.redirect(`/games/${gameId}/${columnId}`)
    } else {
      res.redirect(`/games/${gameId}/full`)
    }
  })

  router.get('/:gameId', function (req, res, next) {
    const gameId = allParams(req).gameId
    const game = application.findGame(gameId)
    if (game) {
      res.render('games/index', { game, layout: 'desktop' })
    } else {
      res.status(404).render('games/not-found', { layout: 'desktop', title: 'Game Not Found' })
    }
  })

  router.get('/:gameId/full', function (req, res, next) {
    const gameId = req.params.gameId
    const game = application.findGame(gameId)
    if (!game) {
      res.status(404).render('games/not-found', { layout: 'mobile', title: 'Game Not Found' })
      return
    }
    res.render('games/full', { layout: 'mobile', title: 'Game Full', gameId })
  })

  // Presenter hack: the board with every player's phone underneath its column, to demo or rehearse a game
  // without real players. The phones are ?watch pages, so they never claim a column.
  router.get('/:gameId/phones', function (req, res, next) {
    const game = application.findGame(req.params.gameId)
    if (game) {
      // The board is this many sub-columns wide: a column with a wait column counts for two, Done for one
      const boardColumns = game.columnGroups.reduce((count, group) => count + (group.wait ? 2 : 1), 1)
      res.render('games/phones', { game, boardColumns, layout: 'desktop', title: `${game.title} - phones` })
    } else {
      res.status(404).render('games/not-found', { layout: 'desktop', title: 'Game Not Found' })
    }
  })

  router.get('/:gameId/:columnId', function (req, res, next) {
    const params = allParams(req)
    const { gameId, columnId } = params
    const game = application.findGame(gameId)

    if (!game) {
      res.status(404).render('games/not-found', { layout: 'mobile', title: 'Game Not Found' })
      return
    }

    // A player column is only shown to the phone that owns it. Anyone else goes through /join.
    // Except when watching (?watch, the column headers on the board): the facilitator sees the
    // player's screen without taking the column.
    const watching = req.query.watch !== undefined
    // ?compact (the presenter phones page): only the parts of the phone needed to play
    const compact = req.query.compact !== undefined
    const isPlayerColumn = game.playerColumns.some((c) => c.columnId === columnId)
    if (isPlayerColumn && !watching && !game.isOwnedBy(columnId, req.session.playerId)) {
      res.redirect(`/games/${gameId}/join`)
      return
    }

    const work = application.execute(FindWork(params))
    if (!work) {
      res.status(404).send('This game does not exist.')
      return
    }

    const columnType = work.work.columnType
    if (columnType === 'todo-column') {
      res.render('games/start-work', {
        work,
        watching,
        compact,
        layout: 'mobile',
        title: work.work.title,
      })
    } else if (columnType === 'work-column') {
      res.render('games/work', {
        work,
        watching,
        compact,
        layout: 'mobile',
        title: work.work.title,
      })
    } else if (columnType === 'test-column') {
      res.render('games/test', {
        work,
        watching,
        compact,
        layout: 'mobile',
        title: work.work.title,
      })
    } else {
      res.status(404).send('Sorry, something went wrong')
    }
  })

  return router
}

module.exports = { init }
