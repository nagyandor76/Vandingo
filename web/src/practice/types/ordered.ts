// Ordered: one Question per Block whose right items are chosen in their right order from shuffled ones; „Kész” scores it.

import { shuffle } from '../shuffle.ts'
import { announceQuestion, blockSize, formBlock, hearable, toggleChosen, type OptionBlock, type OptionEntry } from './options.ts'
import type { PracticeQuestion, QuestionTypeRules } from './rules.ts'

export type OrderedBlock = OptionBlock<'ordered'>

/** One item of an ordered Block as the Participant sees it. */
export interface OrderedItem {
  text: string
  /** A chosen item: its place in the order the Participant built, from 1. */
  position?: number
  /**
   * Set once the Block is scored, on a right answer and on a chosen item: `right` for a right answer in its right place,
   * `wrong` for a chosen item that is no right answer, and for a right answer chosen in another place or missed. When
   * time ran out before „Kész”, every right answer is `wrong`, as none was answered in time.
   */
  mark?: 'right' | 'wrong'
  /** Once the Block is scored, on a right answer marked `wrong`: its place in the right order, from 1. */
  rightPosition?: number
  /** Once the Block is scored, an item left out of the scoring: neither chosen nor a right answer. */
  faded: boolean
}

/** An ordered Block as the Participant sees it: the question, its chosen items in order, then the rest as shuffled. */
export interface OrderedView {
  type: 'ordered'
  text: string
  items: OrderedItem[]
  /** The Question can be read aloud: whenever it has a `speak_text`. */
  hearable: boolean
}

/** The indices in the Question's `options` in the order they are shown: the chosen items first, in the order they were chosen, then the rest as shuffled. */
function shownItems(block: OrderedBlock): number[] {
  const chosen = block.questions[0].chosen ?? []
  return [...chosen, ...block.optionOrder.filter((option) => !chosen.includes(option))]
}

/** The ordered Block on screen as the Participant sees it. */
function orderedView(block: OrderedBlock): OrderedView {
  const { question, chosen = [] } = block.questions[0]
  const options = question.options ?? []
  return {
    type: 'ordered',
    text: question.text,
    items: shownItems(block).map((option): OrderedItem => {
      const text = options[option]
      const position = chosen.indexOf(option) + 1
      const shown = { text, ...(position > 0 && { position }) }
      const rightPosition = question.answer.indexOf(text) + 1
      if (!block.closed) return { ...shown, faded: false }
      if (rightPosition === 0) return position > 0 ? { ...shown, mark: 'wrong', faded: false } : { ...shown, faded: true }
      if (position === rightPosition && !block.timedOut) return { ...shown, mark: 'right', faded: false }
      return { ...shown, mark: 'wrong', rightPosition, faded: false }
    }),
    hearable: hearable(block),
  }
}

/**
 * Shuffles the items of an ordered Question so that the right ones never follow each other in their right order, even
 * with other items between them: if the draw left them so, the right items move round among their places by one.
 */
function shuffledOutOfOrder({ options = [], answer }: PracticeQuestion, random: () => number): number[] {
  const order = shuffle([...options.keys()], random)
  const rightPlaces = order.flatMap((option, place) => (answer.includes(options[option]) ? [place] : []))
  const rightShown = rightPlaces.map((place) => options[order[place]])
  if (rightShown.some((text, i) => text !== answer[i])) return order
  const moved = [...order]
  rightPlaces.forEach((place, i) => (moved[place] = order[rightPlaces[(i + 1) % rightPlaces.length]]))
  return moved
}

/** The chosen items of an ordered Question are exactly its right answers, in their right order. */
const orderRight = ({ question, chosen = [] }: OptionEntry) =>
  chosen.length === question.answer.length && chosen.every((option, i) => question.options?.[option] === question.answer[i])

export const ordered: QuestionTypeRules<OrderedBlock, OrderedView> = {
  blockSize,
  form: (questions, random) => formBlock('ordered', questions, shuffledOutOfOrder(questions[0], random)),
  announce: announceQuestion,
  readOnlyOnceScored: false,
  /**
   * `toggle`: chooses an item, given by its place among the items shown, after the ones chosen before it; or lets go
   * of a chosen one, which goes back to its own place among the rest, and those after it move up.
   */
  act: (block, action) => (action.verb === 'toggle' ? toggleChosen(block, shownItems(block), action.option) : undefined),
  closesByHand: true,
  closable: () => true,
  /** Right only if submitted with the right items chosen in their right order and nothing else. */
  score: (block, submitted) => ({
    ...block,
    questions: block.questions.map((entry) => ({ ...entry, correct: submitted && orderRight(entry) })),
  }),
  view: orderedView,
}
