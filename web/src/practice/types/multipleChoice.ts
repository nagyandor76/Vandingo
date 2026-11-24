// Multiple-choice: one Question per Block with its options shuffled; any number of them is chosen, and „Kész” scores it.

import { shuffledApart } from '../shuffle.ts'
import { announceQuestion, blockSize, formBlock, hearable, toggleChosen, type OptionBlock, type OptionEntry } from './options.ts'
import type { QuestionTypeRules } from './rules.ts'

export type MultipleChoiceBlock = OptionBlock<'multiple-choice'>

/** One option of a multiple-choice Block as the Participant sees it. */
export interface MultipleChoiceOption {
  text: string
  chosen: boolean
  /**
   * Set once the Block is scored, on a right answer and on a chosen option: `right` for a right answer chosen,
   * `wrong` for a wrong option chosen or a right answer missed. When time ran out before „Kész”, every right answer
   * is `wrong`, as none was answered in time.
   */
  mark?: 'right' | 'wrong'
  /** Once the Block is scored, an option left out of the scoring: neither chosen nor a right answer. */
  faded: boolean
}

/** A multiple-choice Block as the Participant sees it: the question and its options in the order they are shown. */
export interface MultipleChoiceView {
  type: 'multiple-choice'
  text: string
  options: MultipleChoiceOption[]
  /** The Question can be read aloud: whenever it has a `speak_text`. */
  hearable: boolean
}

/** For each option of a multiple-choice Question in turn, whether it is chosen exactly if it is a right answer. */
const optionsRight = ({ question, chosen = [] }: OptionEntry) =>
  (question.options ?? []).map((option, i) => chosen.includes(i) === question.answer.includes(option))

/** The multiple-choice Block on screen as the Participant sees it. */
function multipleChoiceView(block: MultipleChoiceBlock): MultipleChoiceView {
  const [entry] = block.questions
  const { question, chosen = [] } = entry
  const options = question.options ?? []
  const right = optionsRight(entry)
  return {
    type: 'multiple-choice',
    text: question.text,
    options: block.optionOrder.map((option): MultipleChoiceOption => {
      const shown = { text: options[option], chosen: chosen.includes(option) }
      const marked = block.closed && (shown.chosen || question.answer.includes(shown.text))
      if (!marked) return { ...shown, faded: block.closed }
      return { ...shown, mark: right[option] && !block.timedOut ? 'right' : 'wrong', faded: false }
    }),
    hearable: hearable(block),
  }
}

export const multipleChoice: QuestionTypeRules<MultipleChoiceBlock, MultipleChoiceView> = {
  blockSize,
  form: (questions, random) =>
    formBlock('multiple-choice', questions, shuffledApart([...(questions[0].options ?? []).keys()], random)),
  announce: announceQuestion,
  readOnlyOnceScored: false,
  /** `toggle`: chooses an option, given by its place among the options shown, or lets go of it. */
  act: (block, action) => (action.verb === 'toggle' ? toggleChosen(block, block.optionOrder, action.option) : undefined),
  closesByHand: true,
  closable: () => true,
  /** Right only if submitted with every right option chosen and nothing else. */
  score: (block, submitted) => ({
    ...block,
    questions: block.questions.map((entry) => ({ ...entry, correct: submitted && optionsRight(entry).every(Boolean) })),
  }),
  view: multipleChoiceView,
}
