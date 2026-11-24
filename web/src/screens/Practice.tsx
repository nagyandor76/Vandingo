import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link as RouterLink, useSearchParams } from 'react-router'
import { Alert, Box, Button, ButtonBase, CircularProgress, Paper, Stack, Typography } from '@mui/material'
import { fetchQuestions, fetchQuizzes, fetchSubjects, saveResult } from '../api.ts'
import { playBlockSound, speak, stopSpeaking } from '../audio.ts'
import {
  createPractice,
  type BlockView,
  type Practice as PracticeModule,
  type PracticeResult,
  type PracticeSnapshot,
  type SaveStatus,
} from '../practice/practice.ts'
import { formatTime } from '../format.ts'
import MultipleChoice from './practice/MultipleChoice.tsx'
import Ordered from './practice/Ordered.tsx'
import Spelling from './practice/Spelling.tsx'
import Statements from './practice/Statement.tsx'
import WordMatching from './practice/WordMatching.tsx'
import Screen from './Screen.tsx'

const data = { fetchSubjects, fetchQuestions, fetchQuizzes, saveResult }
const audio = { speak, stop: stopSpeaking, playBlockSound }

const loading: PracticeSnapshot = { phase: 'loading' }
const noSubscription = () => () => {}
const loadingSnapshot = () => loading

/** The Practice shown on this screen, from its start until the screen is left. */
function usePractice(participant: string, subject: string, from: number, to: number, complete: boolean) {
  const [practice, setPractice] = useState<PracticeModule>()
  useEffect(() => {
    if (!complete) return
    const started = createPractice({ participant, subject, from, to }, { data, audio })
    setPractice(started)
    return () => started.dispose()
  }, [participant, subject, from, to, complete])
  const snapshot = useSyncExternalStore(practice?.subscribe ?? noSubscription, practice?.getSnapshot ?? loadingSnapshot)
  return { practice, snapshot }
}

/** One Practice, from the first Block to the summary. Leaving before the end saves nothing. */
export default function Practice() {
  const [params] = useSearchParams()
  const participant = params.get('participant') ?? ''
  const subject = params.get('subject') ?? ''
  const from = Number(params.get('from'))
  const to = Number(params.get('to'))
  // Only reachable from the start screen; a hand-typed address may lack any of these.
  const complete = Boolean(participant && subject && from && to)
  const { practice, snapshot } = usePractice(participant, subject, from, to, complete)

  if (!complete) {
    return (
      <Screen title="Gyakorlás">
        <Alert severity="warning">Előbb válaszd ki a Kitöltőt, a tantárgyat és a szinteket.</Alert>
        <Button component={RouterLink} to="/kitoltes" variant="contained" fullWidth>
          Kitöltés
        </Button>
      </Screen>
    )
  }
  if (snapshot.phase === 'load-failed') {
    return (
      <Screen title="Gyakorlás">
        <Alert severity="error">Nem sikerült betölteni a kérdéseket.</Alert>
      </Screen>
    )
  }
  if (!practice || snapshot.phase === 'loading') {
    return (
      <Screen title="Gyakorlás">
        <CircularProgress sx={{ alignSelf: 'center' }} />
      </Screen>
    )
  }
  if (snapshot.phase === 'empty') {
    return (
      <Screen title="Gyakorlás">
        <Alert severity="info">Ebben a tartományban nincs elég kitölthető kérdés.</Alert>
      </Screen>
    )
  }
  if (snapshot.phase === 'finished') {
    return <Summary result={snapshot.result} passed={snapshot.passed} saveStatus={snapshot.saveStatus} onRetry={practice.retrySave} />
  }

  const { view, blockIndex, blockCount, progress, closed, allCorrect, correctInBlock, questionCount, closesByHand, remainingSeconds, resultReady, timedOut } = snapshot

  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', px: 2, pt: 2, maxWidth: 600, width: '100%', mx: 'auto' }}>
        <ButtonBase
          component={RouterLink}
          to="/"
          aria-label="Kilépés"
          sx={{ width: 40, height: 40, ml: -1, fontSize: 20, color: 'text.secondary', borderRadius: 1 }}
        >
          ✕
        </ButtonBase>
        <Box sx={{ flex: 1, height: 6, bgcolor: 'grey.200', borderRadius: 3, overflow: 'hidden' }}>
          <Box sx={{ width: `${progress * 100}%`, height: '100%', bgcolor: 'primary.main', transition: 'width 300ms' }} />
        </Box>
        <Typography
          aria-label="Hátralévő idő"
          sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: remainingSeconds <= 10 ? 'error.main' : 'text.primary' }}
        >
          {formatTime(remainingSeconds)}
        </Typography>
      </Stack>

      <Stack spacing={1.25} sx={{ px: 2, py: 2, flex: 1, maxWidth: 600, width: '100%', mx: 'auto' }}>
        <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', mb: 0.5 }}>
          <Typography variant="h3" component="h1">
            {titles[view.type]}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {snapshot.subjectName} · {blockIndex + 1}/{blockCount}
          </Typography>
        </Stack>
        <BlockOnScreen snapshot={snapshot} practice={practice} />
      </Stack>

      <Box
        sx={{
          position: 'sticky',
          bottom: 0,
          borderTop: 1,
          borderColor: closed ? (allCorrect ? 'success.main' : 'error.main') : 'divider',
          bgcolor: closed ? (allCorrect ? 'success.soft' : 'error.soft') : 'background.paper',
          px: 2,
          pt: 1.5,
          pb: 'calc(12px + env(safe-area-inset-bottom))',
        }}
      >
        <Stack direction="row" spacing={1.5} sx={{ maxWidth: 600, mx: 'auto', alignItems: 'center' }}>
          {closed && (
            <Typography sx={{ flex: 1, fontWeight: 700, color: allCorrect ? 'success.main' : 'error.main' }}>
              {timedOut ? 'Lejárt az idő. ' : ''}
              {allCorrect ? 'Mind helyes.' : `${correctInBlock} / ${questionCount} helyes`}
            </Typography>
          )}
          {closed ? (
            <Button variant="contained" color={allCorrect ? 'primary' : 'error'} sx={{ minWidth: 140 }} onClick={practice.next}>
              {resultReady ? 'Eredmény' : 'Következő'}
            </Button>
          ) : !closesByHand ? (
            // These Blocks are scored by themselves: once every word is paired, or the word is spelled.
            <>
              <Typography color="text.secondary" sx={{ flex: 1, minHeight: 48, display: 'flex', alignItems: 'center' }}>
                {hints[view.type]}
              </Typography>
              {view.type === 'spelling' && (
                <Button variant="outlined" aria-label="Utolsó betű vissza" sx={{ minWidth: 64, fontSize: 20 }} onClick={practice.takeBackLast}>
                  ⌫
                </Button>
              )}
            </>
          ) : (
            <Button variant="contained" fullWidth onClick={practice.close}>
              Kész
            </Button>
          )}
        </Stack>
      </Box>
    </Box>
  )
}

/** The Block on screen, by its type. */
function BlockOnScreen({ snapshot, practice }: { snapshot: Extract<PracticeSnapshot, { phase: 'running' }>; practice: PracticeModule }) {
  const { view, blockIndex, closed, allCorrect } = snapshot
  switch (view.type) {
    case 'true-false':
      return <Statements key={blockIndex} view={view} closed={closed} onAnswer={practice.answer} onReadAloud={practice.readAloud} />
    case 'word-matching':
      return <WordMatching view={view} onTap={practice.tap} />
    case 'spelling':
      return (
        <Spelling
          key={blockIndex}
          view={view}
          closed={closed}
          allCorrect={allCorrect}
          onPlace={practice.place}
          onTakeBack={practice.takeBack}
          onReadAloud={() => practice.readAloud(0)}
        />
      )
    case 'multiple-choice':
      return <MultipleChoice view={view} onToggle={practice.toggle} onReadAloud={() => practice.readAloud(0)} />
    case 'ordered':
      return <Ordered view={view} onToggle={practice.toggle} onReadAloud={() => practice.readAloud(0)} />
  }
}

const titles: Record<BlockView['type'], string> = {
  'true-false': 'Igaz vagy hamis?',
  'word-matching': 'Párosítsd össze!',
  spelling: 'Rakd ki angolul!',
  'multiple-choice': 'Válaszd ki a helyeseket!',
  ordered: 'Tedd sorba!',
}

/** What to do in a Block that is scored by itself, without a „Kész” button. */
const hints: Partial<Record<BlockView['type'], string>> = {
  'word-matching': 'Koppints egy szóra, majd a párjára.',
  spelling: 'Koppints a betűkre sorban.',
}

function Summary({ result, passed, saveStatus, onRetry }: {
  result: PracticeResult
  passed: boolean
  saveStatus: SaveStatus
  onRetry: () => void
}) {
  return (
    <Screen title="Eredmény">
      <Paper sx={{ p: 2.5, textAlign: 'center', ...(passed && { borderColor: 'success.main', bgcolor: 'success.soft' }) }}>
        <Typography variant="h1" component="p" sx={{ fontSize: 48, color: passed ? 'success.main' : 'text.primary' }}>
          {result.scorePercent}%
        </Typography>
        <Typography variant="h3" component="p" sx={{ color: passed ? 'success.main' : 'text.secondary' }}>
          {passed ? 'Teljesítve!' : 'Nem teljesítve'}
        </Typography>
      </Paper>
      <Stack direction="row" spacing={1.5}>
        <Tally label="Helyes" value={result.correct} color="success.main" />
        <Tally label="Hibás" value={result.incorrect} color="error.main" />
      </Stack>
      {saveStatus === 'saving' && <Alert severity="info">Mentés…</Alert>}
      {saveStatus === 'failed' && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={onRetry}>
              Újra
            </Button>
          }
        >
          Nem sikerült elmenteni az eredményt.
        </Alert>
      )}
      <Button component={RouterLink} to="/kitoltes" variant="contained" size="large" fullWidth>
        Új gyakorlás
      </Button>
      <Button component={RouterLink} to="/" variant="outlined" fullWidth>
        Kezdőképernyő
      </Button>
    </Screen>
  )
}

function Tally({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <Paper sx={{ flex: 1, p: 1.5, textAlign: 'center' }}>
      <Typography variant="h2" component="p" sx={{ color }}>
        {value}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
    </Paper>
  )
}
