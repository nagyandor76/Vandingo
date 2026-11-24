import type { Mark } from '../../practice/practice.ts'

/** The colour of a scored answer: green if right, red if wrong, none if unmarked. */
export const toneOf = (mark: Mark | undefined): 'success' | 'error' | undefined =>
  mark === 'right' ? 'success' : mark === 'wrong' ? 'error' : undefined
