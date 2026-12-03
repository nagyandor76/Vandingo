import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NewResult, QuizSummary, Subject } from '../api.ts'
import type { PracticeQuestion } from './engine.ts'
import { createPractice, type Practice, type PracticeData } from './practice.ts'

const history: Subject = { key: 'history', name: 'Történelem', max_questions: 20, auto_advance: false }

const statement = (text: string, answer = 'true', speak_text?: string): PracticeQuestion => ({
  type: 'true-false',
  text,
  answer: [answer],
  time: 10,
  ...(speak_text && { speak_text }),
})

const statements = (count: number) => Array.from({ length: count }, (_, i) => statement(`Állítás ${i + 1}`))

const quizzes: QuizSummary[] = [
  { difficulty: 1, name: 'Ókor', question_counts: { 'true-false': 3 } },
  { difficulty: 2, name: 'Középkor', question_counts: { 'true-false': 3 } },
]

/** An in-memory stand-in for the backend; every saved Result is kept. */
function memoryData({
  subjects = [history],
  questions = statements(3),
  quizList = quizzes,
}: { subjects?: Subject[]; questions?: PracticeQuestion[]; quizList?: QuizSummary[] } = {}) {
  const saved: NewResult[] = []
  const data: PracticeData = {
    fetchSubjects: async () => subjects,
    fetchQuestions: async () => questions,
    fetchQuizzes: async () => quizList,
    saveResult: async (result) => {
      saved.push(result)
    },
  }
  return { data, saved }
}

/**
 * Records what the Practice asked the audio port to do, in order. A reading or a sound goes on until the test
 * ends it: `endSound` and `endReading` end the oldest one still going, and let what follows it happen.
 */
function recordingAudio() {
  const calls: string[] = []
  const sounds: (() => void)[] = []
  const readings: (() => void)[] = []
  const goOnIn = (queue: (() => void)[]) => new Promise<void>((resolve) => queue.push(resolve))
  const endOldestIn = async (queue: (() => void)[]) => {
    queue.shift()?.()
    await settle()
  }
  return {
    calls,
    endSound: () => endOldestIn(sounds),
    endReading: () => endOldestIn(readings),
    audio: {
      speak: ({ text }: { text: string }) => {
        calls.push(`speak ${text}`)
        return goOnIn(readings)
      },
      stop: () => calls.push('stop'),
      playBlockSound: (allCorrect: boolean) => {
        calls.push(`sound ${allCorrect ? 'correct' : 'wrong'}`)
        return goOnIn(sounds)
      },
    },
  }
}

/** Shuffles nothing, so the Questions keep the order they are given in. */
const inOrder = () => 0.999999

const choice = { participant: 'Vanda', subject: 'history', from: 1, to: 2 }

let practice: Practice | undefined

function open(data: PracticeData, audio = recordingAudio().audio, random = inOrder) {
  practice = createPractice(choice, { data, audio, random })
  return practice
}

/** Lets pending fetches and saves settle. */
const settle = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  practice?.dispose()
  practice = undefined
  vi.useRealTimers()
})

describe('loading a Practice', () => {
  it('starts once the Subject and its Questions are loaded', async () => {
    const p = open(memoryData().data)
    expect(p.getSnapshot()).toEqual({ phase: 'loading' })

    await settle()

    expect(p.getSnapshot()).toMatchObject({ phase: 'running', subjectName: 'Történelem', blockIndex: 0, blockCount: 1, remainingSeconds: 30 })
  })

  it('fails to load for an unknown Subject, or when the Questions cannot be fetched', async () => {
    const unknown = open(memoryData({ subjects: [] }).data)
    await settle()
    expect(unknown.getSnapshot()).toEqual({ phase: 'load-failed' })

    const { data } = memoryData()
    const broken = open({ ...data, fetchQuestions: () => Promise.reject(new Error('offline')) })
    await settle()
    expect(broken.getSnapshot()).toEqual({ phase: 'load-failed' })
  })

  it('is empty when the range has no playable Block', async () => {
    const p = open(memoryData({ questions: statements(2) }).data)
    await settle()

    expect(p.getSnapshot()).toEqual({ phase: 'empty' })
  })
})

describe('the shared countdown', () => {
  it('counts down as time passes', async () => {
    const p = open(memoryData().data)
    await settle()

    await vi.advanceTimersByTimeAsync(4200)

    expect(p.getSnapshot()).toMatchObject({ phase: 'running', remainingSeconds: 26 })
  })

  it('when time runs out, scores the Block and saves the Result exactly once', async () => {
    const { data, saved } = memoryData()
    const p = open(data)
    await settle()
    p.answer(0, 'true')

    await vi.advanceTimersByTimeAsync(30_000)
    await vi.advanceTimersByTimeAsync(60_000)

    expect(p.getSnapshot()).toMatchObject({ phase: 'running', remainingSeconds: 0, timedOut: true, resultReady: true, correctInBlock: 1 })
    expect(saved).toEqual([
      {
        participant: 'Vanda',
        subject: 'history',
        difficultyFrom: 1,
        difficultyTo: 2,
        quizNameFrom: 'Ókor',
        quizNameTo: 'Középkor',
        total: 3,
        correct: 1,
        incorrect: 2,
        scorePercent: 33,
        timeLimitSeconds: 30,
        elapsedSeconds: 30,
      },
    ])
  })
})

describe('the Result', () => {
  /** Answers every statement of the current Block with `true` and closes it. */
  const answerAllTrue = (p: Practice) => {
    for (const i of [0, 1, 2]) p.answer(i, 'true')
    p.close()
  }

  it('is saved as soon as the last Block is scored, and shown once the Participant moves on', async () => {
    const { data, saved } = memoryData()
    const p = open(data)
    await settle()

    answerAllTrue(p)
    expect(p.getSnapshot()).toMatchObject({ phase: 'running', resultReady: true, timedOut: false })
    await settle()
    expect(saved).toHaveLength(1)

    p.next()
    expect(p.getSnapshot()).toMatchObject({
      phase: 'finished',
      passed: true,
      saveStatus: 'saved',
      result: { total: 3, correct: 3, scorePercent: 100 },
    })
  })

  it('is not Passed unless every Question is correct', async () => {
    const p = open(memoryData().data)
    await settle()

    p.answer(0, 'false')
    p.close()
    p.next()

    expect(p.getSnapshot()).toMatchObject({ phase: 'finished', passed: false })
  })

  it('when saving fails, sends the same Result again on retry', async () => {
    const { data, saved } = memoryData()
    let fail = true
    const p = open({ ...data, saveResult: (result) => (fail ? Promise.reject(new Error('offline')) : data.saveResult(result)) })
    await settle()
    answerAllTrue(p)
    p.next()
    expect(p.getSnapshot()).toMatchObject({ phase: 'finished', saveStatus: 'saving' })
    await settle()
    expect(p.getSnapshot()).toMatchObject({ phase: 'finished', saveStatus: 'failed' })

    fail = false
    p.retrySave()
    await settle()

    expect(p.getSnapshot()).toMatchObject({ phase: 'finished', saveStatus: 'saved' })
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ participant: 'Vanda', correct: 3 })
  })

  it('left while saving, tells no one how the save went', async () => {
    const { data } = memoryData()
    const p = open({ ...data, saveResult: () => Promise.reject(new Error('offline')) })
    await settle()
    answerAllTrue(p)
    const listener = vi.fn()
    p.subscribe(listener)

    p.dispose()
    await settle()

    expect(listener).not.toHaveBeenCalled()
  })
})

describe('sound', () => {
  const spokenStatements = [statement('A', 'true', 'hu-HU'), statement('B', 'true', 'hu-HU'), statement('C', 'true', 'hu-HU')]

  it('reads aloud each new topmost unanswered statement once', async () => {
    const { audio, calls } = recordingAudio()
    const p = open(memoryData({ questions: spokenStatements }).data, audio)
    await settle()
    expect(calls).toEqual(['speak A'])

    p.answer(1, 'true')
    p.answer(0, 'true')

    expect(calls).toEqual(['speak A', 'speak C'])
  })

  it('cuts off any reading and plays one sound when a Block is scored', async () => {
    const { audio, calls } = recordingAudio()
    const p = open(memoryData({ questions: [...spokenStatements, ...statements(3)] }).data, audio)
    await settle()
    calls.length = 0

    p.answer(0, 'false')
    p.close()
    p.close()

    expect(calls).toEqual(['speak B', 'stop', 'sound wrong'])
  })

  it('plays the Block sound when time runs out, too', async () => {
    const { audio, calls } = recordingAudio()
    open(memoryData().data, audio)
    await settle()

    await vi.advanceTimersByTimeAsync(31_000)

    expect(calls).toEqual(['stop', 'sound wrong'])
  })

  it('reads an English word when it is tapped, never its Hungarian meaning', async () => {
    const { audio, calls } = recordingAudio()
    const pairs = [['apple', 'alma'], ['pear', 'körte'], ['plum', 'szilva'], ['grape', 'szőlő'], ['melon', 'dinnye']]
    const p = open(
      memoryData({ questions: pairs.map(([text, meaning]) => ({ type: 'word-matching', text, answer: [meaning], time: 10, speak_text: 'en-GB' })) }).data,
      audio,
    )
    await settle()

    p.tap('word', 1)
    p.tap('meaning', 1)
    p.tap('word', 1)

    expect(calls).toEqual(['speak pear', 'speak pear'])
  })

  it('reads nothing when a word is tapped in a scored Block', async () => {
    const { audio, calls } = recordingAudio()
    const pairs = [['apple', 'alma'], ['pear', 'körte'], ['plum', 'szilva'], ['grape', 'szőlő'], ['melon', 'dinnye']]
    const p = open(
      memoryData({ questions: pairs.map(([text, meaning]) => ({ type: 'word-matching', text, answer: [meaning], time: 10, speak_text: 'en-GB' })) }).data,
      audio,
    )
    await settle()
    for (const i of [0, 1, 2, 3, 4]) {
      p.tap('word', i)
      p.tap('meaning', i)
    }
    calls.length = 0

    p.tap('word', 0)

    expect(calls).toEqual([])
  })

  it('cuts off the English word of the last pair with the Block sound, and reads nothing after it', async () => {
    const { audio, calls, endSound } = recordingAudio()
    const pairs = [['apple', 'alma'], ['pear', 'körte'], ['plum', 'szilva'], ['grape', 'szőlő'], ['melon', 'dinnye']]
    const p = open(
      memoryData({ questions: pairs.map(([text, meaning]) => ({ type: 'word-matching', text, answer: [meaning], time: 10, speak_text: 'en-GB' })) }).data,
      audio,
    )
    await settle()
    for (const i of [0, 1, 2, 3]) {
      p.tap('meaning', i)
      p.tap('word', i)
    }
    p.tap('meaning', 4)
    calls.length = 0

    p.tap('word', 4)
    await endSound()

    expect(calls).toEqual(['speak melon', 'stop', 'sound correct'])
  })

  it('reads a statement again when asked, even once its Block is scored', async () => {
    const { audio, calls } = recordingAudio()
    const p = open(memoryData({ questions: [...spokenStatements, ...statements(3)] }).data, audio)
    await settle()
    p.close()
    calls.length = 0

    p.readAloud(2)

    expect(calls).toEqual(['speak C'])
  })

  it('falls silent when the Practice is left, and when it reaches its summary', async () => {
    const left = recordingAudio()
    open(memoryData().data, left.audio).dispose()
    expect(left.calls).toEqual(['stop'])

    const finished = recordingAudio()
    const p = open(memoryData().data, finished.audio)
    await settle()
    p.close()
    finished.calls.length = 0
    p.next()
    expect(finished.calls).toEqual(['stop'])
  })
})

describe('auto_advance', () => {
  const autoHistory: Subject = { ...history, auto_advance: true }

  it('moves on from a scored Block after 2 seconds', async () => {
    const p = open(memoryData({ subjects: [autoHistory], questions: statements(9) }).data)
    await settle()
    p.close()

    await vi.advanceTimersByTimeAsync(1900)
    expect(p.getSnapshot()).toMatchObject({ blockIndex: 0 })
    await vi.advanceTimersByTimeAsync(100)
    expect(p.getSnapshot()).toMatchObject({ blockIndex: 1 })
  })

  it('moves on only once when the Participant moves on first', async () => {
    const p = open(memoryData({ subjects: [autoHistory], questions: statements(9) }).data)
    await settle()
    p.close()
    p.next()

    await vi.advanceTimersByTimeAsync(2000)

    expect(p.getSnapshot()).toMatchObject({ blockIndex: 1 })
  })

  it('stays on a scored Block without auto_advance', async () => {
    const p = open(memoryData({ questions: statements(6) }).data)
    await settle()
    p.close()

    await vi.advanceTimersByTimeAsync(5000)

    expect(p.getSnapshot()).toMatchObject({ blockIndex: 0 })
  })

  it('stays on a scored Block when time runs out before it moves on', async () => {
    const p = open(memoryData({ subjects: [autoHistory], questions: statements(6) }).data)
    await settle()
    await vi.advanceTimersByTimeAsync(59_000)
    p.close()

    await vi.advanceTimersByTimeAsync(5000)

    expect(p.getSnapshot()).toMatchObject({ phase: 'running', blockIndex: 0, timedOut: true })
  })

  it('stays on the last Block once there is a Result, even with auto_advance', async () => {
    const p = open(memoryData({ subjects: [autoHistory] }).data)
    await settle()
    p.close()

    await vi.advanceTimersByTimeAsync(5000)

    expect(p.getSnapshot()).toMatchObject({ phase: 'running', resultReady: true })
  })
})

describe('what the snapshot tells', () => {
  it('starts and saves a Result without Quiz names when the names cannot be fetched', async () => {
    const { data, saved } = memoryData()
    const p = open({ ...data, fetchQuizzes: () => Promise.reject(new Error('offline')) })
    await settle()
    expect(p.getSnapshot()).toMatchObject({ phase: 'running' })

    p.close()
    await settle()

    expect(saved).toHaveLength(1)
    expect(saved[0]).not.toHaveProperty('quizNameFrom')
    expect(saved[0]).not.toHaveProperty('quizNameTo')
  })

  it('stops the countdown once there is a Result', async () => {
    const p = open(memoryData().data)
    await settle()
    await vi.advanceTimersByTimeAsync(5000)
    p.close()

    await vi.advanceTimersByTimeAsync(10_000)

    expect(p.getSnapshot()).toMatchObject({ remainingSeconds: 25, timedOut: false })
  })

  it('counts a scored Block into the progress, and the correct answers of the Block on screen', async () => {
    const p = open(memoryData({ questions: [statement('A'), statement('B'), statement('C', 'false'), ...statements(3)] }).data)
    await settle()
    expect(p.getSnapshot()).toMatchObject({ progress: 0, correctInBlock: 0 })

    p.answer(0, 'true')
    p.answer(2, 'true')
    p.close()
    expect(p.getSnapshot()).toMatchObject({ progress: 0.5, correctInBlock: 1 })

    p.next()
    expect(p.getSnapshot()).toMatchObject({ progress: 0.5, blockIndex: 1, correctInBlock: 0 })
  })

  it('tells for the Block on screen how many Questions it has, and whether „Kész” closes it or it closes by itself', async () => {
    const pairs = ['alma', 'körte', 'szilva', 'szőlő', 'dinnye'].map((meaning, i): PracticeQuestion => ({ type: 'word-matching', text: `word ${i}`, answer: [meaning], time: 10 }))
    const questions: PracticeQuestion[] = [
      ...statements(3),
      ...pairs,
      { type: 'spelling', text: 'hi', answer: ['szia'], time: 20 },
      { type: 'multiple-choice', text: 'Melyik?', options: ['A', 'B'], answer: ['A'], time: 20 },
      { type: 'ordered', text: 'Sorba!', options: ['A', 'B'], answer: ['A', 'B'], time: 20 },
    ]
    const p = open(memoryData({ questions }).data)
    await settle()

    const shown: [string, number, boolean][] = []
    for (let i = 0; i < 5; i++) {
      const { view, questionCount, closesByHand } = runningOf(p)
      shown.push([view.type, questionCount, closesByHand])
      if (view.type === 'word-matching') {
        for (const word of [0, 1, 2, 3, 4]) {
          p.tap('word', word)
          p.tap('meaning', word)
        }
      } else if (view.type === 'spelling') for (let tile = 0; !runningOf(p).closed; tile++) p.place(tile)
      else p.close()
      expect(runningOf(p).closed).toBe(true)
      p.next()
    }

    expect(shown.sort()).toEqual([
      ['multiple-choice', 1, true],
      ['ordered', 1, true],
      ['spelling', 1, false],
      ['true-false', 3, true],
      ['word-matching', 5, false],
    ])
  })
})

/** The running snapshot, or a failure if the Practice is not running. */
const runningOf = (p: Practice) => {
  const snapshot = p.getSnapshot()
  if (snapshot.phase !== 'running') throw new Error('not running')
  return snapshot
}

/** The finished snapshot's Result, or a failure if the Practice has not reached its summary. */
const resultOf = (p: Practice) => {
  const snapshot = p.getSnapshot()
  if (snapshot.phase !== 'finished') throw new Error('not finished')
  return snapshot.result
}

describe('a true–false Block', () => {
  /** The current true–false Block as the Participant sees it, or a failure if another type is on screen. */
  const trueFalseOf = (p: Practice) => {
    const { view } = runningOf(p)
    if (view.type !== 'true-false') throw new Error('no true–false Block on screen')
    return view
  }

  it('shows each statement with the answer given; once scored, marks it, pressing the right answer on a wrong or missing one', async () => {
    const p = open(memoryData({ questions: [statement('A', 'true', 'hu-HU'), statement('B', 'false'), statement('C', 'true')] }).data)
    await settle()
    p.answer(0, 'true')
    p.answer(1, 'true')

    expect(trueFalseOf(p).statements).toEqual([
      { text: 'A', hearable: true, given: 'true', pressed: 'true' },
      { text: 'B', hearable: false, given: 'true', pressed: 'true' },
      { text: 'C', hearable: false },
    ])

    p.close()

    expect(trueFalseOf(p).statements).toEqual([
      { text: 'A', hearable: true, given: 'true', pressed: 'true', mark: 'right' },
      { text: 'B', hearable: false, given: 'true', pressed: 'false', mark: 'wrong' },
      { text: 'C', hearable: false, pressed: 'true', mark: 'wrong' },
    ])
  })

  it('scores a closed Block: a matching answer is correct, a wrong or missing one is not', async () => {
    const p = open(memoryData({ questions: [statement('A', 'true'), statement('B', 'false'), statement('C', 'true')] }).data)
    await settle()

    p.answer(0, 'true')
    p.answer(1, 'true')
    p.close()

    expect(runningOf(p).closed).toBe(true)
    expect(trueFalseOf(p).statements.map((statement) => statement.mark === 'right')).toEqual([true, false, false])
  })

  it('keeps a closed answer unchanged', async () => {
    const p = open(memoryData().data)
    await settle()
    p.answer(0, 'false')
    p.close()
    p.answer(0, 'true')
    p.answer(1, 'true')

    expect(trueFalseOf(p).statements.map((statement) => [statement.given, statement.mark === 'right'])).toEqual([
      ['false', false],
      [undefined, false],
      [undefined, false],
    ])
  })

  it('finishes after the last Block, with the time elapsed until it was scored', async () => {
    const p = open(memoryData({ questions: statements(4) }).data)
    await settle()

    for (const i of [0, 1, 2]) p.answer(i, 'true')
    await vi.advanceTimersByTimeAsync(7000)
    p.close()
    expect(runningOf(p).resultReady).toBe(false)
    p.next()

    p.answer(0, 'false')
    await vi.advanceTimersByTimeAsync(5000)
    p.close()
    await vi.advanceTimersByTimeAsync(30_000)
    p.next()

    expect(resultOf(p)).toEqual({ total: 4, correct: 3, incorrect: 1, scorePercent: 75, timeLimitSeconds: 40, elapsedSeconds: 12 })
  })

  it('when time runs out, scores the current Block and counts every Question not yet shown as wrong', async () => {
    const p = open(memoryData({ questions: statements(9) }).data)
    await settle()
    for (const i of [0, 1, 2]) p.answer(i, 'true')
    p.close()
    p.next()
    p.answer(1, 'true')

    await vi.advanceTimersByTimeAsync(95_000)

    expect(runningOf(p).remainingSeconds).toBe(0)
    expect(runningOf(p).closed).toBe(true)
    expect(trueFalseOf(p).statements.map((statement) => statement.mark === 'right')).toEqual([false, true, false])
    p.next()
    expect(resultOf(p)).toEqual({ total: 9, correct: 4, incorrect: 5, scorePercent: 44, timeLimitSeconds: 90, elapsedSeconds: 90 })
  })

  it('is Passed only with every Question correct: 100%', async () => {
    const all = open(memoryData().data)
    await settle()
    for (const i of [0, 1, 2]) all.answer(i, 'true')
    all.close()
    all.next()
    expect(all.getSnapshot()).toMatchObject({ phase: 'finished', passed: true, result: { scorePercent: 100 } })
    all.dispose()

    const some = open(memoryData().data)
    await settle()
    for (const i of [0, 1]) some.answer(i, 'true')
    some.close()
    some.next()
    expect(some.getSnapshot()).toMatchObject({ phase: 'finished', passed: false, result: { scorePercent: 66 } })
  })

  it('tells whether every answer of a scored Block was correct', async () => {
    const p = open(memoryData({ questions: statements(6) }).data)
    await settle()
    expect(runningOf(p).allCorrect).toBeUndefined()

    for (const i of [0, 1, 2]) p.answer(i, 'true')
    p.close()
    expect(runningOf(p).allCorrect).toBe(true)

    p.next()
    p.answer(0, 'false')
    p.close()
    expect(runningOf(p).allCorrect).toBe(false)
  })

  describe('reading aloud', () => {
    const spoken = (text: string) => statement(text, 'true', 'hu-HU')

    it('reads aloud the topmost unanswered statement, each one at most once', async () => {
      const { audio, calls } = recordingAudio()
      const p = open(memoryData({ questions: [spoken('A'), spoken('B'), spoken('C')] }).data, audio)
      await settle()
      expect(calls).toEqual(['speak A'])

      p.answer(1, 'true')
      expect(calls).toEqual(['speak A'])
      p.answer(0, 'true')
      expect(calls).toEqual(['speak A', 'speak C'])

      p.answer(0, 'false')
      p.answer(2, 'true')
      expect(calls).toEqual(['speak A', 'speak C'])
    })

    it('stays silent when the topmost unanswered statement has no speak_text, never reading the one below', async () => {
      const { audio, calls } = recordingAudio()
      const p = open(memoryData({ questions: [spoken('A'), statement('B'), spoken('C')] }).data, audio)
      await settle()

      p.answer(0, 'true')
      p.answer(2, 'true')

      expect(calls).toEqual(['speak A'])
    })

    it('reads aloud the first statement of the next Block once the Participant moves on', async () => {
      const { audio, calls } = recordingAudio()
      const p = open(memoryData({ questions: [spoken('A'), spoken('B'), spoken('C'), spoken('D')] }).data, audio)
      await settle()
      p.close()
      calls.length = 0

      p.next()

      expect(calls).toEqual(['speak D'])
    })
  })
})

describe('a word-matching Block', () => {
  const wordPair = (english: string, hungarian: string): PracticeQuestion => ({
    type: 'word-matching',
    text: english,
    answer: [hungarian],
    time: 10,
  })
  const fruits = [['apple', 'alma'], ['pear', 'körte'], ['plum', 'szilva'], ['grape', 'szőlő'], ['melon', 'dinnye'], ['cherry', 'cseresznye'], ['peach', 'barack']]
  const words = (count: number) => fruits.slice(0, count).map(([english, hungarian]) => wordPair(english, hungarian))

  /** The current word-matching Block as the Participant sees it, or a failure if another type is on screen. */
  const wordMatchingOf = (p: Practice) => {
    const { view } = runningOf(p)
    if (view.type !== 'word-matching') throw new Error('no word-matching Block on screen')
    return view
  }

  it('shows the words in order and the meanings shuffled, a pair numbered alike on both sides, and the tile tapped first', async () => {
    // Nothing shuffled: the meanings are moved round by one, so they never follow the words.
    const p = open(memoryData({ questions: words(5) }).data)
    await settle()
    pairByTaps(p, 0, 0)
    p.tap('word', 1)

    expect(wordMatchingOf(p)).toEqual({
      type: 'word-matching',
      words: [
        { text: 'apple', index: 0, pair: 1, selected: false },
        { text: 'pear', index: 1, selected: true },
        { text: 'plum', index: 2, selected: false },
        { text: 'grape', index: 3, selected: false },
        { text: 'melon', index: 4, selected: false },
      ],
      meanings: [
        { text: 'körte', index: 1, selected: false },
        { text: 'szilva', index: 2, selected: false },
        { text: 'szőlő', index: 3, selected: false },
        { text: 'dinnye', index: 4, selected: false },
        { text: 'alma', index: 0, pair: 1, selected: false },
      ],
    })
  })

  it('marks each pair of a scored Block right or wrong on both sides, and an unpaired word or meaning wrong', async () => {
    const p = open(memoryData({ questions: words(5) }).data)
    await settle()
    pairByTaps(p, 0, 0)
    pairByTaps(p, 1, 2)

    await vi.advanceTimersByTimeAsync(50_000)

    expect(wordMatchingOf(p)).toEqual({
      type: 'word-matching',
      words: [
        { text: 'apple', index: 0, pair: 1, selected: false, mark: 'right' },
        { text: 'pear', index: 1, pair: 2, selected: false, mark: 'wrong' },
        { text: 'plum', index: 2, selected: false, mark: 'wrong' },
        { text: 'grape', index: 3, selected: false, mark: 'wrong' },
        { text: 'melon', index: 4, selected: false, mark: 'wrong' },
      ],
      meanings: [
        { text: 'körte', index: 1, selected: false, mark: 'wrong' },
        { text: 'szilva', index: 2, pair: 2, selected: false, mark: 'wrong' },
        { text: 'szőlő', index: 3, selected: false, mark: 'wrong' },
        { text: 'dinnye', index: 4, selected: false, mark: 'wrong' },
        { text: 'alma', index: 0, pair: 1, selected: false, mark: 'right' },
      ],
    })
  })

  /** For each word of the Block, the Block index of the meaning paired with it. */
  const pairing = (p: Practice) => {
    const { words, meanings } = wordMatchingOf(p)
    return words.map((word) => meanings.find((meaning) => word.pair !== undefined && meaning.pair === word.pair)?.index)
  }
  /** The word or meaning tapped first, by its side and its Question's index in the Block, if any. */
  const selectionOf = (p: Practice) => {
    const { words, meanings } = wordMatchingOf(p)
    const word = words.find((tile) => tile.selected)
    const meaning = meanings.find((tile) => tile.selected)
    return word ? { side: 'word', index: word.index } : meaning ? { side: 'meaning', index: meaning.index } : undefined
  }
  /** Taps a word, then a meaning. */
  const pairByTaps = (p: Practice, word: number, meaning: number) => {
    p.tap('word', word)
    p.tap('meaning', meaning)
  }

  /** A repeatable random source (mulberry32), for checking a rule over many different draws. */
  function seededRandom(seed: number) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  it('shows the meanings in a column of their own, never in the order of the words', async () => {
    for (let seed = 1; seed <= 50; seed++) {
      // 7 pairs: Blocks of 5 and 2.
      const p = open(memoryData({ questions: words(7) }).data, undefined, seededRandom(seed))
      await settle()
      for (let i = 0; i < 2; i++) {
        const { words, meanings } = wordMatchingOf(p)
        const inWordOrder = words.map((word) => word.index)
        const meaningOrder = meanings.map((meaning) => meaning.index)
        expect([...meaningOrder].sort()).toEqual(inWordOrder)
        expect(meaningOrder).not.toEqual(inWordOrder)
        for (const word of inWordOrder) pairByTaps(p, word, word)
        p.next()
      }
      p.dispose()
    }
  })

  it('pairs a word and a meaning in two taps, starting on either side', async () => {
    const p = open(memoryData({ questions: words(5) }).data)
    await settle()
    p.tap('word', 0)
    expect(selectionOf(p)).toEqual({ side: 'word', index: 0 })
    p.tap('meaning', 2)
    p.tap('meaning', 1)
    p.tap('word', 3)

    expect(pairing(p)).toEqual([2, undefined, undefined, 1, undefined])
    expect(selectionOf(p)).toBeUndefined()
  })

  it('scores the Block pair by pair once every word is paired', async () => {
    const p = open(memoryData({ questions: words(5) }).data)
    await settle()
    for (const [word, meaning] of [[0, 0], [1, 2], [2, 1], [3, 3]]) pairByTaps(p, word, meaning)
    expect(runningOf(p).closed).toBe(false)

    pairByTaps(p, 4, 4)

    expect(runningOf(p).closed).toBe(true)
    expect(wordMatchingOf(p).words.map((word) => word.mark === 'right')).toEqual([true, false, false, true, true])
    p.next()
    expect(resultOf(p)).toMatchObject({ total: 5, correct: 3, incorrect: 2 })
  })

  it('cannot close a word-matching Block before every word is paired', async () => {
    const p = open(memoryData({ questions: words(5) }).data)
    await settle()
    pairByTaps(p, 0, 0)

    p.close()

    expect(runningOf(p).closed).toBe(false)
    expect(runningOf(p).resultReady).toBe(false)
  })

  it('takes a pair apart when either of its halves is tapped, even with the other side selected', async () => {
    const p = open(memoryData({ questions: words(5) }).data)
    await settle()
    pairByTaps(p, 0, 1)
    p.tap('word', 0)
    expect(pairing(p)).toEqual([undefined, undefined, undefined, undefined, undefined])

    pairByTaps(p, 0, 1)
    p.tap('word', 2)
    p.tap('meaning', 1)
    expect(pairing(p)).toEqual([undefined, undefined, undefined, undefined, undefined])
    expect(selectionOf(p)).toBeUndefined()
  })

  it('selects again on the same side, and lets go of the selection when it is tapped again', async () => {
    const p = open(memoryData({ questions: words(5) }).data)
    await settle()
    p.tap('word', 0)
    p.tap('word', 1)
    expect(selectionOf(p)).toEqual({ side: 'word', index: 1 })

    p.tap('word', 1)
    expect(selectionOf(p)).toBeUndefined()
  })

  it('lets go of a selection when time runs out', async () => {
    const p = open(memoryData({ questions: words(5) }).data)
    await settle()
    p.tap('word', 0)

    await vi.advanceTimersByTimeAsync(50_000)

    expect(runningOf(p).remainingSeconds).toBe(0)
    expect(selectionOf(p)).toBeUndefined()
  })

  it('ignores taps once the Block is scored', async () => {
    const p = open(memoryData({ questions: words(5) }).data)
    await settle()
    for (const i of [0, 1, 2, 3, 4]) pairByTaps(p, i, i)
    p.tap('word', 4)

    expect(pairing(p)).toEqual([0, 1, 2, 3, 4])
    expect(selectionOf(p)).toBeUndefined()
  })

  it('when time runs out mid-Block, scores the pairs made and counts the unpaired words as wrong', async () => {
    const p = open(memoryData({ questions: words(7) }).data)
    await settle()
    pairByTaps(p, 0, 0)
    pairByTaps(p, 1, 2)
    pairByTaps(p, 3, 3)

    await vi.advanceTimersByTimeAsync(70_000)

    expect(runningOf(p).closed).toBe(true)
    expect(wordMatchingOf(p).words.map((word) => word.mark === 'right')).toEqual([true, false, false, true, false])
    p.next()
    expect(resultOf(p)).toMatchObject({ total: 7, correct: 2, incorrect: 5, elapsedSeconds: 70 })
  })

  it('tells whether every pair of a scored word-matching Block was correct', async () => {
    const pairAll = async (meanings: number[]) => {
      const p = open(memoryData({ questions: words(5) }).data)
      await settle()
      meanings.forEach((meaning, word) => pairByTaps(p, word, meaning))
      const { allCorrect } = runningOf(p)
      p.dispose()
      return allCorrect
    }

    expect(await pairAll([0, 1, 2, 3, 4])).toBe(true)
    expect(await pairAll([1, 0, 2, 3, 4])).toBe(false)
  })

  it('reads an English word aloud each time it is tapped, but never its Hungarian meaning', async () => {
    const { audio, calls } = recordingAudio()
    const p = open(memoryData({ questions: words(5).map((question) => ({ ...question, speak_text: 'en-GB' })) }).data, audio)
    await settle()

    p.tap('word', 0)
    expect(calls).toEqual(['speak apple'])
    p.tap('word', 0)
    expect(calls).toEqual(['speak apple', 'speak apple'])
    p.tap('meaning', 3)
    expect(calls).toEqual(['speak apple', 'speak apple'])
  })
})

describe('a spelling Block', () => {
  const spelling = (text: string, meaning: string, speak_text?: string): PracticeQuestion => ({
    type: 'spelling',
    text,
    answer: [meaning],
    time: 20,
    ...(speak_text && { speak_text }),
  })

  /** The running snapshot's spelling Block, as the Participant sees it. */
  const spellingOf = (p: Practice) => {
    const snapshot = p.getSnapshot()
    if (snapshot.phase !== 'running' || snapshot.view.type !== 'spelling') throw new Error('no spelling Block on screen')
    return snapshot.view
  }

  const letters = (tiles: { letter: string }[]) => tiles.map((tile) => tile.letter)

  it('shows one word with its Hungarian meaning, its spaces and punctuation given, and a tile per letter plus two', async () => {
    const p = open(memoryData({ questions: [spelling('Get (up)!', 'Kelj fel!')] }).data)
    await settle()

    const { meaning, slots, tiles } = spellingOf(p)
    expect(p.getSnapshot()).toMatchObject({ blockCount: 1 })
    expect(meaning).toBe('Kelj fel!')
    expect(slots).toEqual([
      { letter: undefined },
      { letter: undefined },
      { letter: undefined },
      { given: ' ' },
      { given: '(' },
      { letter: undefined },
      { letter: undefined },
      { given: ')' },
      { given: '!' },
    ])
    expect(tiles).toHaveLength(7)
    expect(tiles.every((tile) => !tile.used && /^[a-z]$/.test(tile.letter))).toBe(true)
    const extras = [...letters(tiles)]
    for (const letter of 'getup') extras.splice(extras.indexOf(letter), 1)
    expect(extras).toHaveLength(2)
  })

  it('deals the tiles in alphabetical order, the same letters side by side', async () => {
    // Extra letters `g` (among the word's letters) and `s` for `stuff`, then draws that would mix the tiles up if
    // they were shuffled.
    const draws = [0.05, 0.7]
    const p = open(memoryData({ questions: [spelling('Stuff', 'cucc')] }).data, undefined, () => draws.shift() ?? 0.3)
    await settle()

    expect(letters(spellingOf(p).tiles)).toEqual(['f', 'f', 'g', 's', 's', 't', 'u'])
  })

  it('puts at least one extra letter among the letters of the word, so the tiles never show it in one piece', async () => {
    // Whatever the draws, `hit` gets an extra letter after `h` and before `t`: `h i j t x`, never `a h i t x`.
    for (const draw of [0, 0.5, 0.999999]) {
      const p = open(memoryData({ questions: [spelling('hit', 'üt')] }).data, undefined, () => draw)
      await settle()

      const extras = [...letters(spellingOf(p).tiles)]
      for (const letter of 'hit') extras.splice(extras.indexOf(letter), 1)
      expect(extras.some((letter) => letter > 'h' && letter < 't')).toBe(true)
      p.dispose()
    }
  })

  it('deals two extra letters even for a word with no letter between its first and last', async () => {
    const p = open(memoryData({ questions: [spelling('ab', 'ab')] }).data)
    await settle()

    expect(spellingOf(p).tiles).toHaveLength(4)
  })

  describe('a Hungarian word or one with digits', () => {
    it('gives every Hungarian letter and digit a tile, in the order of the Hungarian alphabet after the digits', async () => {
      // Extra tiles `p` (among the word's own, after `ő` and before `z`) and `a`.
      const p = open(memoryData({ questions: [spelling('Ősz', 'évszak')] }).data, undefined, () => 0)
      await settle()

      expect(letters(spellingOf(p).tiles)).toEqual(['a', 'ő', 'p', 's', 'z'])
    })

    it('spells digits, with digit extras among them', async () => {
      // Extra tiles `2` (after `1`, before `9`) and `0`.
      const p = open(memoryData({ questions: [spelling('1956', 'forradalom')] }).data, undefined, () => 0)
      await settle()

      expect(letters(spellingOf(p).tiles)).toEqual(['0', '1', '2', '5', '6', '9'])
    })

    it('deals extra tiles only of the kinds the word has: no accented letter or digit for an English word', async () => {
      for (const draw of [0, 0.5, 0.999999]) {
        const p = open(memoryData({ questions: [spelling('pyramid', 'piramis')] }).data, undefined, () => draw)
        await settle()

        expect(letters(spellingOf(p).tiles).every((letter) => /^[a-z]$/.test(letter))).toBe(true)
        p.dispose()
      }
    })

    it('scores a Hungarian word with digits, its accents typed as separate marks joined to their letters', async () => {
      const p = open(memoryData({ questions: [spelling('Győr 1', 'város')] }).data)
      await settle()
      expect(spellingOf(p).slots).toHaveLength(6)

      spell(p, 'győr1')

      expect(p.getSnapshot()).toMatchObject({ closed: true, allCorrect: true })
      expect(spellingOf(p)).toMatchObject({
        slots: [{ letter: 'G' }, { letter: 'y' }, { letter: 'ő' }, { letter: 'r' }, { given: ' ' }, { letter: '1' }],
        correctWord: 'Győr 1',
      })
    })
  })

  it('keeps the correct word out of the snapshot until the word is scored', async () => {
    const p = open(memoryData({ questions: [spelling('hit', 'üt')] }).data)
    await settle()

    expect(spellingOf(p).correctWord).toBeUndefined()
  })

  it('ignores a tile that is not on the screen', async () => {
    const p = open(memoryData({ questions: [spelling('hi', 'szia')] }).data)
    await settle()

    p.place(-1)
    p.place(99)

    expect(spellingOf(p).slots).toEqual([{ letter: undefined }, { letter: undefined }])
  })

  /** Places the tile of each letter in turn, picking an unused tile of that letter. */
  const spell = (p: Practice, word: string) => {
    for (const letter of word) p.place(spellingOf(p).tiles.findIndex((tile) => tile.letter === letter && !tile.used))
  }

  it('places a tapped tile in the next empty slot, and a used tile only once', async () => {
    const p = open(memoryData({ questions: [spelling('a hit', 'egy ütés')] }).data)
    await settle()
    const tile = (letter: string) => spellingOf(p).tiles.findIndex((t) => t.letter === letter)

    p.place(tile('h'))
    p.place(tile('h'))
    p.place(tile('a'))

    const { slots, tiles } = spellingOf(p)
    expect(slots).toEqual([{ letter: 'h' }, { given: ' ' }, { letter: 'a' }, { letter: undefined }, { letter: undefined }])
    expect(tiles.filter((t) => t.used).map((t) => t.letter).sort()).toEqual(['a', 'h'])
  })

  it('is scored right as the last slot is filled, whatever the case of the word, with the correct sound', async () => {
    const { audio, calls } = recordingAudio()
    const p = open(memoryData({ questions: [spelling('Hi!', 'Szia!'), spelling('Hit', 'üt')] }).data, audio)
    await settle()

    p.close()
    spell(p, 'h')
    expect(p.getSnapshot()).toMatchObject({ closed: false })

    spell(p, 'i')

    expect(p.getSnapshot()).toMatchObject({ closed: true, allCorrect: true, correctInBlock: 1 })
    expect(spellingOf(p)).toMatchObject({
      slots: [{ letter: 'H', correct: true }, { letter: 'i', correct: true }, { given: '!' }],
      correctWord: 'Hi!',
    })
    expect(calls).toEqual(['stop', 'sound correct'])
  })

  it('marks each wrong letter of a wrong word, with the wrong sound', async () => {
    const { audio, calls } = recordingAudio()
    const p = open(memoryData({ questions: [spelling('hit', 'üt'), spelling('hat', 'kalap')] }).data, audio)
    await settle()

    spell(p, 'iht')

    expect(p.getSnapshot()).toMatchObject({ closed: true, allCorrect: false, correctInBlock: 0 })
    expect(spellingOf(p).slots).toEqual([
      { letter: 'i', correct: false },
      { letter: 'h', correct: false },
      { letter: 't', correct: true },
    ])
    expect(calls).toEqual(['stop', 'sound wrong'])
  })

  describe('fixing a word while spelling it', () => {
    /** The letters on the used tiles, in alphabetical order. */
    const used = (p: Practice) => letters(spellingOf(p).tiles.filter((tile) => tile.used)).sort()

    it('takes back the last placed letter, its tile ready to be placed again', async () => {
      const p = open(memoryData({ questions: [spelling('a hit', 'egy ütés')] }).data)
      await settle()
      spell(p, 'ah')

      p.takeBackLast()

      expect(spellingOf(p).slots).toEqual([{ letter: 'a' }, { given: ' ' }, { letter: undefined }, { letter: undefined }, { letter: undefined }])
      expect(used(p)).toEqual(['a'])
      spell(p, 'h')
      expect(used(p)).toEqual(['a', 'h'])
    })

    it('takes back a letter tapped in the answer line; the next tile fills the first empty slot', async () => {
      const p = open(memoryData({ questions: [spelling('a hit', 'egy ütés')] }).data)
      await settle()
      spell(p, 'ahi')

      p.takeBack(2) // the `h`: places in the answer line count the given space too

      expect(spellingOf(p).slots).toEqual([{ letter: 'a' }, { given: ' ' }, { letter: undefined }, { letter: 'i' }, { letter: undefined }])
      expect(used(p)).toEqual(['a', 'i'])
      spell(p, 'h')
      p.takeBackLast()
      expect(spellingOf(p).slots).toEqual([{ letter: 'a' }, { given: ' ' }, { letter: undefined }, { letter: 'i' }, { letter: undefined }])
    })

    it('ignores taking back in a scored Block, on a given character or on an empty slot', async () => {
      const p = open(memoryData({ questions: [spelling('a hit', 'egy ütés'), spelling('hat', 'kalap')] }).data)
      await settle()
      spell(p, 'a')
      p.takeBack(1)
      p.takeBack(2)
      expect(used(p)).toEqual(['a'])

      spell(p, 'hit')
      p.takeBackLast()
      p.takeBack(0)

      expect(p.getSnapshot()).toMatchObject({ closed: true, allCorrect: true })
      expect(used(p)).toEqual(['a', 'h', 'i', 't'])
    })
  })

  it('counts a half-spelled word as wrong when time runs out', async () => {
    const p = open(memoryData({ questions: [spelling('hit', 'üt')] }).data)
    await settle()
    spell(p, 'h')

    await vi.advanceTimersByTimeAsync(20_000)

    expect(p.getSnapshot()).toMatchObject({ timedOut: true, closed: true, allCorrect: false })
    expect(spellingOf(p).slots).toEqual([
      { letter: 'h', correct: true },
      { letter: undefined, correct: false },
      { letter: undefined, correct: false },
    ])
  })

  it('comes one word per Block, mixed with the Blocks of other types', async () => {
    const p = open(memoryData({ questions: [...statements(3), spelling('hit', 'üt'), spelling('hat', 'kalap')] }).data)
    await settle()

    expect(p.getSnapshot()).toMatchObject({ blockCount: 3 })
    const types: string[] = []
    for (let i = 0; i < 3; i++) {
      const snapshot = p.getSnapshot()
      if (snapshot.phase !== 'running') throw new Error('not running')
      types.push(snapshot.view.type)
      if (snapshot.view.type === 'spelling') spell(p, { üt: 'hit', kalap: 'hat' }[snapshot.view.meaning]!)
      else p.close()
      p.next()
    }
    expect(types.sort()).toEqual(['spelling', 'spelling', 'true-false'])
  })

  describe('reading aloud', () => {
    it('reads the word only after the Block sound, for a right word and for a wrong one', async () => {
      const { audio, calls, endSound } = recordingAudio()
      const p = open(memoryData({ questions: [spelling('Hit', 'üt', 'en-GB'), spelling('hat', 'kalap', 'en-GB')] }).data, audio)
      await settle()

      spell(p, 'hit')
      expect(calls).toEqual(['stop', 'sound correct'])
      await endSound()
      expect(calls).toEqual(['stop', 'sound correct', 'speak Hit'])

      p.next()
      calls.length = 0
      spell(p, 'hta')
      await endSound()
      expect(calls).toEqual(['stop', 'sound wrong', 'speak hat'])
    })

    it('reads nothing before the word is scored, not even when asked, and again on request once it is', async () => {
      const { audio, calls, endSound, endReading } = recordingAudio()
      const p = open(memoryData({ questions: [spelling('hit', 'üt', 'en-GB')] }).data, audio)
      await settle()

      p.readAloud(0)
      spell(p, 'hi')
      expect(calls).toEqual([])
      expect(spellingOf(p).hearable).toBe(false)

      spell(p, 't')
      await endSound()
      await endReading()
      p.readAloud(0)

      expect(calls).toEqual(['stop', 'sound correct', 'speak hit', 'speak hit'])
      expect(spellingOf(p).hearable).toBe(true)
    })

    it('only plays the Block sound for a word without a reading', async () => {
      const { audio, calls, endSound } = recordingAudio()
      const p = open(memoryData({ questions: [spelling('hit', 'üt')] }).data, audio)
      await settle()

      spell(p, 'hit')
      await endSound()
      p.readAloud(0)

      expect(calls).toEqual(['stop', 'sound correct'])
      expect(spellingOf(p).hearable).toBe(false)
    })

    it('reads nothing late once the Participant has moved on or left', async () => {
      const { audio, calls, endSound } = recordingAudio()
      const words = [spelling('hit', 'üt', 'en-GB'), spelling('hat', 'kalap', 'en-GB')]
      const p = open(memoryData({ questions: words }).data, audio)
      await settle()
      spell(p, 'hit')
      p.next()
      await endSound()
      p.dispose()

      const left = open(memoryData({ questions: words }).data, audio)
      await settle()
      spell(left, 'hit')
      left.dispose()
      await endSound()

      expect(calls.filter((call) => call.startsWith('speak'))).toEqual([])
    })

    it('with auto_advance, moves on 2 seconds after the reading ends, or after scoring without a reading', async () => {
      const { audio, endSound, endReading } = recordingAudio()
      const words = [spelling('hit', 'üt', 'en-GB'), spelling('hat', 'kalap'), spelling('hot', 'forró')]
      const p = open(memoryData({ subjects: [{ ...history, auto_advance: true }], questions: words }).data, audio)
      await settle()

      spell(p, 'hit')
      await vi.advanceTimersByTimeAsync(3000)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 0 })
      await endSound()
      await vi.advanceTimersByTimeAsync(3000)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 0 })
      await endReading()
      await vi.advanceTimersByTimeAsync(1900)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 0 })
      await vi.advanceTimersByTimeAsync(100)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 1 })

      spell(p, 'hat')
      await vi.advanceTimersByTimeAsync(2000)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 2 })
    })

    it('reads a word asked for during the Block sound only after the sound, once', async () => {
      const { audio, calls, endSound } = recordingAudio()
      const p = open(memoryData({ questions: [spelling('hit', 'üt', 'en-GB')] }).data, audio)
      await settle()
      spell(p, 'hit')

      p.readAloud(0)
      expect(calls).toEqual(['stop', 'sound correct'])
      await endSound()

      expect(calls).toEqual(['stop', 'sound correct', 'speak hit'])
    })

    it('with auto_advance, waits 2 seconds after the end of a reading asked for again', async () => {
      const { audio, endSound, endReading } = recordingAudio()
      const words = [spelling('hit', 'üt', 'en-GB'), spelling('hat', 'kalap')]
      const p = open(memoryData({ subjects: [{ ...history, auto_advance: true }], questions: words }).data, audio)
      await settle()
      spell(p, 'hit')
      await endSound()

      p.readAloud(0)
      await endReading() // the first reading, cut off by the second
      await vi.advanceTimersByTimeAsync(3000)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 0 })
      await endReading()
      await vi.advanceTimersByTimeAsync(2000)

      expect(p.getSnapshot()).toMatchObject({ blockIndex: 1 })
    })

    it('with auto_advance, stays on the scored word when time runs out during its sound or reading', async () => {
      const { audio, endSound, endReading } = recordingAudio()
      const words = [{ ...spelling('hit', 'üt', 'en-GB'), time: 2 }, { ...spelling('hat', 'kalap'), time: 1 }]
      const p = open(memoryData({ subjects: [{ ...history, auto_advance: true }], questions: words }).data, audio)
      await settle()
      spell(p, 'hit')

      await vi.advanceTimersByTimeAsync(4000)
      await endSound()
      await endReading()
      await vi.advanceTimersByTimeAsync(4000)

      expect(p.getSnapshot()).toMatchObject({ phase: 'running', blockIndex: 0, resultReady: true })
    })
  })
})

describe('a multiple-choice Block', () => {
  const choiceQuestion = (text: string, options: string[], answer: string[], speak_text?: string): PracticeQuestion => ({
    type: 'multiple-choice',
    text,
    options,
    answer,
    time: 20,
    ...(speak_text && { speak_text }),
  })
  const cities = choiceQuestion('Melyik város?', ['Budapest', 'Duna', 'Szeged', 'Mátra'], ['Budapest', 'Szeged'])

  /** The running snapshot's multiple-choice Block, as the Participant sees it. */
  const multipleChoiceOf = (p: Practice) => {
    const snapshot = p.getSnapshot()
    if (snapshot.phase !== 'running' || snapshot.view.type !== 'multiple-choice') throw new Error('no multiple-choice Block on screen')
    return snapshot.view
  }
  const texts = (p: Practice) => multipleChoiceOf(p).options.map((option) => option.text)
  /** Toggles the options with these texts. */
  const choose = (p: Practice, ...chosen: string[]) => {
    for (const text of chosen) p.toggle(texts(p).indexOf(text))
  }

  it('is playable with a single Question, showing its text and its options shuffled, none chosen', async () => {
    // Fisher–Yates over 4 options draws 3 times: swap the last with the first, then leave the rest in place.
    const draws = [0, 0.999999, 0.999999]
    const p = open(memoryData({ questions: [cities] }).data, undefined, () => draws.shift() ?? 0.5)
    await settle()

    expect(multipleChoiceOf(p)).toEqual({
      type: 'multiple-choice',
      text: 'Melyik város?',
      options: [
        { text: 'Mátra', chosen: false, faded: false },
        { text: 'Duna', chosen: false, faded: false },
        { text: 'Szeged', chosen: false, faded: false },
        { text: 'Budapest', chosen: false, faded: false },
      ],
      hearable: false,
    })
  })

  it('never shows the options in the order they are written, even when the shuffle leaves them in place', async () => {
    const p = open(memoryData({ questions: [cities] }).data, undefined, inOrder)
    await settle()

    expect(texts(p)).toEqual(['Duna', 'Szeged', 'Mátra', 'Budapest'])
  })

  it('chooses any number of options with a tap, and lets go of a chosen one with another', async () => {
    const p = open(memoryData({ questions: [cities] }).data)
    await settle()

    choose(p, 'Budapest', 'Duna', 'Szeged', 'Duna')

    const chosen = multipleChoiceOf(p).options.filter((option) => option.chosen).map((option) => option.text)
    expect(chosen.sort()).toEqual(['Budapest', 'Szeged'])
    expect(p.getSnapshot()).toMatchObject({ closed: false })
  })

  it('is scored right on „Kész” only with every right option chosen and nothing else, with one sound', async () => {
    const tries = [
      { chosen: ['Budapest', 'Szeged'], right: true },
      { chosen: ['Szeged', 'Budapest'], right: true },
      { chosen: ['Budapest'], right: false },
      { chosen: ['Budapest', 'Szeged', 'Duna'], right: false },
      { chosen: [], right: false },
    ]
    for (const { chosen, right } of tries) {
      const { audio, calls } = recordingAudio()
      const { data, saved } = memoryData({ questions: [cities] })
      const p = open(data, audio)
      await settle()

      choose(p, ...chosen)
      p.close()
      p.close()
      await settle()

      expect(p.getSnapshot()).toMatchObject({ closed: true, allCorrect: right, correctInBlock: right ? 1 : 0 })
      expect(calls).toEqual(['stop', `sound ${right ? 'correct' : 'wrong'}`])
      expect(saved).toMatchObject([{ total: 1, correct: right ? 1 : 0, scorePercent: right ? 100 : 0 }])
      p.dispose()
    }
  })

  it('once scored, marks the right options green and the wrongly chosen or missed ones red, fades the rest, and ignores taps', async () => {
    const p = open(memoryData({ questions: [cities] }).data)
    await settle()
    choose(p, 'Budapest', 'Duna')

    p.close()
    choose(p, 'Szeged', 'Duna')

    const byText = Object.fromEntries(multipleChoiceOf(p).options.map(({ text, ...rest }) => [text, rest]))
    expect(byText).toEqual({
      Budapest: { chosen: true, mark: 'right', faded: false },
      Duna: { chosen: true, mark: 'wrong', faded: false },
      Szeged: { chosen: false, mark: 'wrong', faded: false },
      Mátra: { chosen: false, faded: true },
    })
  })

  it('is wrong when time runs out before „Kész”, even with the right options chosen', async () => {
    const { data, saved } = memoryData({ questions: [cities] })
    const p = open(data)
    await settle()
    choose(p, 'Budapest', 'Szeged')

    await vi.advanceTimersByTimeAsync(20_000)

    expect(p.getSnapshot()).toMatchObject({ timedOut: true, correctInBlock: 0, closed: true, allCorrect: false })
    expect(saved).toMatchObject([{ total: 1, correct: 0, scorePercent: 0 }])
  })

  it('when time runs out, marks every right option red as not answered in time, and a wrong option chosen red', async () => {
    const p = open(memoryData({ questions: [cities] }).data)
    await settle()
    choose(p, 'Budapest', 'Duna')

    await vi.advanceTimersByTimeAsync(20_000)

    const byText = Object.fromEntries(multipleChoiceOf(p).options.map(({ text, mark }) => [text, mark]))
    expect(byText).toEqual({ Budapest: 'wrong', Duna: 'wrong', Szeged: 'wrong', Mátra: undefined })
  })

  it('comes one Question per Block, each once, mixed with the Blocks of other types', async () => {
    const towns = choiceQuestion('Melyik folyó?', ['Duna', 'Pest'], ['Duna'])
    const p = open(memoryData({ questions: [...statements(3), cities, towns] }).data, undefined, Math.random)
    await settle()

    expect(p.getSnapshot()).toMatchObject({ blockCount: 3 })
    const shown: string[] = []
    for (let i = 0; i < 3; i++) {
      const snapshot = p.getSnapshot()
      if (snapshot.phase !== 'running') throw new Error('not running')
      shown.push(snapshot.view.type === 'multiple-choice' ? multipleChoiceOf(p).text : snapshot.view.type)
      expect(snapshot.questionCount).toBe(snapshot.view.type === 'multiple-choice' ? 1 : 3)
      p.close()
      p.next()
    }
    expect(shown.sort()).toEqual(['Melyik folyó?', 'Melyik város?', 'true-false'])
  })

  describe('reading aloud', () => {
    const spoken = choiceQuestion('Which city?', ['Budapest', 'Duna'], ['Budapest'], 'en-GB')

    it('reads the Question once as its Block appears, first or moved on to', async () => {
      const { audio, calls, endSound } = recordingAudio()
      const p = open(memoryData({ questions: [spoken, { ...spoken, text: 'Which river?' }] }).data, audio)
      await settle()
      expect(calls).toEqual(['speak Which city?'])

      p.close()
      await endSound()
      p.next()

      expect(calls).toEqual(['speak Which city?', 'stop', 'sound wrong', 'speak Which river?'])
    })

    it('only plays the Block sound for a Question without a reading', async () => {
      const { audio, calls, endSound } = recordingAudio()
      const p = open(memoryData({ questions: [cities] }).data, audio)
      await settle()

      p.close()
      await endSound()
      p.readAloud(0)

      expect(calls).toEqual(['stop', 'sound wrong'])
      expect(multipleChoiceOf(p).hearable).toBe(false)
    })

    it('reads an option in the language of `speak_answer` as it is chosen, never as it is let go of', async () => {
      const { audio, calls } = recordingAudio()
      const p = open(memoryData({ questions: [{ ...cities, speak_answer: 'hu-HU' }] }).data, audio)
      await settle()

      choose(p, 'Szeged', 'Duna', 'Szeged')

      expect(calls).toEqual(['speak Szeged', 'speak Duna'])
    })

    it('reads no option without a `speak_answer`, nor once the Block is scored', async () => {
      const { audio, calls, endSound } = recordingAudio()
      const p = open(memoryData({ questions: [cities, { ...cities, speak_answer: 'hu-HU' }] }).data, audio)
      await settle()

      choose(p, 'Szeged')
      p.close()
      await endSound()
      choose(p, 'Duna')

      expect(calls).toEqual(['stop', 'sound wrong'])
    })

    it('reads the Question again when asked, before „Kész” too, but reads nothing after the Block sound', async () => {
      const { audio, calls, endSound, endReading } = recordingAudio()
      const p = open(memoryData({ questions: [spoken] }).data, audio)
      await settle()
      expect(multipleChoiceOf(p).hearable).toBe(true)

      p.readAloud(0)
      await endReading()
      await endReading()
      p.close()
      await endSound()
      p.readAloud(0)

      expect(calls).toEqual(['speak Which city?', 'speak Which city?', 'stop', 'sound wrong', 'speak Which city?'])
    })

    it('with auto_advance, moves on 2 seconds after scoring, whether or not the Question has a reading', async () => {
      const { audio } = recordingAudio()
      const questions = [spoken, cities, choiceQuestion('Melyik folyó?', ['Duna', 'Pest'], ['Duna'])]
      const p = open(memoryData({ subjects: [{ ...history, auto_advance: true }], questions }).data, audio)
      await settle()

      p.close()
      await vi.advanceTimersByTimeAsync(1900)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 0 })
      await vi.advanceTimersByTimeAsync(100)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 1 })

      p.close()
      await vi.advanceTimersByTimeAsync(2000)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 2 })
    })

    it('with auto_advance, stays on the Question when time runs out, with only the Block sound', async () => {
      const { audio, calls, endSound, endReading } = recordingAudio()
      const p = open(memoryData({ subjects: [{ ...history, auto_advance: true }], questions: [{ ...spoken, time: 1 }, { ...cities, time: 1 }] }).data, audio)
      await settle()

      await vi.advanceTimersByTimeAsync(2000)
      await endReading()
      await endSound()
      await vi.advanceTimersByTimeAsync(4000)

      expect(calls).toEqual(['speak Which city?', 'stop', 'sound wrong'])
      expect(p.getSnapshot()).toMatchObject({ phase: 'running', blockIndex: 0, timedOut: true })
    })
  })
})

describe('an ordered Block', () => {
  const orderedQuestion = (text: string, options: string[], answer: string[], speak_text?: string): PracticeQuestion => ({
    type: 'ordered',
    text,
    options,
    answer,
    time: 20,
    ...(speak_text && { speak_text }),
  })
  const events = orderedQuestion(
    'Tedd időrendbe!',
    ['Honfoglalás', 'Tatárjárás', 'Mohácsi csata', 'Holdra szállás'],
    ['Honfoglalás', 'Tatárjárás', 'Mohácsi csata'],
  )

  /** The running snapshot's ordered Block, as the Participant sees it. */
  const orderedOf = (p: Practice) => {
    const snapshot = p.getSnapshot()
    if (snapshot.phase !== 'running' || snapshot.view.type !== 'ordered') throw new Error('no ordered Block on screen')
    return snapshot.view
  }
  const texts = (p: Practice) => orderedOf(p).items.map((item) => item.text)
  /** Taps the items with these texts, one after the other. */
  const pick = (p: Practice, ...picked: string[]) => {
    for (const text of picked) p.toggle(texts(p).indexOf(text))
  }

  it('is playable with a single Question, showing its text and its items shuffled, none chosen', async () => {
    // Fisher–Yates over 4 items draws 3 times: swap the last with the first, then leave the rest in place.
    const draws = [0, 0.999999, 0.999999]
    const p = open(memoryData({ questions: [events] }).data, undefined, () => draws.shift() ?? 0.5)
    await settle()

    expect(orderedOf(p)).toEqual({
      type: 'ordered',
      text: 'Tedd időrendbe!',
      items: [
        { text: 'Holdra szállás', faded: false },
        { text: 'Tatárjárás', faded: false },
        { text: 'Mohácsi csata', faded: false },
        { text: 'Honfoglalás', faded: false },
      ],
      hearable: false,
    })
  })

  it('never shows the right items in their right order, even when the shuffle leaves them in place', async () => {
    const p = open(memoryData({ questions: [events] }).data, undefined, inOrder)
    await settle()

    expect(texts(p)).toEqual(['Tatárjárás', 'Mohácsi csata', 'Honfoglalás', 'Holdra szállás'])
  })

  it('never shows the right items in their right order, not even with another item between them', async () => {
    // Swap the last two, then leave the rest in place: Honfoglalás, Tatárjárás, Holdra szállás, Mohácsi csata.
    const draws = [0.6, 0.999999, 0.999999]
    const p = open(memoryData({ questions: [events] }).data, undefined, () => draws.shift() ?? 0.5)
    await settle()

    expect(texts(p)).toEqual(['Tatárjárás', 'Mohácsi csata', 'Holdra szállás', 'Honfoglalás'])
  })

  it('numbers a tapped item and moves it up, after the items chosen before it', async () => {
    const p = open(memoryData({ questions: [events] }).data, undefined, inOrder)
    await settle()

    pick(p, 'Honfoglalás', 'Holdra szállás')

    expect(orderedOf(p).items).toEqual([
      { text: 'Honfoglalás', position: 1, faded: false },
      { text: 'Holdra szállás', position: 2, faded: false },
      { text: 'Tatárjárás', faded: false },
      { text: 'Mohácsi csata', faded: false },
    ])
    expect(p.getSnapshot()).toMatchObject({ closed: false })
  })

  it('takes back any chosen item to its own place, the ones after it moving up', async () => {
    const p = open(memoryData({ questions: [events] }).data, undefined, inOrder)
    await settle()
    pick(p, 'Holdra szállás', 'Mohácsi csata', 'Honfoglalás')

    pick(p, 'Mohácsi csata')

    expect(orderedOf(p).items).toEqual([
      { text: 'Holdra szállás', position: 1, faded: false },
      { text: 'Honfoglalás', position: 2, faded: false },
      { text: 'Tatárjárás', faded: false },
      { text: 'Mohácsi csata', faded: false },
    ])
  })

  it('is scored right on „Kész” only with the right items chosen in their right order and nothing else, with one sound', async () => {
    const tries = [
      { chosen: ['Honfoglalás', 'Tatárjárás', 'Mohácsi csata'], right: true },
      { chosen: ['Tatárjárás', 'Honfoglalás', 'Mohácsi csata'], right: false },
      { chosen: ['Honfoglalás', 'Tatárjárás', 'Mohácsi csata', 'Holdra szállás'], right: false },
      { chosen: ['Honfoglalás', 'Tatárjárás'], right: false },
      { chosen: [], right: false },
    ]
    for (const { chosen, right } of tries) {
      const { audio, calls } = recordingAudio()
      const { data, saved } = memoryData({ questions: [events] })
      const p = open(data, audio)
      await settle()

      pick(p, ...chosen)
      p.close()
      p.close()
      await settle()

      expect(p.getSnapshot()).toMatchObject({ closed: true, allCorrect: right, correctInBlock: right ? 1 : 0 })
      expect(calls).toEqual(['stop', `sound ${right ? 'correct' : 'wrong'}`])
      expect(saved).toMatchObject([{ total: 1, correct: right ? 1 : 0, scorePercent: right ? 100 : 0 }])
      p.dispose()
    }
  })

  it('once scored, marks right items in their right place green, the rest of the right items red with their right place, a chosen wrong item red, fades the rest, and ignores taps', async () => {
    const p = open(memoryData({ questions: [events] }).data, undefined, inOrder)
    await settle()
    pick(p, 'Honfoglalás', 'Mohácsi csata')

    p.close()
    pick(p, 'Tatárjárás', 'Honfoglalás')

    expect(orderedOf(p).items).toEqual([
      { text: 'Honfoglalás', position: 1, mark: 'right', faded: false },
      { text: 'Mohácsi csata', position: 2, mark: 'wrong', rightPosition: 3, faded: false },
      { text: 'Tatárjárás', mark: 'wrong', rightPosition: 2, faded: false },
      { text: 'Holdra szállás', faded: true },
    ])
  })

  it('once scored, marks a chosen item that is no right answer red, without a right place', async () => {
    const p = open(memoryData({ questions: [events] }).data, undefined, inOrder)
    await settle()
    pick(p, 'Holdra szállás', 'Honfoglalás', 'Tatárjárás', 'Mohácsi csata')

    p.close()

    expect(orderedOf(p).items).toEqual([
      { text: 'Holdra szállás', position: 1, mark: 'wrong', faded: false },
      { text: 'Honfoglalás', position: 2, mark: 'wrong', rightPosition: 1, faded: false },
      { text: 'Tatárjárás', position: 3, mark: 'wrong', rightPosition: 2, faded: false },
      { text: 'Mohácsi csata', position: 4, mark: 'wrong', rightPosition: 3, faded: false },
    ])
  })

  it('is wrong when time runs out before „Kész”, even in the right order, every right item red with its right place', async () => {
    const { data, saved } = memoryData({ questions: [events] })
    const p = open(data, undefined, inOrder)
    await settle()
    pick(p, 'Honfoglalás', 'Tatárjárás', 'Mohácsi csata')

    await vi.advanceTimersByTimeAsync(20_000)

    expect(p.getSnapshot()).toMatchObject({ timedOut: true, correctInBlock: 0, closed: true, allCorrect: false })
    expect(saved).toMatchObject([{ total: 1, correct: 0, scorePercent: 0 }])
    expect(orderedOf(p).items).toEqual([
      { text: 'Honfoglalás', position: 1, mark: 'wrong', rightPosition: 1, faded: false },
      { text: 'Tatárjárás', position: 2, mark: 'wrong', rightPosition: 2, faded: false },
      { text: 'Mohácsi csata', position: 3, mark: 'wrong', rightPosition: 3, faded: false },
      { text: 'Holdra szállás', faded: true },
    ])
  })

  it('comes one Question per Block, each once, mixed with the Blocks of other types', async () => {
    const steps = orderedQuestion('Tedd sorba!', ['egy', 'kettő', 'három'], ['egy', 'kettő', 'három'])
    const cities: PracticeQuestion = { type: 'multiple-choice', text: 'Melyik város?', options: ['Pest', 'Duna'], answer: ['Pest'], time: 20 }
    const p = open(memoryData({ questions: [...statements(3), events, steps, cities] }).data, undefined, Math.random)
    await settle()

    expect(p.getSnapshot()).toMatchObject({ blockCount: 4 })
    const shown: string[] = []
    for (let i = 0; i < 4; i++) {
      const snapshot = p.getSnapshot()
      if (snapshot.phase !== 'running') throw new Error('not running')
      shown.push(snapshot.view.type === 'ordered' ? orderedOf(p).text : snapshot.view.type)
      expect(snapshot.questionCount).toBe(snapshot.view.type === 'true-false' ? 3 : 1)
      p.close()
      p.next()
    }
    expect(shown.sort()).toEqual(['Tedd időrendbe!', 'Tedd sorba!', 'multiple-choice', 'true-false'])
  })

  describe('reading aloud', () => {
    const spoken = orderedQuestion('Put them in order!', ['one', 'two', 'ten'], ['one', 'two'], 'en-GB')

    it('reads the Question once as its Block appears, first or moved on to', async () => {
      const { audio, calls, endSound } = recordingAudio()
      const p = open(memoryData({ questions: [spoken, { ...spoken, text: 'Order them!' }] }).data, audio)
      await settle()
      expect(calls).toEqual(['speak Put them in order!'])

      p.close()
      await endSound()
      p.next()

      expect(calls).toEqual(['speak Put them in order!', 'stop', 'sound wrong', 'speak Order them!'])
    })

    it('reads an item in the language of `speak_answer` as it is chosen, never as it is taken back, nor once scored', async () => {
      const { audio, calls, endSound } = recordingAudio()
      const p = open(memoryData({ questions: [{ ...events, speak_answer: 'hu-HU' }] }).data, audio)
      await settle()

      pick(p, 'Tatárjárás', 'Honfoglalás', 'Tatárjárás')
      p.close()
      await endSound()
      pick(p, 'Mohácsi csata')

      expect(calls).toEqual(['speak Tatárjárás', 'speak Honfoglalás', 'stop', 'sound wrong'])
    })

    it('reads the Question again when asked, before „Kész” too, but reads nothing after the Block sound', async () => {
      const { audio, calls, endSound, endReading } = recordingAudio()
      const p = open(memoryData({ questions: [spoken] }).data, audio)
      await settle()
      expect(orderedOf(p).hearable).toBe(true)

      p.readAloud(0)
      await endReading()
      await endReading()
      p.close()
      await endSound()
      p.readAloud(0)

      expect(calls).toEqual(['speak Put them in order!', 'speak Put them in order!', 'stop', 'sound wrong', 'speak Put them in order!'])
    })

    it('with auto_advance, moves on 2 seconds after scoring, whether or not the Question has a reading', async () => {
      const { audio } = recordingAudio()
      const questions = [spoken, events, { ...events, text: 'Tedd sorba!' }]
      const p = open(memoryData({ subjects: [{ ...history, auto_advance: true }], questions }).data, audio)
      await settle()

      p.close()
      await vi.advanceTimersByTimeAsync(1900)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 0 })
      await vi.advanceTimersByTimeAsync(100)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 1 })

      p.close()
      await vi.advanceTimersByTimeAsync(2000)
      expect(p.getSnapshot()).toMatchObject({ blockIndex: 2 })
    })

    it('with auto_advance, stays on the Question when time runs out, with only the Block sound', async () => {
      const { audio, calls, endSound, endReading } = recordingAudio()
      const questions = [{ ...spoken, time: 1 }, { ...events, time: 1 }]
      const p = open(memoryData({ subjects: [{ ...history, auto_advance: true }], questions }).data, audio)
      await settle()

      await vi.advanceTimersByTimeAsync(2000)
      await endReading()
      await endSound()
      await vi.advanceTimersByTimeAsync(4000)

      expect(calls).toEqual(['speak Put them in order!', 'stop', 'sound wrong'])
      expect(p.getSnapshot()).toMatchObject({ phase: 'running', blockIndex: 0, timedOut: true })
    })
  })
})
