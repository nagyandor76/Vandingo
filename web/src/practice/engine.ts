// The Practice engine: the rules of one Practice, independent of the UI.
// Screens only render the state it returns and forward the Participant's actions.

export type QuestionType = 'true-false' | 'word-matching' | 'spelling' | 'multiple-choice' | 'ordered'

/** The question types a Practice can present, with the number of Questions in one whole Block. */
const blockSizes: Partial<Record<QuestionType, number>> = { 'true-false': 3, 'word-matching': 5, spelling: 1, 'multiple-choice': 1, ordered: 1 }

/** The Participant answers by choosing among the options of the Block's single Question, which are read aloud with it. */
const isOptionBased = (type: QuestionType) => type === 'multiple-choice' || type === 'ordered'

/**
 * The playable types a Practice draws from, given a range's Question count per type: a type is used
 * only if the range holds at least one whole Block of it. Nothing used means the Practice can't start.
 */
export function usableTypes(counts: Partial<Record<QuestionType, number>>): QuestionType[] {
  return (Object.keys(blockSizes) as QuestionType[]).filter((type) => (counts[type] ?? 0) >= blockSizes[type]!)
}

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

export type TrueFalseAnswer = 'true' | 'false'

/** One Question of a Block and the Participant's answer to it: a true–false statement, or a word-matching pair. */
export interface BlockQuestion {
  question: PracticeQuestion
  /** True–false: the answer given. */
  given?: TrueFalseAnswer
  /** Word-matching: the Block index of the Question whose meaning is paired with this word. */
  paired?: number
  /** Set when the Block is closed; a missing answer is wrong. */
  correct?: boolean
  /** True–false: the statement has been the topmost unanswered one, so it is never read aloud automatically again. */
  announced?: boolean
  /** Spelling: for each letter of the word in turn, the index of the tile placed there, if any. */
  placed?: (number | undefined)[]
  /** Spelling: the letters (by their place in the word) holding a tile, in the order the tiles were placed. */
  placingOrder?: number[]
  /** Multiple-choice and ordered: the indices in `options` of the chosen options, in the order they were chosen. */
  chosen?: number[]
}

/** Same-type Questions shown and scored together. */
export interface Block {
  type: QuestionType
  questions: BlockQuestion[]
  /** Closed Blocks are scored and can no longer be answered. */
  closed: boolean
  /** Set when the Block is closed: every answer was correct. */
  allCorrect?: boolean
  /** Set when the Block is closed as time ran out, before the Participant was done with it. */
  timedOut?: boolean
  /**
   * Word-matching: the Block indices of the Questions in the order their meanings are shown.
   * The words are shown in Block order, so the two columns are shuffled apart.
   */
  meaningOrder?: number[]
  /** Spelling: the lower-case letters on the tiles, in the order they are shown: the word's letters and two extras. */
  tiles?: string[]
  /**
   * Multiple-choice: the indices in the Question's `options`, in the order the options are shown. Ordered: the same,
   * in the order the items are shown before any is chosen.
   */
  optionOrder?: number[]
}

/** One place in the answer line of a spelling word: a character given in advance, or a letter to place. */
export type SpellingSlot =
  | { given: string }
  | {
      /** The letter placed here, if any; once scored, a right one in the word's own case. */
      letter?: string
      /** Set once the Block is scored: the right letter is here. */
      correct?: boolean
    }

/** A spelling Block as the Participant sees it. */
export interface SpellingView {
  meaning: string
  slots: SpellingSlot[]
  tiles: { letter: string; used: boolean }[]
  /** Set once the Block is scored: the word as it is written. */
  correctWord?: string
  /** The word can be heard on request: it is scored and has a reading. */
  hearable: boolean
}

/** How many random letters are dealt among the tiles besides the word's own. */
const extraTiles = 2

/** Only the letters a–z of a spelling word are spelled, in either case; every other character is given. */
const isSpelled = (character: string) => /^[a-z]$/i.test(character)

/** The letters to spell, in lower case. */
const spelledLetters = (text: string) => [...text].filter(isSpelled).map((letter) => letter.toLowerCase())

/** The spelling Block on screen as the Participant sees it. */
export function spellingView(block: Block): SpellingView {
  const [{ question, placed = [] }] = block.questions
  const tiles = block.tiles!
  const rightLetters = lettersRight(block.questions[0], tiles)
  let letterIndex = 0
  const slots = [...question.text].map((character): SpellingSlot => {
    if (!isSpelled(character)) return { given: character }
    const slot = letterIndex++
    const tile = placed[slot]
    const letter = tile === undefined ? undefined : tiles[tile]
    if (!block.closed) return { letter }
    return { letter: rightLetters[slot] ? character : letter, correct: rightLetters[slot] }
  })
  const used = new Set(placed)
  return {
    meaning: question.answer[0],
    slots,
    tiles: tiles.map((letter, i) => ({ letter, used: used.has(i) })),
    ...(block.closed && { correctWord: question.text }),
    hearable: hearable(block),
  }
}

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
  text: string
  options: MultipleChoiceOption[]
  /** The Question can be read aloud: whenever it has a `speak_text`. */
  hearable: boolean
}

/** The multiple-choice Block on screen as the Participant sees it. */
export function multipleChoiceView(block: Block): MultipleChoiceView {
  const entry = onlyQuestion(block)
  const { question, chosen = [] } = entry
  const options = question.options ?? []
  const right = optionsRight(entry)
  return {
    text: question.text,
    options: block.optionOrder!.map((option): MultipleChoiceOption => {
      const shown = { text: options[option], chosen: chosen.includes(option) }
      const marked = block.closed && (shown.chosen || question.answer.includes(shown.text))
      if (!marked) return { ...shown, faded: block.closed }
      return { ...shown, mark: right[option] && !block.timedOut ? 'right' : 'wrong', faded: false }
    }),
    hearable: hearable(block),
  }
}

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
  text: string
  items: OrderedItem[]
  /** The Question can be read aloud: whenever it has a `speak_text`. */
  hearable: boolean
}

/** The ordered Block on screen as the Participant sees it. */
export function orderedView(block: Block): OrderedView {
  const { question, chosen = [] } = onlyQuestion(block)
  const options = question.options ?? []
  return {
    text: question.text,
    items: shownOptions(block).map((option): OrderedItem => {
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

/** Text to read aloud, in the language of its `speak_text`. */
export interface Speech {
  text: string
  lang: string
}

/** How a Question's text is read aloud, or nothing if it has no `speak_text`. */
export const speechOf = ({ text, speak_text }: PracticeQuestion): Speech | undefined =>
  speak_text ? { text, lang: speak_text } : undefined

/** How an option of a multiple-choice Question is read aloud, or nothing if the Question has no `speak_answer`. */
const optionSpeechOf = ({ options = [], speak_answer }: PracticeQuestion, option: number): Speech | undefined =>
  speak_answer ? { text: options[option], lang: speak_answer } : undefined

/**
 * A spelling Block is read aloud only once it is scored, as hearing it earlier would give its answer away; it is
 * then read after its Block sound, whether answered right or wrong.
 */
export const readOnlyOnceScored = (block: Block) => block.type === 'spelling'

/** The single Question of a spelling, multiple-choice or ordered Block can be read aloud now: a spelling word only once scored. */
const hearable = (block: Block) =>
  (block.closed || !readOnlyOnceScored(block)) && speechOf(onlyQuestion(block).question) !== undefined

/** The single Question of a spelling, multiple-choice or ordered Block. */
const onlyQuestion = (block: Block) => block.questions[0]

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
   * The latest text to read aloud: the topmost unanswered statement, a multiple-choice Question as it appears, an
   * option just chosen, or one the Participant asked for.
   * A new one is a new object; it stays the same object until the next one, so it is read only once.
   */
  speech?: Speech
  /** Word-matching: the word or meaning tapped first, waiting for the other half of its pair. */
  selection?: Selection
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

/** Answers one statement of the current Block; a closed Block ignores it. */
export function answer(state: PracticeState, questionIndex: number, value: TrueFalseAnswer): PracticeState {
  const block = currentBlock(state)
  if (block.closed) return state
  const questions = block.questions.map((entry, i) => (i === questionIndex ? { ...entry, given: value } : entry))
  return announce(withCurrentBlock(state, { ...block, questions }))
}

/**
 * Reads aloud the topmost unanswered statement of the current true–false Block when it becomes the topmost
 * for the first time; without a `speak_text` it stays silent rather than reading the one below. A multiple-choice or
 * ordered Question is read once, as its Block appears.
 */
function announce(state: PracticeState): PracticeState {
  const block = currentBlock(state)
  if (!block || block.closed) return state
  const topIndex =
    block.type === 'true-false' ? block.questions.findIndex((entry) => entry.given === undefined)
    : isOptionBased(block.type) ? 0
    : -1
  if (topIndex < 0 || block.questions[topIndex].announced) return state
  const questions = block.questions.map((entry, i) => (i === topIndex ? { ...entry, announced: true } : entry))
  return { ...withCurrentBlock(state, { ...block, questions }), speech: speechOf(block.questions[topIndex].question) }
}

/**
 * Reads a Question of the current Block aloud on request, even once the Block is scored; without a
 * `speak_text` nothing is read, and a spelling word only once it is scored. Each request
 * is a new speech, so the same text can be heard again.
 */
export function readAloud(state: PracticeState, questionIndex: number): PracticeState {
  const block = currentBlock(state)
  if (readOnlyOnceScored(block) && !block.closed) return state
  const speech = speechOf(block.questions[questionIndex].question)
  return speech ? { ...state, speech } : state
}

/** A word-matching column: the English words, or their Hungarian meanings. */
export type Side = 'word' | 'meaning'

/** A tapped word or meaning, by its Question's index in the Block. */
export interface Selection {
  side: Side
  index: number
}

/**
 * Taps a word or a meaning of the current word-matching Block, given by its Question's index in the Block.
 * Two taps on opposite sides make a pair, starting on either side; tapping a paired word or meaning takes its
 * pair apart. Tapping the selected one again lets go of it; a scored Block ignores taps.
 */
export function tap(tapped: PracticeState, side: Side, index: number): PracticeState {
  const block = currentBlock(tapped)
  if (block.closed || block.type !== 'word-matching') return tapped
  // An English word is read aloud whatever the tap does; a Hungarian meaning stays silent.
  const state = side === 'word' ? readAloud(tapped, index) : tapped
  const { selection } = state
  const pairedWord =
    side === 'word'
      ? block.questions[index].paired === undefined ? -1 : index
      : block.questions.findIndex((entry) => entry.paired === index)
  if (pairedWord >= 0) return { ...unpair(state, pairedWord), selection: undefined }
  if (!selection || selection.side === side) {
    const same = selection?.side === side && selection.index === index
    return { ...state, selection: same ? undefined : { side, index } }
  }
  const [word, meaning] = side === 'word' ? [index, selection.index] : [selection.index, index]
  return { ...pair(state, word, meaning), selection: undefined }
}

/**
 * Pairs a word of the current word-matching Block with a meaning, both given by their Question's index
 * in the Block. A pair either one was in comes apart. Once every word is paired, the Block is scored.
 */
function pair(state: PracticeState, word: number, meaning: number): PracticeState {
  const block = currentBlock(state)
  if (block.closed || block.type !== 'word-matching') return state
  const questions = block.questions.map((entry, i) =>
    i === word ? { ...entry, paired: meaning } : entry.paired === meaning ? { ...entry, paired: undefined } : entry,
  )
  return closeBlock(withCurrentBlock(state, { ...block, questions }))
}

/** Takes the pair of a word of the current word-matching Block apart; a scored Block ignores it. */
function unpair(state: PracticeState, word: number): PracticeState {
  const block = currentBlock(state)
  if (block.closed || block.type !== 'word-matching') return state
  const questions = block.questions.map((entry, i) => (i === word ? { ...entry, paired: undefined } : entry))
  return withCurrentBlock(state, { ...block, questions })
}

const isFullyPaired = (block: Block) => block.questions.every((entry) => entry.paired !== undefined)

/**
 * Closes and scores the current Block; after the last one the Practice has its Result.
 * A word-matching Block closes only once every word is paired, a spelling Block once every letter is placed;
 * a true–false, multiple-choice or ordered Block whenever the Participant is done („Kész”).
 */
export function closeBlock(state: PracticeState): PracticeState {
  const block = currentBlock(state)
  if (block.closed) return state
  if ((block.type === 'word-matching' && !isFullyPaired(block)) || (block.type === 'spelling' && !isFullySpelled(block))) return state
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
 * Scores the current Block: `submitted` by the Participant, or cut short as time ran out. A multiple-choice or ordered
 * Question not submitted is wrong, whatever is chosen.
 */
function scoreCurrentBlock(state: PracticeState, { submitted }: { submitted: boolean }): PracticeState {
  const block = currentBlock(state)
  const correctOf = (entry: BlockQuestion, i: number) => {
    if (block.type === 'word-matching') return entry.paired === i
    if (block.type === 'spelling') return lettersRight(entry, block.tiles!).every(Boolean)
    if (block.type === 'multiple-choice') return submitted && optionsRight(entry).every(Boolean)
    if (block.type === 'ordered') return submitted && orderRight(entry)
    return entry.given === entry.question.answer[0]
  }
  const questions = block.questions.map((entry, i) => ({ ...entry, correct: correctOf(entry, i) }))
  const allCorrect = questions.every((entry) => entry.correct)
  const closed: Block = { ...block, questions, closed: true, allCorrect, ...(!submitted && { timedOut: true }) }
  const scored = { ...withCurrentBlock(state, closed), selection: undefined }
  const speech = readOnlyOnceScored(block) ? speechOf(onlyQuestion(block).question) : undefined
  return speech ? { ...scored, speech } : scored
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
 * from the usable types only. An English or Hungarian word is shown only once, so a word-matching
 * Question repeating an earlier pick's word is left out. A word-matching Block needs at least 2 pairs, so a lonely
 * word-matching Question is swapped for another playable Question of the range, or left out if there is none.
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
  const selected = candidates.slice(0, settings.max_questions)
  const wordMatching = selected.filter((question) => question.type === 'word-matching')
  if (wordMatching.length !== 1) return selected
  const others = selected.filter((question) => question !== wordMatching[0])
  const swap = candidates.slice(settings.max_questions).find((question) => question.type !== 'word-matching')
  return swap ? [...others, swap] : others
}

/** Keeps the first word-matching Question of each English and each Hungarian word, ignoring case and surrounding spaces. */
function withoutRepeatedWords(questions: PracticeQuestion[]): PracticeQuestion[] {
  const seen = new Set<string>()
  const normalized = (word: string) => word.trim().toLowerCase()
  return questions.filter((question) => {
    if (question.type !== 'word-matching') return true
    const english = `en:${normalized(question.text)}`
    const hungarian = `hu:${normalized(question.answer[0])}`
    if (seen.has(english) || seen.has(hungarian)) return false
    seen.add(english).add(hungarian)
    return true
  })
}

/**
 * Groups the selected Questions into same-type Blocks of a whole Block's size; the last of a type may be
 * shorter. A word-matching Block needs at least 2 pairs, so a single pair left over takes one more from the
 * Block before it. Each next Block's type is picked at random, weighted by the Questions left of each type.
 */
function toBlocks(questions: PracticeQuestion[], random: () => number): Block[] {
  const queues = (Object.entries(blockSizes) as [QuestionType, number][]).map(([type, size]) => {
    const ofType = questions.filter((question) => question.type === type)
    const sizes = Array.from({ length: Math.ceil(ofType.length / size) }, (_, i) => Math.min(size, ofType.length - i * size))
    if (type === 'word-matching' && sizes.length > 1 && sizes.at(-1) === 1) {
      sizes[sizes.length - 2]--
      sizes[sizes.length - 1]++
    }
    let offset = 0
    return sizes.map((count): Block => {
      const block: Block = { type, questions: ofType.slice(offset, offset + count).map((question) => ({ question })), closed: false }
      if (type === 'word-matching') block.meaningOrder = shuffledApart([...block.questions.keys()], random)
      if (type === 'spelling') block.tiles = dealTiles(block.questions[0].question.text, random)
      if (type === 'multiple-choice') block.optionOrder = shuffledApart([...(block.questions[0].question.options ?? []).keys()], random)
      if (type === 'ordered') block.optionOrder = shuffledOutOfOrder(block.questions[0].question, random)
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

/**
 * The indices in the Question's `options` of a multiple-choice or ordered Block, in the order they are shown. An ordered
 * Block shows its chosen items first, in the order they were chosen, then the rest in their shuffled order.
 */
function shownOptions(block: Block): number[] {
  if (block.type !== 'ordered') return block.optionOrder!
  const chosen = onlyQuestion(block).chosen ?? []
  return [...chosen, ...block.optionOrder!.filter((option) => !chosen.includes(option))]
}

/**
 * Chooses an option of the current multiple-choice or ordered Block, given by its place among the options shown, or
 * lets go of it if it is chosen; a scored Block ignores it. A chosen option is read aloud if the Question has a
 * `speak_answer`. An ordered Block's chosen item goes after the ones chosen before it; one let go of goes back to its
 * own place among the rest, and those after it move up.
 */
export function toggle(state: PracticeState, option: number): PracticeState {
  const block = currentBlock(state)
  if (block.closed || !isOptionBased(block.type)) return state
  const index = shownOptions(block)[option]
  if (index === undefined) return state
  const entry = onlyQuestion(block)
  const chosen = entry.chosen ?? []
  const lettingGo = chosen.includes(index)
  const questions = [{ ...entry, chosen: lettingGo ? chosen.filter((i) => i !== index) : [...chosen, index] }]
  const toggled = withCurrentBlock(state, { ...block, questions })
  const speech = lettingGo ? undefined : optionSpeechOf(entry.question, index)
  return speech ? { ...toggled, speech } : toggled
}

/**
 * Places a tile of the current spelling Block, given by its index, in the first empty letter slot; a used tile
 * and a scored Block ignore it.
 */
export function place(state: PracticeState, tile: number): PracticeState {
  const block = currentBlock(state)
  if (block.closed || block.type !== 'spelling') return state
  const [entry] = block.questions
  const placed = entry.placed ?? spelledLetters(entry.question.text).map(() => undefined)
  const slot = placed.indexOf(undefined)
  const onScreen = Number.isInteger(tile) && tile >= 0 && tile < block.tiles!.length
  if (slot < 0 || !onScreen || placed.includes(tile)) return state
  const questions = [{ ...entry, placed: placed.with(slot, tile), placingOrder: [...(entry.placingOrder ?? []), slot] }]
  return closeBlock(withCurrentBlock(state, { ...block, questions }))
}

/** Takes the last placed letter of the current spelling Block back to its tile; a scored Block ignores it. */
export function takeBackLast(state: PracticeState): PracticeState {
  const block = currentBlock(state)
  if (block.closed || block.type !== 'spelling') return state
  const last = block.questions[0].placingOrder?.at(-1)
  return last === undefined ? state : takeBackLetter(state, last)
}

/**
 * Takes back the letter placed at a place in the answer line of the current spelling Block, counting given
 * characters too; an empty or given place and a scored Block ignore it.
 */
export function takeBack(state: PracticeState, place: number): PracticeState {
  const block = currentBlock(state)
  if (block.closed || block.type !== 'spelling') return state
  const characters = [...block.questions[0].question.text]
  if (!isSpelled(characters[place] ?? '')) return state
  const letter = characters.slice(0, place).filter(isSpelled).length
  return block.questions[0].placed?.[letter] === undefined ? state : takeBackLetter(state, letter)
}

/** Takes back the tile on one letter of the spelling word, given by the letter's place in the word. */
function takeBackLetter(state: PracticeState, letter: number): PracticeState {
  const block = currentBlock(state)
  const [entry] = block.questions
  const questions = [
    {
      ...entry,
      placed: entry.placed!.with(letter, undefined),
      placingOrder: entry.placingOrder!.filter((placedLetter) => placedLetter !== letter),
    },
  ]
  return withCurrentBlock(state, { ...block, questions })
}

/** For each option of a multiple-choice Question in turn, whether it is chosen exactly if it is a right answer. */
const optionsRight = ({ question, chosen = [] }: BlockQuestion) =>
  (question.options ?? []).map((option, i) => chosen.includes(i) === question.answer.includes(option))

/** The chosen items of an ordered Question are exactly its right answers, in their right order. */
const orderRight = ({ question, chosen = [] }: BlockQuestion) =>
  chosen.length === question.answer.length && chosen.every((option, i) => question.options?.[option] === question.answer[i])

/** Every letter slot of the spelling word holds a tile; `placed` has one entry per letter once a tile is placed. */
const isFullySpelled = (block: Block) => {
  const { placed } = block.questions[0]
  return placed !== undefined && !placed.includes(undefined)
}

/** For each letter of a spelling word in turn, whether the tile placed there shows it; an empty slot is wrong. */
const lettersRight = (entry: BlockQuestion, tiles: string[]) =>
  spelledLetters(entry.question.text).map((letter, i) => {
    const tile = entry.placed?.[i]
    return tile !== undefined && tiles[tile] === letter
  })

/**
 * The tiles of a spelling word: one per letter and the extra random letters, in alphabetical order, so the same
 * letters stand side by side. The first extra letter falls among the word's own (after its alphabetically first
 * letter, before its last), so the tiles never show the word in one piece; the others may be any letter. A word with
 * no letter between its first and last (`a`, `ab`) gets any extra letters.
 */
function dealTiles(text: string, random: () => number): string[] {
  const letters = spelledLetters(text)
  const codes = letters.map((letter) => letter.charCodeAt(0))
  const [first, last] = [Math.min(...codes), Math.max(...codes)]
  const letterFrom = (from: number, to: number) => String.fromCharCode(from + Math.floor(random() * (to - from + 1)))
  const anyLetter = () => letterFrom('a'.charCodeAt(0), 'z'.charCodeAt(0))
  const extras = Array.from({ length: extraTiles }, (_, i) =>
    i === 0 && last - first > 1 ? letterFrom(first + 1, last - 1) : anyLetter(),
  )
  return [...letters, ...extras].sort()
}

/** Shuffles the indices so that the order always differs from the original one, rotating it if the draw left it in place. */
function shuffledApart(indices: number[], random: () => number): number[] {
  const order = shuffle(indices, random)
  return order.every((index, i) => index === indices[i]) ? [...order.slice(1), order[0]] : order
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

/** Fisher–Yates shuffle into a new array. */
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
