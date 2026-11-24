// The playable Question types, each with its rules. A Practice draws only from these, in this order; adding or
// removing a type is its module plus its lines here: its import, its types re-exported, its Block and view in the
// unions, its rules in `questionTypes`.

import { multipleChoice, type MultipleChoiceBlock, type MultipleChoiceView } from './multipleChoice.ts'
import { ordered, type OrderedBlock, type OrderedView } from './ordered.ts'
import type { QuestionType, QuestionTypeRules } from './rules.ts'
import { spelling, type SpellingBlock, type SpellingView } from './spelling.ts'
import { trueFalse, type TrueFalseBlock, type TrueFalseView } from './trueFalse.ts'
import { wordMatching, type WordMatchingBlock, type WordMatchingView } from './wordMatching.ts'

// Every type a type module declares, so the layers above import them from one place.
export type * from './rules.ts'
export type * from './trueFalse.ts'
export type * from './wordMatching.ts'
export type * from './spelling.ts'
export type * from './multipleChoice.ts'
export type * from './ordered.ts'

/** Same-type Questions shown and scored together, each type with the fields of its own play. */
export type Block = TrueFalseBlock | WordMatchingBlock | SpellingBlock | MultipleChoiceBlock | OrderedBlock

/** A Block as the Participant sees it, each type with what its screen shows. */
export type BlockView = TrueFalseView | WordMatchingView | SpellingView | MultipleChoiceView | OrderedView

/** One Question of a Block and the Participant's answer to it. */
export type BlockQuestion = Block['questions'][number]

type BlockOfType<T extends QuestionType> = Extract<Block, { type: T }>
type ViewOfType<T extends QuestionType> = Extract<BlockView, { type: T }>

export const questionTypes: { [T in QuestionType]: QuestionTypeRules<BlockOfType<T>, ViewOfType<T>> } = {
  'true-false': trueFalse,
  'word-matching': wordMatching,
  spelling,
  'multiple-choice': multipleChoice,
  ordered,
}

/** The playable types, in the order a Practice forms their Blocks. */
export const playableTypes = Object.keys(questionTypes) as QuestionType[]

/**
 * The rules of a Block's own type. The one place a Block meets its type's rules: TypeScript can't relate a union
 * Block to the matching member of `questionTypes` by itself.
 */
export const rulesOf = <B extends Block>(block: B) => questionTypes[block.type] as unknown as QuestionTypeRules<B, BlockView>

/** The rules of a type, for the Blocks it forms. */
export const rulesOfType = (type: QuestionType) => questionTypes[type] as unknown as QuestionTypeRules<Block, BlockView>
