// The playable Question types, each with its rules. A Practice draws only from these, in this order; adding or
// removing a type is a line here plus its module.

import { multipleChoice, type MultipleChoiceBlock } from './multipleChoice.ts'
import { ordered, type OrderedBlock } from './ordered.ts'
import type { QuestionType, QuestionTypeRules } from './rules.ts'
import { spelling, type SpellingBlock } from './spelling.ts'
import { trueFalse, type TrueFalseBlock } from './trueFalse.ts'
import { wordMatching, type WordMatchingBlock } from './wordMatching.ts'

/** Same-type Questions shown and scored together, each type with the fields of its own play. */
export type Block = TrueFalseBlock | WordMatchingBlock | SpellingBlock | MultipleChoiceBlock | OrderedBlock

/** One Question of a Block and the Participant's answer to it. */
export type BlockQuestion = Block['questions'][number]

type BlockOfType<T extends QuestionType> = Extract<Block, { type: T }>

export const questionTypes: { [T in QuestionType]: QuestionTypeRules<BlockOfType<T>> } = {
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
export const rulesOf = <B extends Block>(block: B) => questionTypes[block.type] as unknown as QuestionTypeRules<B>

/** The rules of a type, for the Blocks it forms. */
export const rulesOfType = (type: QuestionType) => questionTypes[type] as unknown as QuestionTypeRules<Block>
