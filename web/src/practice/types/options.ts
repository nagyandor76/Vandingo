// What the multiple-choice and ordered types share, and only they use: a single Question per Block, read aloud as the
// Block appears, answered by choosing among its options. Scoring, shuffling and the view stay with each type.

import { speechOf, type BlockOf, type Entry, type Moved, type PracticeQuestion, type QuestionType, type Speech } from './rules.ts'

export interface OptionEntry extends Entry {
  /** The indices in `options` of the chosen options, in the order they were chosen. */
  chosen?: number[]
  /** The Question has been read aloud as its Block appeared, so it is never read aloud automatically again. */
  announced?: boolean
}

export interface OptionBlock<T extends QuestionType> extends BlockOf<T, OptionEntry> {
  /** The indices in the Question's `options`, in the order they are shown before any is chosen. */
  optionOrder: number[]
}

/** One Question per Block. */
export const blockSize = 1

/** A Block of its single Question, its options shown in `optionOrder`. */
export const formBlock = <T extends QuestionType>(type: T, questions: PracticeQuestion[], optionOrder: number[]): OptionBlock<T> => ({
  type,
  questions: questions.map((question) => ({ question })),
  closed: false,
  optionOrder,
})

/** Reads the Question aloud once, as its Block appears. */
export function announceQuestion<B extends OptionBlock<QuestionType>>(block: B): { block: B; speech: Speech | undefined } | undefined {
  const [entry] = block.questions
  if (entry.announced) return undefined
  return { block: { ...block, questions: [{ ...entry, announced: true }] }, speech: speechOf(entry.question) }
}

/** The Question can be read aloud: whenever it has a `speak_text`. */
export const hearable = (block: OptionBlock<QuestionType>) => speechOf(block.questions[0].question) !== undefined

/** How an option is read aloud, or nothing if the Question has no `speak_answer`. */
const optionSpeechOf = ({ options = [], speak_answer }: PracticeQuestion, option: number): Speech | undefined =>
  speak_answer ? { text: options[option], lang: speak_answer } : undefined

/**
 * Chooses an option, given by its place among the options `shown`, or lets go of it if it is chosen; a place with no
 * option is ignored. A chosen option goes after the ones chosen before it, and is read aloud if the Question has a
 * `speak_answer`.
 */
export function toggleChosen<B extends OptionBlock<QuestionType>>(block: B, shown: number[], option: number): Moved<B> | undefined {
  const index = shown[option]
  if (index === undefined) return undefined
  const [entry] = block.questions
  const chosen = entry.chosen ?? []
  const lettingGo = chosen.includes(index)
  const moved = { block: { ...block, questions: [{ ...entry, chosen: lettingGo ? chosen.filter((i) => i !== index) : [...chosen, index] }] } }
  const speech = lettingGo ? undefined : optionSpeechOf(entry.question, index)
  return speech ? { ...moved, speech } : moved
}
