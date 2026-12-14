/**
 * @jest-environment jsdom
 */
const { initialize } = require('../src/ColumnCounters')

const column = (columnId) => `<div data-column-id="${columnId}"><h2>${columnId}</h2><div class="tasks"></div></div>`

beforeEach(() => {
  document.body.innerHTML = `
    <div>Current WIP <span id="board-wip">0</span></div>
    <div id="board">
      ${column('todo')}
      <div class="board-column-group" data-column-id="dev">
        <h2>dev</h2>
        <div class="board-sub-column" data-column-id="dev"><div class="tasks"></div></div>
        <div class="board-sub-column" data-column-id="dev-done"><div class="tasks"></div></div>
      </div>
      <div class="done-column">${column('done')}${column('rejected')}</div>
    </div>`
  initialize()
})

const addCards = (columnId, count) =>
  Array.from({ length: count }).forEach(() => document.querySelector(`[data-column-id="${columnId}"] .tasks`).append(document.createElement('div')))

it("counts the board's WIP: every card that has not reached Done or Rejected", () => {
  addCards('todo', 2)
  addCards('dev', 1)
  addCards('dev-done', 3)
  addCards('done', 4)
  addCards('rejected', 1)

  return Promise.resolve().then(() => {
    expect(document.getElementById('board-wip').textContent).toBe('6')
  })
})
