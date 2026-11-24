// The Practice engine: the rules of one Practice, independent of the UI.
// Screens only render the state it returns and forward the Participant's actions.
// What a Question type knows lives in its module under `types/`; the engine carries the run common to every type:
// selection, the order of the Blocks, closing and scoring them, the countdown and moving on.

import { shuffle } from './shuffle.ts'
import { playableTypes, rulesOf, rulesOfType, type Block, type BlockView } from './types/index.ts'
import { speechOf, type Action, type PracticeQuestion, type QuestionType, type Speech } from './types/rules.ts'

export type { Block, BlockQuestion, BlockView } from './types/index.ts'
export type { Action, Mark, PracticeQuestion, QuestionType, Side, Speech, TrueFalseAnswer } from './types/rules.ts'
export { speechOf } from './types/rules.ts'
export type { TrueFalseBlock, TrueFalseEntry, TrueFalseStatement, TrueFalseView } from './types/trueFalse.ts'
export type { Selection, WordMatchingBlock, WordMatchingEntry, WordMatchingTile, WordMatchingView } from './types/wordMatching.ts'
export type { SpellingBlock, SpellingSlot, SpellingView } from './types/spelling.ts'
export type { MultipleChoiceBlock, MultipleChoiceOption, MultipleChoiceView } from './types/multipleChoice.ts'
export type { OrderedBlock, OrderedItem, OrderedView } from './types/ordered.ts'

/**
 * The playable types a Practice draws from, given a range's Question count per type: a type is used
 * only if the range holds at least one whole Block of it. Nothing used means the Practice can't start.
 */
export function usableTypes(counts: Partial<Record<QuestionType, number>>): QuestionType[] {
  return playableTypes.filter((type) => (counts[type] ?? 0) >= rulesOfType(type).blockSize)
}

export interface SubjectSettings {
  max_questions: number
  auto_advance: boolean
}

export interface PracticeInput {
  questions: PracticeQuestion[]
  settings: SubjectSettings
  /** Returns a number in [0, 1), like Math.random. */
  random: () => number
  /** Returns the current time in milliseconds, like Date.now. */
  clock: () => number
}

/** The scores of a finished Practice: what its Result records, apart from who, what and when. */
export interface PracticeResult {
  /** The number of selected Questions, even if time ran out before some were shown. */
  total: number
  correct: number
  incorrect: number
  scorePercent: number
  timeLimitSeconds: number
  /** From the start until the last Block was scored; the whole time limit if time ran out. */
  elapsedSeconds: number
}

/** Passed: every selected Question answered correctly. */
export const isPassed = (result: PracticeResult) => result.correct === result.total

/**
 * A Block read aloud only once it is scored (spelling), as hearing it earlier would give its answer away; it is
 * then read after its Block sound, whether answered right or wrong.
 */
export const readOnlyOnceScored = (block: Block) => rulesOf(block).readOnlyOnceScored

/** A Block as the Participant sees it: everything its screen shows of it. */
export const viewOf = (block: Block): BlockView => rulesOf(block).view(block)

/** The Participant closes the Block with „Kész”; the others close by themselves once the Participant is done. */
export const closesByHand = (block: Block) => rulesOf(block).closesByHand

export interface PracticeState {
  /** Every Block of the Practice, in the order they are shown. */
  blocks: Block[]
  /** The Block on screen. */
  blockIndex: number
  timeLimitSeconds: number
  remainingSeconds: number
  /** Set as soon as the last Block is scored, or time runs out. */
  result?: PracticeResult
  /** The Participant moved on from the last Block: show the summary. */
  finished: boolean
  /**
   * The latest text to read aloud: what the Block's type reads by itself (the topmost unanswered statement, a
   * multiple-choice or ordered Question as it appears, a scored spelling word), what an action reads (an English word
   * tapped, an option chosen), or one the Participant asked for.
   * A new one is a new object; it stays the same object until the next one, so it is read only once.
   */
  speech?: Speech
  clock: () => number
  startedAt: number
}

export function startPractice(input: PracticeInput): PracticeState {
  const selected = select(input)
  const timeLimitSeconds = selected.reduce((sum, question) => sum + question.time, 0)
  return announce({
    blocks: toBlocks(selected, input.random),
    blockIndex: 0,
    timeLimitSeconds,
    remainingSeconds: timeLimitSeconds,
    finished: false,
    clock: input.clock,
    startedAt: input.clock(),
  })
}

export const currentBlock = (state: PracticeState): Block => state.blocks[state.blockIndex]

/**
 * Does what the Participant did in the current Block, as its type's rules say; a closed Block and an action that does
 * not fit its type ignore it. A Block done by itself (every word paired, every letter placed) is then scored.
 */
export function act(state: PracticeState, action: Action): PracticeState {
  const block = currentBlock(state)
  if (block.closed) return state
  const moved = rulesOf(block).act(block, action)
  if (!moved) return state
  const changed = withCurrentBlock(state, moved.block)
  const spoken = moved.speech ? { ...changed, speech: moved.speech } : changed
  return moved.close ? closeBlock(spoken) : announce(spoken)
}

/** Reads aloud what the current Block's type reads by itself now, if anything; a closed Block reads nothing. */
function announce(state: PracticeState): PracticeState {
  const block = currentBlock(state)
  if (!block || block.closed) return state
  const announced = rulesOf(block).announce?.(block)
  if (!announced) return state
  return { ...withCurrentBlock(state, announced.block), speech: announced.speech }
}

/**
 * Reads a Question of the current Block aloud on request, even once the Block is scored; without a
 * `speak_text` nothing is read, and a spelling word only once it is scored. Each request
 * is a new speech, so the same text can be heard again.
 */
export function readAloud(state: PracticeState, questionIndex: number): PracticeState {
  const block = currentBlock(state)
  if (readOnlyOnceScored(block) && !block.closed) return state
  const entry = block.questions[questionIndex]
  const speech = entry && speechOf(entry.question)
  return speech ? { ...state, speech } : state
}

/**
 * Closes and scores the current Block if its type lets it close now; after the last one the Practice has its Result.
 * A word-matching Block closes only once every word is paired, a spelling Block once every letter is placed;
 * a true–false, multiple-choice or ordered Block whenever the Participant is done („Kész”).
 */
export function closeBlock(state: PracticeState): PracticeState {
  const block = currentBlock(state)
  if (block.closed || !rulesOf(block).closable(block)) return state
  const closed = scoreCurrentBlock(state, { submitted: true })
  if (state.blockIndex < state.blocks.length - 1) return closed
  const elapsedSeconds = Math.min(Math.round(elapsedMs(state) / 1000), state.timeLimitSeconds)
  return { ...closed, result: score(closed, elapsedSeconds) }
}

/**
 * Lets the countdown follow the clock. When time runs out, the current Block is scored and
 * the Practice has its Result: whatever was not answered or not shown is wrong.
 */
export function tick(state: PracticeState): PracticeState {
  if (state.result) return state
  const remainingSeconds = Math.max(0, Math.ceil(state.timeLimitSeconds - elapsedMs(state) / 1000))
  if (remainingSeconds > 0) return remainingSeconds === state.remainingSeconds ? state : { ...state, remainingSeconds }
  const closed = currentBlock(state).closed ? state : scoreCurrentBlock(state, { submitted: false })
  return { ...closed, remainingSeconds, result: score(closed, state.timeLimitSeconds) }
}

const elapsedMs = (state: PracticeState) => state.clock() - state.startedAt

/**
 * Scores the current Block as its type's rules say: `submitted` by the Participant, or cut short as time ran out.
 * A Block read aloud only once scored is read now.
 */
function scoreCurrentBlock(state: PracticeState, { submitted }: { submitted: boolean }): PracticeState {
  const block = currentBlock(state)
  const scored = rulesOf(block).score(block, submitted)
  const allCorrect = scored.questions.every((entry) => entry.correct)
  const closed: Block = { ...scored, closed: true, allCorrect, ...(!submitted && { timedOut: true }) }
  const withClosed = withCurrentBlock(state, closed)
  const speech = readOnlyOnceScored(block) ? speechOf(block.questions[0].question) : undefined
  return speech ? { ...withClosed, speech } : withClosed
}

/** Moves on from a closed Block to the next one, or to the summary once the Practice has its Result. */
export function next(state: PracticeState): PracticeState {
  if (!currentBlock(state).closed) return state
  if (state.result) return { ...state, finished: true }
  return announce({ ...state, blockIndex: state.blockIndex + 1 })
}

/** Every selected Question counts; anything not scored correct is wrong. */
function score(state: PracticeState, elapsedSeconds: number): PracticeResult {
  const questions = state.blocks.flatMap((block) => block.questions)
  const total = questions.length
  const correct = questions.filter((entry) => entry.correct).length
  // Rounded down, so only an all-correct Practice shows 100% (Passed).
  const scorePercent = total === 0 ? 0 : Math.floor((correct / total) * 100)
  return { total, correct, incorrect: total - correct, scorePercent, timeLimitSeconds: state.timeLimitSeconds, elapsedSeconds }
}

const withCurrentBlock = (state: PracticeState, block: Block): PracticeState => ({
  ...state,
  blocks: state.blocks.map((b, i) => (i === state.blockIndex ? block : b)),
})

/**
 * Picks the Practice's Questions at random, without repetition, up to the Subject's maximum,
 * from the usable types only. A word its type keeps unique (a word-matching English or Hungarian word) is shown only
 * once, so a Question repeating an earlier pick's word is left out. A type whose Block needs more Questions than the
 * pick holds of it (a lonely word-matching pair) has them swapped for other playable Questions of the range, or left
 * out if there are none.
 */
function select({ questions, settings, random }: PracticeInput): PracticeQuestion[] {
  const counts: Partial<Record<QuestionType, number>> = {}
  for (const { type } of questions) counts[type] = (counts[type] ?? 0) + 1
  const types = usableTypes(counts)
  const candidates = withoutRepeatedWords(
    shuffle(
      questions.filter((question) => types.includes(question.type)),
      random,
    ),
  )
  let selected = candidates.slice(0, settings.max_questions)
  let rest = candidates.slice(settings.max_questions)
  for (const type of types) {
    const lonely = selected.filter((question) => question.type === type)
    if (lonely.length === 0 || lonely.length >= (rulesOfType(type).minBlockSize ?? 1)) continue
    const swaps = rest.filter((question) => question.type !== type).slice(0, lonely.length)
    selected = [...selected.filter((question) => question.type !== type), ...swaps]
    rest = rest.filter((question) => !swaps.includes(question))
  }
  return selected
}

/** Keeps the first Question of each word its type keeps unique. */
function withoutRepeatedWords(questions: PracticeQuestion[]): PracticeQuestion[] {
  const seen = new Set<string>()
  return questions.filter((question) => {
    const keys = rulesOfType(question.type).uniqueKeys?.(question) ?? []
    if (keys.some((key) => seen.has(key))) return false
    for (const key of keys) seen.add(key)
    return true
  })
}

/**
 * Groups the selected Questions into same-type Blocks of a whole Block's size; the last of a type may be
 * shorter, but not shorter than its type's least: a single word-matching pair left over takes one more from the Block
 * before it. Each next Block's type is picked at random, weighted by the Questions left of each type.
 */
function toBlocks(questions: PracticeQuestion[], random: () => number): Block[] {
  const queues = playableTypes.map((type) => {
    const { blockSize, minBlockSize = 1, form } = rulesOfType(type)
    const ofType = questions.filter((question) => question.type === type)
    const sizes = Array.from({ length: Math.ceil(ofType.length / blockSize) }, (_, i) => Math.min(blockSize, ofType.length - i * blockSize))
    const missing = minBlockSize - (sizes.at(-1) ?? minBlockSize)
    if (sizes.length > 1 && missing > 0) {
      sizes[sizes.length - 2] -= missing
      sizes[sizes.length - 1] += missing
    }
    let offset = 0
    return sizes.map((count) => {
      const block = form(ofType.slice(offset, offset + count), random)
      offset += count
      return block
    })
  })

  const blocks: Block[] = []
  const left = (queue: Block[]) => queue.reduce((sum, block) => sum + block.questions.length, 0)
  for (let total = questions.length; total > 0; ) {
    let pick = random() * total
    const queue = queues.find((q) => (pick -= left(q)) < 0) ?? queues.findLast((q) => q.length > 0)!
    const block = queue.shift()!
    blocks.push(block)
    total -= block.questions.length
  }
  return blocks
}
