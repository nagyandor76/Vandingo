import { describe, expect, it } from 'vitest'
import {
  closeBlock,
  next,
  readAloud,
  startPractice,
  tick,
  usableTypes,
  type PracticeInput,
  type PracticeQuestion,
} from './engine'

const trueFalse = (text: string, time = 10, answer = 'true'): PracticeQuestion => ({
  type: 'true-false',
  text,
  answer: [answer],
  time,
})

const statements = (count: number) => Array.from({ length: count }, (_, i) => trueFalse(`Állítás ${i + 1}`))

const fixedRandom = () => 0

/** A repeatable random source (mulberry32), for checking a rule over many different draws. */
function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const seeds = Array.from({ length: 50 }, (_, i) => i + 1)

/** A clock the test moves forward by hand. */
function manualClock() {
  let now = 0
  return { clock: () => now, advance: (seconds: number) => (now += seconds * 1000) }
}

const start = (questions: PracticeQuestion[], overrides: Partial<PracticeInput> = {}) =>
  startPractice({
    questions,
    settings: { max_questions: 20, auto_advance: false },
    random: fixedRandom,
    clock: () => 0,
    ...overrides,
  })

const wordPair = (english: string, hungarian: string, time = 10): PracticeQuestion => ({
  type: 'word-matching',
  text: english,
  answer: [hungarian],
  time,
})

const fruits: [string, string][] = [
  ['apple', 'alma'],
  ['pear', 'körte'],
  ['plum', 'szilva'],
  ['grape', 'szőlő'],
  ['melon', 'dinnye'],
  ['cherry', 'cseresznye'],
  ['peach', 'barack'],
  ['lemon', 'citrom'],
  ['orange', 'narancs'],
  ['fig', 'füge'],
  ['date', 'datolya'],
]

const words = (count: number) => fruits.slice(0, count).map(([english, hungarian]) => wordPair(english, hungarian))

const shownTexts = (state: ReturnType<typeof startPractice>) => state.blocks.flatMap((block) => block.questions.map((entry) => entry.question.text))

describe('Practice engine', () => {
  it('runs one shared countdown: the sum of the selected Questions’ time', () => {
    const state = start([trueFalse('A', 10), trueFalse('B', 14), trueFalse('C', 6)])

    expect(state.timeLimitSeconds).toBe(30)
    expect(state.remainingSeconds).toBe(30)
  })

  it('selects at most the Subject’s max_questions, without repetition', () => {
    const state = start(statements(10), { settings: { max_questions: 4, auto_advance: false } })

    const texts = shownTexts(state)
    expect(texts).toHaveLength(4)
    expect(new Set(texts).size).toBe(4)
  })

  it('selects every Question when the range holds fewer than the maximum', () => {
    const state = start(statements(5))

    expect(shownTexts(state).sort()).toEqual(['Állítás 1', 'Állítás 2', 'Állítás 3', 'Állítás 4', 'Állítás 5'])
  })

  it('selects only the types that fill a whole Block in the range', () => {
    const others = words(4)

    expect(shownTexts(start([...statements(3), ...others])).sort()).toEqual(['Állítás 1', 'Állítás 2', 'Állítás 3'])
    expect(shownTexts(start([...statements(2), ...others]))).toEqual([])
  })

  it('forms Blocks of 3 statements; the last one may be shorter', () => {
    const state = start(statements(8))

    expect(state.blocks.map((block) => block.questions.length)).toEqual([3, 3, 2])
  })

  it('counts the shared countdown down as time passes', () => {
    const { clock, advance } = manualClock()
    let state = start(statements(3), { clock })

    advance(4.2)
    state = tick(state)

    expect(state.remainingSeconds).toBe(26)
    expect(state.result).toBeUndefined()
  })

  it('moves on only from a closed Block', () => {
    let state = start(statements(6))
    state = next(state)

    expect(state.blockIndex).toBe(0)
  })
})

describe('word-matching in a Practice', () => {
  it('shows word-matching Questions in Blocks of at most 5 pairs', () => {
    const state = start(words(10))

    expect(state.blocks.map((block) => [block.type, block.questions.length])).toEqual([
      ['word-matching', 5],
      ['word-matching', 5],
    ])
  })

  it('never forms a word-matching Block of a single pair: the last Block takes one from the Block before it', () => {
    const pairCounts = (count: number) => start(words(count)).blocks.map((block) => block.questions.length)

    expect(pairCounts(6)).toEqual([4, 2])
    expect(pairCounts(11)).toEqual([5, 4, 2])
    expect(pairCounts(7)).toEqual([5, 2])
  })

  it('shows an English or Hungarian word only once in a Practice, whatever its case or surrounding spaces', () => {
    const repeats = [wordPair('Apple ', 'almafa'), wordPair('coast', 'part'), wordPair('shore', 'Part'), wordPair('pip', 'körte')]
    const normalized = (word: string) => word.trim().toLowerCase()

    for (const seed of seeds) {
      const pairs = start([...words(5), ...repeats], { random: seededRandom(seed) }).blocks.flatMap((block) =>
        block.questions.map((entry) => entry.question),
      )

      const english = pairs.map((pair) => normalized(pair.text))
      const hungarian = pairs.map((pair) => normalized(pair.answer[0]))
      expect(new Set(english).size).toBe(english.length)
      expect(new Set(hungarian).size).toBe(hungarian.length)
      expect(pairs).toHaveLength(6)
    }
  })

  it('picks each next Block’s type at random, weighted by the Questions left of each type', () => {
    const blockTypes = (questions: PracticeQuestion[], random: number) =>
      start(questions, { random: () => random }).blocks.map((block) => block.type)

    // 3 statements and 5 pairs left: true–false comes first with a chance of 3/8.
    expect(blockTypes([...statements(3), ...words(5)], 0.37)).toEqual(['true-false', 'word-matching'])
    expect(blockTypes([...statements(3), ...words(5)], 0.38)).toEqual(['word-matching', 'true-false'])
    // 6/11 for true–false first, then 3/8 once 3 statements and 5 pairs are left.
    expect(blockTypes([...statements(6), ...words(5)], 0.5)).toEqual(['true-false', 'word-matching', 'true-false'])
  })

  it('swaps a lonely word-matching Question for another playable Question of the range', () => {
    for (const seed of seeds) {
      const state = start([...statements(5), ...words(5)], {
        settings: { max_questions: 4, auto_advance: false },
        random: seededRandom(seed),
      })

      const types = state.blocks.flatMap((block) => block.questions.map((entry) => entry.question.type))
      expect(types).toHaveLength(4)
      expect(types.filter((type) => type === 'word-matching')).not.toHaveLength(1)
    }
  })
})

describe('usable types of a range', () => {
  it('keeps a playable type only if it fills a whole Block: 3 true–false or 5 word-matching Questions', () => {
    expect(usableTypes({ 'true-false': 3, 'word-matching': 5 })).toEqual(['true-false', 'word-matching'])
    expect(usableTypes({ 'true-false': 2, 'word-matching': 5 })).toEqual(['word-matching'])
    expect(usableTypes({ 'true-false': 3, 'word-matching': 4 })).toEqual(['true-false'])
  })

  it('keeps a single-Question type with one Question, and leaves nothing to start when no Block fills up', () => {
    expect(usableTypes({ 'multiple-choice': 1, ordered: 1 })).toEqual(['multiple-choice', 'ordered'])
    expect(usableTypes({ 'true-false': 2, 'word-matching': 4 })).toEqual([])
  })
})

describe('reading aloud and Block scoring signals', () => {
  /** Shuffles nothing, so the Questions keep the order they are given in. */
  const inOrder = () => 0.999999
  const spoken = (text: string): PracticeQuestion => ({ ...trueFalse(text), speak_text: 'hu-HU' })

  it('reads nothing aloud in a word-matching Block', () => {
    const state = start(words(5).map((question) => ({ ...question, speak_text: 'en-GB' })))

    expect(state.speech).toBeUndefined()
  })

  it('reads a statement aloud again on request, even once its Block is scored', () => {
    let state = start([spoken('A'), spoken('B'), trueFalse('C')], { random: inOrder })
    state = closeBlock(state)

    state = readAloud(state, 1)
    const again = state.speech
    expect(again).toEqual({ text: 'B', lang: 'hu-HU' })
    state = readAloud(state, 1)
    expect(state.speech).not.toBe(again)

    state = readAloud(state, 2)
    expect(state.speech).toEqual({ text: 'B', lang: 'hu-HU' })
  })
})
