/** Fisher–Yates shuffle into a new array. */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/** Shuffles the indices so that the order always differs from the original one, rotating it if the draw left it in place. */
export function shuffledApart(indices: number[], random: () => number): number[] {
  const order = shuffle(indices, random)
  return order.every((index, i) => index === indices[i]) ? [...order.slice(1), order[0]] : order
}
