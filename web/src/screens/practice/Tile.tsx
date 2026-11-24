import { alpha, Box, ButtonBase, Typography, useTheme } from '@mui/material'

/**
 * One word, meaning, option or item: a numbered one (a paired word or meaning, or a chosen ordered item) shows its
 * number in a faded green, a scored one green or red. A checked one shows a ✓ where the number goes. A faded one is
 * left out of the scoring and can no longer be tapped. A scored ordered item in the wrong place shows its right
 * position at the end.
 */
export default function Tile({ text, number, tone, selected, checked = false, faded = false, rightPosition, onClick }: {
  text: string
  /** Word-matching: the number of the pair; ordered: the position in the order built. */
  number?: number
  tone?: 'success' | 'error'
  selected: boolean
  checked?: boolean
  faded?: boolean
  rightPosition?: number
  onClick: () => void
}) {
  const theme = useTheme()
  const { primary } = theme.palette
  // A numbered item keeps the selection's green, faded; its number tells which pair or position it is in.
  const numbered = number !== undefined
  const badge = numbered ? number : checked ? '✓' : undefined
  const color = tone ? theme.palette[tone].main : selected ? primary.main : numbered ? alpha(primary.main, 0.45) : theme.palette.divider

  return (
    <ButtonBase
      onClick={onClick}
      aria-pressed={selected}
      sx={{
        minHeight: 56,
        px: 1.25,
        py: 1,
        gap: 1,
        justifyContent: 'flex-start',
        textAlign: 'left',
        borderRadius: 1,
        border: `1.5px solid ${color}`,
        bgcolor: tone ? theme.palette[tone].soft : selected ? primary.soft : numbered ? alpha(primary.soft, 0.5) : 'background.paper',
        boxShadow: selected ? `0 0 0 3px ${primary.soft}` : '0 1px 2px rgba(16,24,40,0.06)',
        transition: 'background-color 120ms, border-color 120ms, box-shadow 120ms, opacity 120ms',
        ...((tone || faded) && { pointerEvents: 'none' }),
        ...(faded && { opacity: 0.5 }),
      }}
    >
      {badge !== undefined && (
        <Box
          sx={{
            flex: 'none',
            width: 24,
            height: 24,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            fontSize: 13,
            fontWeight: 700,
            color: tone ? 'common.white' : primary.dark,
            bgcolor: tone ? theme.palette[tone].main : primary.soft,
            ...(!tone && { border: `1px solid ${alpha(primary.main, 0.45)}` }),
          }}
        >
          {badge}
        </Box>
      )}
      <Typography sx={{ minWidth: 0, fontWeight: 600, overflowWrap: 'anywhere' }}>{text}</Typography>
      {rightPosition !== undefined && (
        <Typography
          aria-label={`Helyesen: ${rightPosition}.`}
          sx={{ flex: 'none', ml: 'auto', pl: 1, fontWeight: 700, color: tone ? `${tone}.main` : 'text.secondary', whiteSpace: 'nowrap' }}
        >
          → {rightPosition}.
        </Typography>
      )}
    </ButtonBase>
  )
}
