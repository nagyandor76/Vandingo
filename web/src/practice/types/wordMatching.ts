// Word-matching: Blocks of at most 5 English words and their Hungarian meanings, paired by taps, scored by themselves
// once every word is paired.

import { shuffledApart } from '../shuffle.ts'
import { speechOf, type BlockOf, type Entry, type QuestionTypeRules, type Side } from './rules.ts'

/** A tapped word or meaning, by its Question's index in the Block. */
export interface Selection {
  side: Side
  index: number
}

export interface WordMatchingEntry extends Entry {
  /** The Block index of the Question whose meaning is paired with this word. */
  paired?: number
}

export interface WordMatchingBlock extends BlockOf<'word-matching', WordMatchingEntry> {
  /**
   * The Block indices of the Questions in the order their meanings are shown.
   * The words are shown in Block order, so the two columns are shuffled apart.
   */
  meaningOrder: number[]
  /** The word or meaning tapped first, waiting for the other half of its pair. */
  selection?: Selection
}

const normalized = (word: string) => word.trim().toLowerCase()

export const wordMatching: QuestionTypeRules<WordMatchingBlock> = {
  blockSize: 5,
  minBlockSize: 2,
  /** An English or Hungarian word is shown only once, ignoring case and surrounding spaces. */
  uniqueKeys: (question) => [`en:${normalized(question.text)}`, `hu:${normalized(question.answer[0])}`],
  form: (questions, random) => ({
    type: 'word-matching',
    questions: questions.map((question) => ({ question })),
    closed: false,
    meaningOrder: shuffledApart([...questions.keys()], random),
  }),
  readOnlyOnceScored: false,
  /**
   * Taps a word or a meaning, given by its Question's index in the Block. Two taps on opposite sides make a pair,
   * starting on either side, and a pair either one was in comes apart; tapping a paired word or meaning takes its pair
   * apart. Tapping the selected one again lets go of it. An English word is read aloud whatever the tap does; a
   * Hungarian meaning stays silent.
   */
  act(block, action) {
    if (action.verb !== 'tap') return undefined
    const { side, index } = action
    if (!block.questions[index]) return undefined
    const speech = side === 'word' ? speechOf(block.questions[index].question) : undefined
    const moved = (changed: Partial<WordMatchingBlock>, close = false) => ({
      block: { ...block, ...changed },
      ...(speech && { speech }),
      ...(close && { close }),
    })
    const pairedWord =
      side === 'word'
        ? block.questions[index].paired === undefined ? -1 : index
        : block.questions.findIndex((entry) => entry.paired === index)
    if (pairedWord >= 0) {
      const questions = block.questions.map((entry, i) => (i === pairedWord ? { ...entry, paired: undefined } : entry))
      return moved({ questions, selection: undefined })
    }
    const { selection } = block
    if (!selection || selection.side === side) {
      const same = selection?.side === side && selection.index === index
      return moved({ selection: same ? undefined : { side, index } })
    }
    const [word, meaning] = side === 'word' ? [index, selection.index] : [selection.index, index]
    const questions = block.questions.map((entry, i) =>
      i === word ? { ...entry, paired: meaning } : entry.paired === meaning ? { ...entry, paired: undefined } : entry,
    )
    return moved({ questions, selection: undefined }, true)
  },
  /** Only once every word is paired. */
  closable: (block) => block.questions.every((entry) => entry.paired !== undefined),
  /** Pair by pair; an unpaired word is wrong. */
  score: (block) => ({
    ...block,
    questions: block.questions.map((entry, i) => ({ ...entry, correct: entry.paired === i })),
    selection: undefined,
  }),
}
