/**
 * @jest-environment jsdom
 */
const fs = require('fs')
const path = require('path')
const Handlebars = require('handlebars')
const TestApplication = require('../../spec/TestApplication')
const { CreateGame } = require('../../application/api/commands/game')
const { StartIteration, EndIteration } = require('../../application/api/commands/iteration')
const { CreateTask, MoveTask } = require('../../application/api/commands/task')

// The presenter's phones page leaves out the board's stats and charts. The board's client code must still
// follow a whole iteration on it, without errors.

const views = path.join(__dirname, '..', 'views')
const partial = (name) => Handlebars.registerPartial(name, fs.readFileSync(path.join(views, 'partials', `${name}.handlebars`), 'utf8'))
;['board', 'cardtemplate-show', 'playertemplate'].forEach(partial)
const phonesPage = Handlebars.compile(fs.readFileSync(path.join(views, 'games', 'phones.handlebars'), 'utf8'))

let mockSocketHandlers
jest.mock('socket.io-client', () => ({
  io: () => ({ on: (type, handler) => (mockSocketHandlers[type] = handler) }),
}))

it('follows a whole iteration without its stats and charts', () => {
  const application = TestApplication()
  application.execute(CreateGame({ gameId: 'g1' }))
  application.execute(StartIteration({ gameId: 'g1', iterationId: 'i1', duration: 60000 }))
  application.execute(CreateTask({ gameId: 'g1', taskId: 't1' }))
  application.execute(MoveTask({ gameId: 'g1', taskId: 't1' }))
  application.execute(EndIteration({ gameId: 'g1', iterationId: 'i1' }))
  const events = application.eventsFor('g1')

  const errors = jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(console, 'log').mockImplementation(() => {})
  window.addEventListener('error', (event) => errors(event.error))

  mockSocketHandlers = {}
  document.body.innerHTML = phonesPage({ game: application.findGame('g1') })
  jest.isolateModules(() => require('../src/index'))
  mockSocketHandlers.replay(events)

  expect(errors).not.toHaveBeenCalled()
  expect(document.querySelectorAll('#board .card, #board .tasks > *').length).toBeGreaterThan(0)
})

it('shows the phones below the board, not inside its scrolling area', () => {
  const application = TestApplication()
  application.execute(CreateGame({ gameId: 'g1' }))
  document.body.innerHTML = phonesPage({ game: application.findGame('g1') })

  const $page = document.querySelector('.phones-page')
  expect([...$page.children].map((child) => child.className)).toEqual(
    expect.arrayContaining(['phones-board', 'phones-row']),
  )
  expect(document.querySelectorAll('.phones-row .phone').length).toBe(application.findGame('g1').playerColumns.length)
})

it('puts the backlog phone left of the board, and nothing under Done', () => {
  const application = TestApplication()
  application.execute(CreateGame({ gameId: 'g1' }))
  document.body.innerHTML = phonesPage({ game: application.findGame('g1') })

  const $slots = [...document.querySelectorAll('.phones-row .phone-slot')]
  expect($slots[0].classList).toContain('phone-slot-todo-column')
  expect($slots[$slots.length - 2].classList).toContain('phone-slot-test-column')
  expect($slots[$slots.length - 1].querySelector('.phone')).toBeNull()
})
