// True–false: Blocks of 3 statements, each answered true or false, closed by „Kész”.

import { speechOf, type BlockOf, type Entry, type Mark, type QuestionTypeRules, type TrueFalseAnswer } from './rules.ts'

export interface TrueFalseEntry extends Entry {
  /** The answer given. */
  given?: TrueFalseAnswer
  /** The statement has been the topmost unanswered one, so it is never read aloud automatically again. */
  announced?: boolean
}

export type TrueFalseBlock = BlockOf<'true-false', TrueFalseEntry>

/** One statement of a true–false Block as the Participant sees it. */
export interface TrueFalseStatement {
  text: string
  /** Tapping the statement reads it aloud again: it has a `speak_text`. */
  hearable: boolean
  /** The answer given. */
  given?: TrueFalseAnswer
  /** The answer shown pressed: the one given; once scored, the right answer on a wrong or missing one. */
  pressed?: TrueFalseAnswer
  /** Set once the Block is scored: whether the answer given was right. */
  mark?: Mark
}

/** A true–false Block as the Participant sees it: its statements, top to bottom. */
export interface TrueFalseView {
  type: 'true-false'
  statements: TrueFalseStatement[]
}

/** The true–false Block on screen as the Participant sees it. */
function trueFalseView(block: TrueFalseBlock): TrueFalseView {
  return {
    type: 'true-false',
    statements: block.questions.map(({ question, given, correct }): TrueFalseStatement => {
      const shown = { text: question.text, hearable: speechOf(question) !== undefined, given }
      if (!block.closed) return { ...shown, pressed: given }
      return { ...shown, pressed: correct ? given : (question.answer[0] as TrueFalseAnswer), mark: correct ? 'right' : 'wrong' }
    }),
  }
}

export const trueFalse: QuestionTypeRules<TrueFalseBlock, TrueFalseView> = {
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
  closesByHand: true,
  closable: () => true,
  score: (block) => ({
    ...block,
    questions: block.questions.map((entry) => ({ ...entry, correct: entry.given === entry.question.answer[0] })),
  }),
  view: trueFalseView,
}
