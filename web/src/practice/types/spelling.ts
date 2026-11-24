// Spelling: one word per Block, spelled from letter tiles, scored by itself once every letter is placed and read aloud
// only then, as hearing it earlier would give its answer away.

import { speechOf, type BlockOf, type Entry, type QuestionTypeRules } from './rules.ts'

export interface SpellingEntry extends Entry {
  /** For each letter of the word in turn, the index of the tile placed there, if any. */
  placed?: (number | undefined)[]
  /** The letters (by their place in the word) holding a tile, in the order the tiles were placed. */
  placingOrder?: number[]
}

export interface SpellingBlock extends BlockOf<'spelling', SpellingEntry> {
  /** The lower-case letters on the tiles, in the order they are shown: the word's letters and two extras. */
  tiles: string[]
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
  type: 'spelling'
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

/** For each letter of a spelling word in turn, whether the tile placed there shows it; an empty slot is wrong. */
const lettersRight = (entry: SpellingEntry, tiles: string[]) =>
  spelledLetters(entry.question.text).map((letter, i) => {
    const tile = entry.placed?.[i]
    return tile !== undefined && tiles[tile] === letter
  })

/** The spelling Block on screen as the Participant sees it. */
function spellingView(block: SpellingBlock): SpellingView {
  const [entry] = block.questions
  const { question, placed = [] } = entry
  const { tiles } = block
  const rightLetters = lettersRight(entry, tiles)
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
    type: 'spelling',
    meaning: question.answer[0],
    slots,
    tiles: tiles.map((letter, i) => ({ letter, used: used.has(i) })),
    ...(block.closed && { correctWord: question.text }),
    hearable: block.closed && speechOf(question) !== undefined,
  }
}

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

/** Takes back the tile on one letter of the spelling word, given by the letter's place in the word. */
function takeBackLetter(block: SpellingBlock, placed: (number | undefined)[], letter: number) {
  const [entry] = block.questions
  const placingOrder = (entry.placingOrder ?? []).filter((placedLetter) => placedLetter !== letter)
  return { block: { ...block, questions: [{ ...entry, placed: placed.with(letter, undefined), placingOrder }] } }
}

export const spelling: QuestionTypeRules<SpellingBlock, SpellingView> = {
  blockSize: 1,
  form: (questions, random) => ({
    type: 'spelling',
    questions: questions.map((question) => ({ question })),
    closed: false,
    tiles: dealTiles(questions[0].text, random),
  }),
  readOnceScored: ({ questions: [entry] }) => speechOf(entry.question),
  /**
   * `place`: places a tile, given by its index, in the first empty letter slot; a used tile is ignored.
   * `takeBackLast`: takes the last placed letter back to its tile.
   * `takeBack`: takes back the letter placed at a place in the answer line, counting given characters too; an empty
   * or given place is ignored.
   */
  act(block, action) {
    const [entry] = block.questions
    if (action.verb === 'place') {
      const { tile } = action
      const placed = entry.placed ?? spelledLetters(entry.question.text).map(() => undefined)
      const slot = placed.indexOf(undefined)
      const onScreen = Number.isInteger(tile) && tile >= 0 && tile < block.tiles.length
      if (slot < 0 || !onScreen || placed.includes(tile)) return undefined
      const placingOrder = [...(entry.placingOrder ?? []), slot]
      return { block: { ...block, questions: [{ ...entry, placed: placed.with(slot, tile), placingOrder }] }, close: true }
    }
    if (action.verb === 'takeBackLast') {
      const last = entry.placingOrder?.at(-1)
      return last === undefined || !entry.placed ? undefined : takeBackLetter(block, entry.placed, last)
    }
    if (action.verb === 'takeBack') {
      const characters = [...entry.question.text]
      if (!isSpelled(characters[action.place] ?? '')) return undefined
      const letter = characters.slice(0, action.place).filter(isSpelled).length
      return entry.placed?.[letter] === undefined ? undefined : takeBackLetter(block, entry.placed, letter)
    }
    return undefined
  },
  closesByHand: false,
  /** Only once every letter slot of the word holds a tile; `placed` has one entry per letter once a tile is placed. */
  closable: ({ questions: [{ placed }] }) => placed !== undefined && !placed.includes(undefined),
  /** Right only with every letter right. */
  score: (block) => ({
    ...block,
    questions: block.questions.map((entry) => ({ ...entry, correct: lettersRight(entry, block.tiles).every(Boolean) })),
  }),
  view: spellingView,
}
