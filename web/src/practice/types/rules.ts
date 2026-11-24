// What every Question type module shares: the Question, the Block it plays in, the Participant's actions, and the
// QuestionTypeRules interface a type module implements. The engine runs a Practice only through this interface.

export type QuestionType = 'true-false' | 'word-matching' | 'spelling' | 'multiple-choice' | 'ordered'

/** A Question as served for a Practice, its `time` already resolved against the Quiz default. */
export interface PracticeQuestion {
  type: QuestionType
  text: string
  options?: string[]
  answer: string[]
  time: number
  speak_text?: string
  speak_answer?: string
}

/** Text to read aloud, in the language of its `speak_text`. */
export interface Speech {
  text: string
  lang: string
}

/** How a Question's text is read aloud, or nothing if it has no `speak_text`. */
export const speechOf = ({ text, speak_text }: PracticeQuestion): Speech | undefined =>
  speak_text ? { text, lang: speak_text } : undefined

/** One Question of a Block; each type adds the Participant's answer to it. */
export interface Entry {
  question: PracticeQuestion
  /** Set when the Block is closed; a missing answer is wrong. */
  correct?: boolean
}

/** Same-type Questions shown and scored together; each type adds what its play needs. */
export interface BlockOf<T extends QuestionType, E extends Entry> {
  type: T
  questions: E[]
  /** Closed Blocks are scored and can no longer be answered. */
  closed: boolean
  /** Set when the Block is closed: every answer was correct. */
  allCorrect?: boolean
  /** Set when the Block is closed as time ran out, before the Participant was done with it. */
  timedOut?: boolean
}

export type TrueFalseAnswer = 'true' | 'false'

/** A word-matching column: the English words, or their Hungarian meanings. */
export type Side = 'word' | 'meaning'

/** What the Participant does in a Block, one verb per Practice action that answers. */
export type Action =
  | { verb: 'answer'; questionIndex: number; value: TrueFalseAnswer }
  | { verb: 'tap'; side: Side; index: number }
  | { verb: 'toggle'; option: number }
  | { verb: 'place'; tile: number }
  | { verb: 'takeBack'; place: number }
  | { verb: 'takeBackLast' }

/** How a scored answer shows: `right`, or `wrong`. */
export type Mark = 'right' | 'wrong'

/** What an action did to a Block. */
export interface Moved<B> {
  block: B
  /** A new text to read aloud. */
  speech?: Speech
  /** The Block may be done by itself now: the engine closes it if it is closable. */
  close?: boolean
}

/** Everything a Question type knows; the engine carries the rest of a Practice. */
export interface QuestionTypeRules<B extends BlockOf<QuestionType, Entry>, V extends { type: QuestionType }> {
  /** The number of Questions in one whole Block; a type is playable in a range holding at least one whole Block. */
  blockSize: number
  /**
   * The fewest Questions a Block of this type may have, if more than 1: the last Block takes the missing ones from
   * the Block before it, and a Practice never holds fewer of this type unless it holds none.
   */
  minBlockSize?: number
  /** Words that may show only once in a Practice: a later Question repeating one is left out. */
  uniqueKeys?(question: PracticeQuestion): string[]
  /** A new Block of these Questions, drawing what it shuffles from `random`. */
  form(questions: PracticeQuestion[], random: () => number): B
  /**
   * What is read aloud by itself on a Block that is not closed, as it appears or after an action: the Block with the
   * read Question marked, and its speech, even none. Nothing to read now leaves it undefined.
   */
  announce?(block: B): { block: B; speech: Speech | undefined } | undefined
  /**
   * Set for a type read aloud only once its Block is scored, as hearing it earlier would give its answer away: what
   * is read then, even nothing. Before scoring nothing is read, not even on request.
   */
  readOnceScored?(block: B): Speech | undefined
  /** What an action does to a Block that is not closed; an action that does not fit leaves it undefined. */
  act(block: B, action: Action): Moved<B> | undefined
  /** The Participant closes the Block with „Kész”; otherwise it closes by itself once the Participant is done. */
  closesByHand: boolean
  /** The Block can be closed now: by „Kész”, or by itself once the Participant is done. */
  closable(block: B): boolean
  /**
   * The Block with every Question's `correct` set: `submitted` by the Participant, or cut short as time ran out.
   * It also lets go of whatever was waiting for the Participant's next action.
   */
  score(block: B, submitted: boolean): B
  /** The Block as the Participant sees it: everything the screen shows of it. */
  view(block: B): V
}
