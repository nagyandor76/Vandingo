import { Button, Paper, Stack, Typography } from '@mui/material'
import type { TrueFalseAnswer, TrueFalseStatement, TrueFalseView } from '../../practice/practice.ts'
import { toneOf } from './tone.ts'

/** The title above a true–false Block. */
export const trueFalseTitle = 'Igaz vagy hamis?'

const answerLabels: Record<TrueFalseAnswer, string> = { true: 'Igaz', false: 'Hamis' }

/** A true–false Block: its statements, top to bottom. */
export default function TrueFalse({ view, closed, onAnswer, onReadAloud }: {
  view: TrueFalseView
  closed: boolean
  onAnswer: (questionIndex: number, value: TrueFalseAnswer) => void
  onReadAloud: (questionIndex: number) => void
}) {
  return view.statements.map((statement, i) => (
    <Statement
      key={i}
      statement={statement}
      closed={closed}
      onAnswer={(value) => onAnswer(i, value)}
      onReadAloud={() => onReadAloud(i)}
    />
  ))
}

/**
 * One true–false statement; tapping its text reads it aloud again. Once closed, a correct one turns green
 * with the given answer marked; a wrong or missing one turns red with the correct answer marked, in red.
 */
function Statement({ statement, closed, onAnswer, onReadAloud }: {
  statement: TrueFalseStatement
  closed: boolean
  onAnswer: (value: TrueFalseAnswer) => void
  onReadAloud: () => void
}) {
  const tone = toneOf(statement.mark)

  return (
    <Paper sx={{ p: 1.5, ...(tone && { borderColor: `${tone}.main`, bgcolor: `${tone}.soft` }) }}>
      <Typography
        onClick={onReadAloud}
        sx={{ fontWeight: 500, mb: 1.25, ...(statement.hearable && { cursor: 'pointer' }) }}
      >
        {statement.text}
      </Typography>
      <Stack direction="row" spacing={1}>
        {(['true', 'false'] as const).map((value) => {
          const selected = statement.pressed === value
          const color = tone ?? 'primary'
          return (
            <Button
              key={value}
              variant="outlined"
              fullWidth
              aria-pressed={selected}
              disabled={closed && !selected}
              onClick={() => onAnswer(value)}
              sx={{
                ...(closed && { pointerEvents: 'none' }),
                ...(selected && {
                  borderColor: `${color}.main`,
                  color: color === 'primary' ? 'primary.dark' : `${color}.main`,
                  bgcolor: color === 'primary' ? 'primary.soft' : 'background.paper',
                  boxShadow: (theme) => `0 0 0 3px ${theme.palette[color].soft}`,
                  '&:hover': { borderColor: `${color}.main`, bgcolor: color === 'primary' ? 'primary.soft' : 'background.paper' },
                }),
              }}
            >
              {answerLabels[value]}
            </Button>
          )
        })}
      </Stack>
    </Paper>
  )
}
