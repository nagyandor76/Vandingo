// True–false: Blocks of 3 statements, each answered true or false, closed by „Kész”.

import { speechOf, type BlockOf, type Entry, type QuestionTypeRules, type TrueFalseAnswer } from './rules.ts'

export interface TrueFalseEntry extends Entry {
  /** The answer given. */
  given?: TrueFalseAnswer
  /** The statement has been the topmost unanswered one, so it is never read aloud automatically again. */
  announced?: boolean
}

export type TrueFalseBlock = BlockOf<'true-false', TrueFalseEntry>

export const trueFalse: QuestionTypeRules<TrueFalseBlock> = {
  blockSize: 3,
  form: (questions) => ({ type: 'true-false', questions: questions.map((question) => ({ question })), closed: false }),
  /**
   * Reads aloud the topmost unanswered statement when it becomes the topmost for the first time; without a
   * `speak_text` it stays silent rather than reading the one below.
   */
  announce(block) {
    const top = block.questions.findIndex((entry) => entry.given === undefined)
    if (top < 0 || block.questions[top].announced) return undefined
    const questions = block.questions.map((entry, i) => (i === top ? { ...entry, announced: true } : entry))
    return { block: { ...block, questions }, speech: speechOf(block.questions[top].question) }
  },
  readOnlyOnceScored: false,
  /** Answers one statement. */
  act(block, action) {
    if (action.verb !== 'answer') return undefined
    const questions = block.questions.map((entry, i) => (i === action.questionIndex ? { ...entry, given: action.value } : entry))
    return { block: { ...block, questions } }
  },
  closable: () => true,
  score: (block) => ({
    ...block,
    questions: block.questions.map((entry) => ({ ...entry, correct: entry.given === entry.question.answer[0] })),
  }),
}
