/**
 * @jest-environment jsdom
 */
const CardFlight = require('../src/CardFlight')

const at = ($el, left, top) => ($el.getBoundingClientRect = () => ({ left, top, width: 70, height: 70 }))

let $from, $to, $card

beforeEach(() => {
  document.body.innerHTML = '<div id="from"></div><div id="to"></div>'
  $from = document.getElementById('from')
  $to = document.getElementById('to')
  $card = document.createElement('div')
  $card.animate = jest.fn()
  $from.append($card)
  at($card, 10, 20)
})

const moveToNextColumn = () =>
  CardFlight.move($card, () => {
    $to.append($card)
    at($card, 410, 320)
  })

it('flies the card from where it was to where it lands', () => {
  moveToNextColumn()

  expect($card.parentElement).toBe($to)
  const [keyframes] = $card.animate.mock.calls[0]
  expect(keyframes[0].translate).toBe('-400px -300px')
  expect(keyframes[1].translate).toBe('0 0')
})

it('flies over the other cards, but drops to its own place in the stack before it reaches the stack', () => {
  moveToNextColumn()

  const [flight, lift] = $card.animate.mock.calls
  expect(flight[0].some((keyframe) => 'zIndex' in keyframe)).toBe(false)
  expect(lift[0]).toEqual([{ zIndex: 100 }, { zIndex: 100 }])
  expect(lift[1].duration).toBeGreaterThan(flight[1].duration / 2)
  expect(lift[1].duration).toBeLessThan(flight[1].duration)
})

it('takes its own place in the stack right away when it only moves a little', () => {
  CardFlight.move($card, () => at($card, 40, 20))

  expect($card.animate).toHaveBeenCalledTimes(1)
})

it('does not fly a card created in the same burst of events: it was never seen anywhere else', () => {
  CardFlight.born($card)
  moveToNextColumn()

  expect($card.parentElement).toBe($to)
  expect($card.animate).not.toHaveBeenCalled()
})

it('flies a card once the burst it was created in is over', async () => {
  CardFlight.born($card)
  await new Promise((resolve) => setTimeout(resolve))
  moveToNextColumn()

  expect($card.animate).toHaveBeenCalled()
})

it('just places a card that was not on the page yet', () => {
  $card.remove()
  moveToNextColumn()

  expect($card.parentElement).toBe($to)
  expect($card.animate).not.toHaveBeenCalled()
})
