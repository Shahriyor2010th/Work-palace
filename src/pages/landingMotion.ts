import { animate, createAnimatable, spring, stagger, utils } from "animejs"
import { formatNumber, type Language } from "../i18n/translate"

/** Added to an element as data-animate="…"; it plays once, when the element comes into view. */
type Effect =
  | "words" // words rise out of the line
  | "letters" // letters roll up one after another
  | "quote" // words light up in reading order
  | "count" // the number in data-count counts up
  | "card" // the card is dealt onto the page

type Running = { revert: () => unknown }

const hidden = {
  words: { translateY: "115%", rotate: 6 },
  letters: { translateY: "115%" },
  quote: { opacity: 0.14 },
  card: { opacity: 0, translateY: 110 },
}

const clock = (language: Language, element: HTMLElement, value: number) => {
  element.textContent = formatNumber(language, value) + (element.dataset.suffix ?? "")
}

/** `turn` is the place among the elements that came into view together. */
const play = (effect: Effect, element: HTMLElement, turn: number, language: Language): Running => {
  const pieces = element.querySelectorAll<HTMLElement>("[data-piece]")
  switch (effect) {
    case "words":
      return animate(pieces, {
        translateY: "0%", rotate: 0, duration: 900, delay: stagger(70), ease: "outExpo",
      })
    case "letters":
      return animate(pieces, {
        translateY: "0%", duration: 750, delay: stagger(35), ease: "outExpo",
      })
    case "quote":
      return animate(pieces, {
        opacity: 1, duration: 450, delay: stagger(1100 / pieces.length, { start: 150 }), ease: "outQuad",
      })
    case "count": {
      const goal = Number(element.dataset.count)
      const shown = { value: 0 }
      return animate(shown, {
        value: goal,
        duration: 1300,
        delay: turn * 70,
        ease: "outExpo",
        onUpdate: () => clock(language, element, Math.round(shown.value)),
        onComplete: () => clock(language, element, goal),
      })
    }
    case "card":
      return animate(element, {
        opacity: { to: 1, duration: 350, ease: "outQuad" },
        translateY: 0,
        rotate: 0,
        delay: turn * 130,
        ease: spring({ bounce: 0.35, duration: 700 }),
      })
  }
}

/** Cards lean gently towards the mouse. */
const tilt = (card: HTMLElement, isPaused: () => boolean) => {
  const lean = createAnimatable(card, { rotateX: 400, rotateY: 400, ease: "out(3)" })
  const move = (event: PointerEvent) => {
    if (isPaused()) return
    const { left, top, width, height } = card.getBoundingClientRect()
    lean.rotateY(((event.clientX - left) / width - 0.5) * 7)
    lean.rotateX((0.5 - (event.clientY - top) / height) * 7)
  }
  const rest = () => { lean.rotateX(0); lean.rotateY(0) }
  card.addEventListener("pointermove", move)
  card.addEventListener("pointerleave", rest)
  return () => {
    card.removeEventListener("pointermove", move)
    card.removeEventListener("pointerleave", rest)
    lean.revert()
  }
}

/** Starts the text and card animations; returns a function that undoes them. */
export const startLandingMotion = (root: HTMLElement, language: Language, isPaused: () => boolean) => {
  const running = new Map<Element, Running[]>()
  const add = (element: Element, item: Running) =>
    running.set(element, [...(running.get(element) ?? []), item])

  const elements = [...root.querySelectorAll<HTMLElement>("[data-animate]")]
  elements.forEach((element, i) => {
    const effect = element.dataset.animate as Effect
    if (effect === "count") clock(language, element, 0)
    else if (effect === "card") add(element, utils.set(element, { ...hidden.card, rotate: i % 2 ? 7 : -7 }))
    else add(element, utils.set(element.querySelectorAll("[data-piece]"), hidden[effect]))
  })

  const start: IntersectionObserverCallback = (entries, observer) =>
    entries
      .filter((entry) => entry.isIntersecting)
      .forEach(({ target }, turn) => {
        observer.unobserve(target)
        const element = target as HTMLElement
        add(element, play(element.dataset.animate as Effect, element, turn, language))
      })
  // Waits until the element is a little inside the screen, so the start is seen.
  const fromBelow = new IntersectionObserver(start, { rootMargin: "0px 0px -12% 0px" })
  // The comments slide in from the right, so these also wait for that.
  const fromTheSide = new IntersectionObserver(start, { rootMargin: "0px -25% -12% 0px" })
  elements.forEach((element) =>
    (element.dataset.animate === "quote" ? fromTheSide : fromBelow).observe(element)
  )

  const stopTilt = window.matchMedia("(hover: hover) and (pointer: fine)").matches
    ? [...root.querySelectorAll<HTMLElement>("[data-tilt]")].map((card) => tilt(card, isPaused))
    : []

  return () => {
    fromBelow.disconnect()
    fromTheSide.disconnect()
    stopTilt.forEach((stop) => stop())
    // Newest first, so every element ends up as it was before.
    running.forEach((items) => items.reverse().forEach((item) => item.revert()))
    elements
      .filter((element) => element.dataset.animate === "count")
      .forEach((element) => clock(language, element, Number(element.dataset.count)))
  }
}
