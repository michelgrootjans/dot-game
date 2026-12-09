/**
 * @jest-environment jsdom
 */
const fs = require('fs')
const path = require('path')
const Handlebars = require('handlebars')

// Loads a player's phone page with the real client code and a fake socket, then plays server events into it.

const views = path.join(__dirname, '..', 'views')
Handlebars.registerPartial('cardtemplate-work', fs.readFileSync(path.join(views, 'partials', 'cardtemplate-work.handlebars'), 'utf8'))
const render = (template, context) => Handlebars.compile(fs.readFileSync(path.join(views, 'games', `${template}.handlebars`), 'utf8'))(context)

const work = (columnId, title) => ({
  gameId: 'g1',
  work: { columnId, title, difficulty: 1 },
  inbox: { columnId: 'inbox' },
  outbox: { columnId: 'outbox', columnType: 'wait-column' },
  defects: { columnId: 'defects' },
})

const phonePages = [
  ['start-work', 'todo', 'Todo'],
  ['work', 'dev', 'Dev'],
  ['test', 'qa', 'QA'],
]

let mockSocketHandlers
jest.mock('socket.io-client', () => ({
  io: () => ({ on: (type, handler) => (mockSocketHandlers[type] = handler) }),
}))

const openPhone = (template, columnId, title) => {
  mockSocketHandlers = {}
  document.body.innerHTML = render(template, { work: work(columnId, title) })
  jest.isolateModules(() => require('../src/index'))
}

const $container = () => document.querySelector('[data-work-column-id]')

describe.each(phonePages)('the %s phone page', (template, columnId, title) => {
  beforeEach(() => openPhone(template, columnId, title))

  it('is inactive before the iteration starts', () => {
    expect($container().classList).toContain('inactive')
  })

  it('becomes active when the iteration starts', () => {
    mockSocketHandlers.message({ type: 'IterationStarted', gameId: 'g1', iterationId: 'i1', duration: 60000, startTime: Date.now() })
    expect($container().classList).not.toContain('inactive')
  })

  it('becomes active when the iteration was already running before the phone connected', () => {
    mockSocketHandlers.replay([{ type: 'IterationStarted', gameId: 'g1', iterationId: 'i1', duration: 60000, startTime: Date.now() }])
    expect($container().classList).not.toContain('inactive')
  })

  it('shows a card count next to the title', () => {
    expect($container().querySelector('h1').textContent).toContain(title)
    expect($container().querySelector('h1 .column-count').textContent).toBe('0')
  })
})

it('lets the first player create tasks once the iteration starts', () => {
  openPhone('start-work', 'todo', 'Todo')
  mockSocketHandlers.message({ type: 'IterationStarted', gameId: 'g1', iterationId: 'i1', duration: 60000, startTime: Date.now() })
  expect(document.getElementById('create-task').disabled).toBe(false)
})

it("counts the cards in the first player's column", () => {
  openPhone('start-work', 'todo', 'Todo')
  document.querySelector('#outbox .tasks').append(document.createElement('div'), document.createElement('div'))
  return Promise.resolve().then(() => {
    expect($container().querySelector('h1 .column-count').textContent).toBe('2')
  })
})

describe('the cascade of waiting cards', () => {
  const createTask = (taskId, columnId) =>
    mockSocketHandlers.message({ type: 'TaskCreated', gameId: 'g1', taskId, color: 'yellow', column: { columnId } })
  const zIndexes = (columnId) =>
    Array.from(document.querySelectorAll(`#${columnId} .postit`)).map(($card) => Number($card.style.zIndex))

  beforeEach(() => openPhone('work', 'dev', 'Dev'))

  it.each(['inbox', 'outbox'])('puts every card in the %s under the card that came before it', (columnId) => {
    ;['t1', 't2', 't3'].forEach((taskId) => createTask(taskId, columnId))
    return Promise.resolve().then(() => {
      expect(zIndexes(columnId)).toEqual([3, 2, 1])
    })
  })

  it('keeps the cascade in order when the top card leaves', () => {
    ;['t1', 't2', 't3'].forEach((taskId) => createTask(taskId, 'inbox'))
    mockSocketHandlers.message({ type: 'TaskMoved', gameId: 'g1', taskId: 't1', from: { columnId: 'inbox' }, to: { columnId: 'elsewhere' } })
    return Promise.resolve().then(() => {
      expect(zIndexes('inbox')).toEqual([2, 1])
    })
  })
})
