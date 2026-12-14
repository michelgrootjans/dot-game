// Lets a card glide from the column it left to the one it lands in, so players can follow the work moving.
// FLIP: remember where the card was, move it in the DOM, then animate the offset back to zero.
// It animates `translate` rather than `transform`, so the post-it's tilt in its stack stays untouched.
const duration = 400
const easing = [0.42, 0, 0.58, 1] // ease-in-out

// Cards created in the same burst of events (the replay on page load) have never been seen where they were:
// they just appear in their column instead of flying across an empty board
const bornThisTick = new WeakSet()

const born = ($card) => {
  bornThisTick.add($card)
  setTimeout(() => bornThisTick.delete($card))
}

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// The fraction of the duration at which the eased flight has covered `progress` of the distance
const timeAt = (progress) => {
  const [x1, y1, x2, y2] = easing
  const bezier = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3
  let low = 0
  let high = 1
  for (let i = 0; i < 20; i++) {
    const s = (low + high) / 2
    if (bezier(y1, y2, s) < progress) low = s
    else high = s
  }
  return bezier(x1, x2, (low + high) / 2)
}

const move = ($card, place) => {
  const animatable = typeof $card.animate === 'function' && $card.isConnected && !bornThisTick.has($card)
  if (!animatable || prefersReducedMotion()) return place()

  $card.getAnimations?.().forEach((animation) => animation.finish())
  const first = $card.getBoundingClientRect()
  place()
  const last = $card.getBoundingClientRect()

  const dx = first.left - last.left
  const dy = first.top - last.top
  if (dx === 0 && dy === 0) return

  $card.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], {
    duration,
    easing: `cubic-bezier(${easing.join(', ')})`,
  })

  // Fly over every other card while crossing the board, but take the card's own place in the stack
  // (often tucked under the cards already there) once it is about to reach the stack
  const distance = Math.hypot(dx, dy)
  const size = Math.max(last.width ?? 0, last.height ?? 0)
  const overStack = Math.max(0, 1 - size / distance)
  if (overStack > 0) {
    $card.animate([{ zIndex: 100 }, { zIndex: 100 }], { duration: duration * timeAt(overStack) })
  }
}

module.exports = { born, move }
