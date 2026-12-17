import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  LogOut,
  Mic,
  MicOff,
  RotateCcw,
  Terminal,
  Volume2,
} from 'lucide-react'
import { VoiceRecorder, playCueBeep } from '../../services/audioRecorder'
import { logger, requestOpenLogViewer } from '../../services/logger'
import { saveAudioBlob } from '../../services/storage'
import { ttsService } from '../../services/tts'
import { BrowserSpeechStt } from '../../services/webSpeechStt'
import type { AppSettings, ExamQuestion, RecordedAnswer } from '../../types'
import { AvaAvatar } from '../common/AvaAvatar'

export interface RawExamAnswer {
  questionId: string
  questionNumber: number
  audioBlobId?: string
  base64Wav?: string
  browserTranscript?: string
  manualText?: string
  durationSec: number
  replayUsed: boolean
}

interface ExamRoomProps {
  examId: string
  mode: 'full' | 'mini'
  questions: ExamQuestion[]
  initialLevel: number
  settings: AppSettings
  allowSubtitleAssist: boolean
  onUpdateVolume: (vol: number) => void
  onMidTestAdjust: (choice: 'easier' | 'similar' | 'harder') => void
  onFinishExam: (result: {
    rawAnswers: RawExamAnswer[]
    totalDurationSec: number
    midTestAdjustment?: 'easier' | 'similar' | 'harder'
  }) => void
  onAbortExam: () => void
}

type QuestionPhase = 'idle' | 'speaking' | 'recording' | 'saving' | 'mid_adjust'

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

export const ExamRoom: React.FC<ExamRoomProps> = ({
  examId,
  mode,
  questions,
  initialLevel,
  settings,
  allowSubtitleAssist,
  onUpdateVolume,
  onMidTestAdjust,
  onFinishExam,
  onAbortExam,
}) => {
  const [currentIdx, setCurrentIdx] = useState(0)
  const [phase, setPhase] = useState<QuestionPhase>('idle')
  const [replayUsed, setReplayUsed] = useState(false)
  const [replayWindowSec, setReplayWindowSec] = useState(0)
  const [micLevel, setMicLevel] = useState(0)
  const [answerSec, setAnswerSec] = useState(0)
  const [remainingExamSec, setRemainingExamSec] = useState(mode === 'full' ? 40 * 60 : 15 * 60)
  const [micError, setMicError] = useState<string | null>(null)
  const [ttsNotice, setTtsNotice] = useState<string | null>(null)
  const [speakingRunId, setSpeakingRunId] = useState(0)
  const [stuckSpeakingRunId, setStuckSpeakingRunId] = useState<number | null>(null)
  const [manualFallbackText, setManualFallbackText] = useState('')
  const [showSubtitle, setShowSubtitle] = useState(false)
  const [showExitConfirm, setShowExitConfirm] = useState(false)
  const [midChoice, setMidChoice] = useState<'easier' | 'similar' | 'harder'>('similar')
  const [selectedMidAdjustment, setSelectedMidAdjustment] = useState<
    'easier' | 'similar' | 'harder' | undefined
  >(undefined)
  const [completedNums, setCompletedNums] = useState<number[]>([])

  const recorderRef = useRef<VoiceRecorder | null>(null)
  const browserSttRef = useRef<BrowserSpeechStt | null>(null)
  const rawAnswersRef = useRef<RawExamAnswer[]>([])
  const examStartRef = useRef<number>(0)
  const answerStartRef = useRef<number>(0)
  const replayTimerRef = useRef<number | null>(null)
  const runTokenRef = useRef<number>(0)
  const isReplayRunRef = useRef<boolean>(false)

  const currentQuestion = questions[currentIdx]
  const totalQuestions = questions.length
  const isLastQuestion = currentIdx === totalQuestions - 1

  const clearReplayTimer = useCallback(() => {
    if (replayTimerRef.current !== null) {
      window.clearInterval(replayTimerRef.current)
      replayTimerRef.current = null
    }
  }, [])

  const stopActiveRecordingSilently = useCallback(async () => {
    browserSttRef.current?.stop()
    browserSttRef.current = null
    if (recorderRef.current?.isRecording()) {
      await recorderRef.current.cancel().catch(() => {})
    }
    recorderRef.current = null
    setMicLevel(0)
  }, [])

  // Overall exam countdown timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemainingExamSec((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  // Per-question recording duration timer
  useEffect(() => {
    if (phase !== 'recording') return
    const timer = window.setInterval(() => {
      setAnswerSec(Math.floor((Date.now() - answerStartRef.current) / 1000))
    }, 250)
    return () => window.clearInterval(timer)
  }, [phase])

  // Belt-and-suspenders UI safety net if OS TTS ever stalls past expected duration
  useEffect(() => {
    if (phase !== 'speaking' || !currentQuestion) return
    const safeRate = Math.max(0.5, settings.ttsRate || 1.0)
    const maxExpectedMs = Math.max(
      16000,
      Math.ceil((currentQuestion.promptText.length / 7 / safeRate) * 1000) + 8000,
    )
    const activeRun = speakingRunId
    const timer = window.setTimeout(() => {
      setStuckSpeakingRunId(activeRun)
    }, maxExpectedMs)
    return () => window.clearTimeout(timer)
  }, [phase, currentQuestion, settings.ttsRate, speakingRunId])

  // Record exam start timestamp & cleanup on unmount
  useEffect(() => {
    examStartRef.current = Date.now()
    const tokenRef = runTokenRef
    return () => {
      tokenRef.current++
      clearReplayTimer()
      ttsService.stop()
      browserSttRef.current?.stop()
      recorderRef.current?.cancel().catch(() => {})
    }
  }, [clearReplayTimer])

  const beginRecording = useCallback(
    async (token: number, startReplayWindow: boolean, questionNumber: number) => {
      if (token !== runTokenRef.current) return
      setMicError(null)
      setStuckSpeakingRunId(null)
      playCueBeep('start')
      answerStartRef.current = Date.now()
      setAnswerSec(0)
      setPhase('recording')

      if (startReplayWindow) {
        clearReplayTimer()
        setReplayWindowSec(5)
        replayTimerRef.current = window.setInterval(() => {
          setReplayWindowSec((prev) => {
            if (prev <= 1) {
              clearReplayTimer()
              return 0
            }
            return prev - 1
          })
        }, 1000)
      }

      try {
        const recorder = new VoiceRecorder()
        recorderRef.current = recorder
        await recorder.start((lvl) => {
          if (token === runTokenRef.current) setMicLevel(lvl)
        })
        if (settings.sttEngine === 'browser') {
          const stt = new BrowserSpeechStt()
          browserSttRef.current = stt
          stt.start(undefined, 'en-US')
        }
      } catch (err) {
        logger.error('Exam', `Q${questionNumber} 녹음 시작 실패`, err)
        if (token === runTokenRef.current) {
          setMicError(
            err instanceof Error
              ? `마이크 연결 실패: ${err.message} (아래 텍스트 입력으로 답변 대체 가능)`
              : '마이크에 접근할 수 없습니다.',
          )
        }
      }
    },
    [clearReplayTimer, settings.sttEngine],
  )

  const playQuestionPrompt = useCallback(
    async (question: ExamQuestion, isReplay: boolean) => {
      const token = ++runTokenRef.current
      isReplayRunRef.current = isReplay
      clearReplayTimer()
      setReplayWindowSec(0)
      setTtsNotice(null)
      setStuckSpeakingRunId(null)
      setSpeakingRunId(token)
      await stopActiveRecordingSilently()
      if (token !== runTokenRef.current) return

      setPhase('speaking')
      await ttsService.speak(question.promptText, {
        voiceName: settings.ttsVoiceName,
        rate: settings.ttsRate,
        pitch: settings.ttsPitch,
        volume: settings.ttsVolume,
        onError: (err) => {
          if (token === runTokenRef.current) {
            setTtsNotice(err)
          }
        },
      })

      if (token !== runTokenRef.current) return
      // Authentic OPIc rule: Replay window of 5 seconds ONLY opens after 1st playback
      await beginRecording(token, !isReplay, question.number)
    },
    [
      beginRecording,
      clearReplayTimer,
      settings.ttsPitch,
      settings.ttsRate,
      settings.ttsVoiceName,
      settings.ttsVolume,
      stopActiveRecordingSilently,
    ],
  )

  const handleForceStartRecording = async () => {
    if (!currentQuestion || phase !== 'speaking') return
    const token = ++runTokenRef.current
    ttsService.stop()
    setStuckSpeakingRunId(null)
    logger.warn('Exam', `Q${currentQuestion.number} 사용자 수동 녹음 전환 (음성 대기 스킵)`)
    await beginRecording(token, !isReplayRunRef.current, currentQuestion.number)
  }

  const handleRetrySpeaking = async () => {
    if (!currentQuestion || phase !== 'speaking') return
    logger.info('Exam', `Q${currentQuestion.number} 질문 음성 수동 재시도`)
    await playQuestionPrompt(currentQuestion, isReplayRunRef.current)
  }

  // Single clean effect to start reading each question (React StrictMode safe)
  const activeStartKey =
    phase === 'mid_adjust' || !currentQuestion
      ? ''
      : `${currentQuestion.id}_${currentQuestion.promptText.slice(0, 24)}`

  useEffect(() => {
    if (!activeStartKey || !currentQuestion) return
    let cancelled = false
    // Give the transition beep (~160ms) time to finish before speaking Q2+
    const startDelayMs = currentIdx === 0 ? 100 : 220
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        playQuestionPrompt(currentQuestion, false)
      }
    }, startDelayMs)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStartKey])

  const handleReplay = async () => {
    if (!currentQuestion || replayUsed || replayWindowSec <= 0 || phase !== 'recording') return
    setReplayUsed(true)
    await playQuestionPrompt(currentQuestion, true)
  }

  const handleNextOrFinish = async () => {
    if (!currentQuestion || phase === 'speaking' || phase === 'saving') return
    setPhase('saving')
    clearReplayTimer()
    setReplayWindowSec(0)
    ttsService.stop()

    let base64Wav: string | undefined
    let audioBlobId: string | undefined
    let durationSec = Math.max(1, Math.round((Date.now() - answerStartRef.current) / 1000))
    const browserTranscript = browserSttRef.current?.stop() ?? ''
    browserSttRef.current = null

    if (recorderRef.current?.isRecording()) {
      try {
        const rec = await recorderRef.current.stop()
        durationSec = rec.durationSec
        base64Wav = rec.base64Wav
        audioBlobId = `${examId}_${currentQuestion.id}`
        await saveAudioBlob(audioBlobId, rec.wavBlob)
      } catch (err) {
        logger.warn('Exam', `Q${currentQuestion.number} 녹음 종료/저장 오류 (무음 대체 진행)`, err)
      }
    }
    recorderRef.current = null
    setMicLevel(0)

    rawAnswersRef.current.push({
      questionId: currentQuestion.id,
      questionNumber: currentQuestion.number,
      audioBlobId,
      base64Wav,
      browserTranscript: browserTranscript || undefined,
      manualText: manualFallbackText.trim() || undefined,
      durationSec,
      replayUsed,
    })

    setCompletedNums((prev) =>
      prev.includes(currentQuestion.number) ? prev : [...prev, currentQuestion.number],
    )

    // Authentic Mid-Test Difficulty Re-adjustment after Question 7 in Full Mode!
    if (mode === 'full' && currentQuestion.number === 7 && !selectedMidAdjustment) {
      playCueBeep('next')
      setPhase('mid_adjust')
      return
    }

    if (isLastQuestion) {
      playCueBeep('finish')
      onFinishExam({
        rawAnswers: rawAnswersRef.current,
        totalDurationSec: Math.round((Date.now() - examStartRef.current) / 1000),
        midTestAdjustment: selectedMidAdjustment,
      })
    } else {
      playCueBeep('next')
      setReplayUsed(false)
      setShowSubtitle(false)
      setManualFallbackText('')
      setMicError(null)
      setCurrentIdx((idx) => idx + 1)
    }
  }

  const handleConfirmMidAdjustment = () => {
    setSelectedMidAdjustment(midChoice)
    onMidTestAdjust(midChoice)
    setReplayUsed(false)
    setShowSubtitle(false)
    setManualFallbackText('')
    setMicError(null)
    setPhase('idle')
    setCurrentIdx(7)
  }

  const vuSegments = 24
  const canReplay = !replayUsed && replayWindowSec > 0 && phase === 'recording'

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#E9EDF2] text-slate-900">
      {/* ===== Authentic OPIc Top Exam Bar ===== */}
      <header className="flex flex-wrap items-center justify-between gap-3 bg-[#262E38] px-5 py-3 text-white shadow-md">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 rounded bg-[#F26522] px-2.5 py-1 text-sm font-black tracking-wide shadow-xs">
            OPIc
          </div>
          <div className="hidden sm:block">
            <div className="text-xs font-bold tracking-wide text-slate-100">
              Oral Proficiency Interview - computer
            </div>
            <div className="text-[11px] text-slate-400">
              Candidate: {settings.candidateName || 'Examinee'} · Level {initialLevel}
              {selectedMidAdjustment
                ? ` (${selectedMidAdjustment === 'easier' ? '하향' : selectedMidAdjustment === 'harder' ? '상향' : '유지'})`
                : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <div className="rounded-md bg-white/10 px-3 py-1 text-xs font-bold">
            Question <span className="text-[#FF8547]">{currentQuestion?.number ?? 1}</span> of{' '}
            {totalQuestions}
          </div>

          <div
            className="flex items-center gap-1.5 rounded-md bg-slate-900/60 px-2.5 py-1 font-mono text-xs text-slate-200"
            title="총 시험 남은 시간"
          >
            <Clock className="h-3.5 w-3.5 text-[#FF8547]" />
            <span>{formatClock(remainingExamSec)}</span>
          </div>

          <button
            type="button"
            onClick={requestOpenLogViewer}
            title="진단 로그 보기 및 복사"
            className="inline-flex items-center gap-1 rounded-md border border-slate-600 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">로그</span>
          </button>

          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-600 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">종료</span>
          </button>
        </div>
      </header>

      {/* ===== Main Console Body ===== */}
      <main className="flex flex-1 items-center justify-center overflow-y-auto p-4 sm:p-6">
        {phase === 'mid_adjust' ? (
          /* ===== Authentic Mid-Test Difficulty Re-adjustment Screen (After Q7) ===== */
          <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-300 bg-white shadow-lg">
            <div className="border-b border-slate-200 bg-[#F8FAFC] px-6 py-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F26522]">
                Mid-Test Self-Assessment (7번 문항 완료)
              </div>
              <h2 className="mt-1 text-lg font-extrabold text-slate-900">
                후반부 난이도 재조정 (Difficulty Adjustment)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                지금까지 1~7번 질문을 잘 마치셨습니다. 실제 오픽 시험과 동일하게, 남은 8~{totalQuestions}번
                질문의 난이도를 직접 선택하실 수 있습니다.
              </p>
            </div>

            <div className="space-y-3 p-6">
              {[
                {
                  id: 'easier' as const,
                  title: '더 쉬운 질문을 선택하겠습니다 (Easier)',
                  desc: `현재 Level ${initialLevel} → Level ${Math.max(1, initialLevel - 1)} 수준으로 하향 조정됩니다.`,
                },
                {
                  id: 'similar' as const,
                  title: '비슷한 난이도를 유지하겠습니다 (Similar · 추천)',
                  desc: `현재 Level ${initialLevel} 난이도를 그대로 유지합니다. (예: 5-5 유지)`,
                },
                {
                  id: 'harder' as const,
                  title: '더 어려운 질문을 선택하겠습니다 (Harder · AL 도전)',
                  desc: `현재 Level ${initialLevel} → Level ${Math.min(6, initialLevel + 1)} 수준으로 상향 조정됩니다. (예: 5-6 상향)`,
                },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-start gap-3.5 rounded-xl border-2 p-4 transition-all ${
                    midChoice === opt.id
                      ? 'border-[#F26522] bg-orange-50/60'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="midAdjust"
                    checked={midChoice === opt.id}
                    onChange={() => setMidChoice(opt.id)}
                    className="mt-1 accent-[#F26522]"
                  />
                  <div>
                    <div className="text-sm font-bold text-slate-900">{opt.title}</div>
                    <div className="mt-0.5 text-xs text-slate-500">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-4">
              <button
                type="button"
                onClick={handleConfirmMidAdjustment}
                className="inline-flex items-center gap-2 rounded-lg bg-[#F26522] px-7 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-orange-600 cursor-pointer"
              >
                Next (8번 문항 시작)
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          /* ===== Authentic Two-Column OPIc Test Window ===== */
          <div className="flex w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xl">
            {/* Subtle exam sub-header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#F4F6F9] px-5 py-2.5 text-xs">
              <span className="font-semibold text-slate-600">
                {phase === 'speaking'
                  ? '면접관의 질문을 주의 깊게 들으세요.'
                  : phase === 'recording'
                    ? '비프음 후 녹음이 진행 중입니다. 자연스럽게 답변해 주세요.'
                    : phase === 'idle'
                      ? '질문을 준비하고 있습니다...'
                      : '답변을 저장하고 있습니다...'}
              </span>
              <div className="flex items-center gap-2">
                {allowSubtitleAssist && (
                  <button
                    type="button"
                    onClick={() => setShowSubtitle((s) => !s)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    {showSubtitle ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {showSubtitle ? '자막 숨기기' : '질문 자막 보기 (연습)'}
                  </button>
                )}
                <span className="rounded bg-slate-200/80 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  {settings.sttEngine === 'openrouter' ? 'OpenRouter Audio STT' : 'Browser Web STT'}
                </span>
              </div>
            </div>

            <div className="grid gap-6 p-6 md:grid-cols-12">
              {/* LEFT COLUMN: Ava Video Frame + 5-sec 1x Replay + Volume */}
              <div className="flex flex-col justify-between space-y-4 md:col-span-5">
                <AvaAvatar
                  isSpeaking={phase === 'speaking'}
                  isListening={phase === 'recording'}
                  statusText={
                    phase === 'speaking'
                      ? 'Asking Question'
                      : phase === 'recording'
                        ? 'Listening...'
                        : phase === 'idle'
                          ? 'Preparing...'
                          : 'Saving...'
                  }
                />

                {/* Authentic Replay Box (5-sec window, 1-time only) */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!canReplay}
                      onClick={handleReplay}
                      className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-extrabold transition-all ${
                        canReplay
                          ? 'bg-[#2B333E] text-white shadow-sm hover:bg-slate-800 cursor-pointer'
                          : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <RotateCcw className="h-4 w-4" />
                      {replayUsed
                        ? 'Replay 사용 완료 (1/1)'
                        : canReplay
                          ? `Replay 다시 듣기 (${replayWindowSec}s)`
                          : phase === 'speaking' || phase === 'idle'
                            ? '질문 재생 중...'
                            : 'Replay 만료 (5초 초과)'}
                    </button>
                  </div>

                  {/* 5-second visual countdown bar */}
                  {!replayUsed && replayWindowSec > 0 && phase === 'recording' && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-[#F26522] transition-all duration-1000 ease-linear"
                        style={{ width: `${(replayWindowSec / 5) * 100}%` }}
                      />
                    </div>
                  )}

                  {/* Volume Control */}
                  <div className="flex items-center gap-2.5 pt-1">
                    <Volume2 className="h-4 w-4 shrink-0 text-slate-500" />
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={settings.ttsVolume}
                      onChange={(e) => onUpdateVolume(Number(e.target.value))}
                      className="w-full accent-[#F26522]"
                      aria-label="Volume"
                    />
                    <span className="w-9 text-right text-[11px] font-semibold text-slate-500">
                      {Math.round(settings.ttsVolume * 100)}%
                    </span>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Question Grid (1-15) + Recording Monitor */}
              <div className="flex flex-col justify-between space-y-5 md:col-span-7">
                {/* Classic OPIc Numbered Question Matrix */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-600">
                    <span>Question Progress</span>
                    <span className="text-slate-400">
                      완료 {completedNums.length} / {totalQuestions}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {questions.map((q, idx) => {
                      const isCurrent = idx === currentIdx
                      const isDone = completedNums.includes(q.number)
                      return (
                        <div
                          key={q.id}
                          className={`flex h-10 items-center justify-center rounded-md border text-sm font-extrabold transition-all ${
                            isCurrent
                              ? 'border-[#F26522] bg-[#F26522] text-white shadow-sm ring-2 ring-orange-200'
                              : isDone
                                ? 'border-slate-600 bg-slate-700 text-white'
                                : 'border-slate-300 bg-slate-50 text-slate-400'
                          }`}
                        >
                          {isDone ? (
                            <span className="flex items-center gap-0.5">
                              {q.number}
                              <Check className="h-3 w-3 text-emerald-300" />
                            </span>
                          ) : (
                            q.number
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Practice-mode Optional Subtitle Box (hidden by default in Authentic Mode!) */}
                {allowSubtitleAssist && showSubtitle && currentQuestion && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 text-xs leading-relaxed text-slate-800">
                    <div className="mb-1 text-[11px] font-bold text-blue-700">
                      질문 자막 (연습 보조 모드 · 실제 시험에서는 표시되지 않습니다)
                    </div>
                    <p className="font-medium">{currentQuestion.promptText}</p>
                    {currentQuestion.promptKoHint && (
                      <p className="mt-1 text-slate-500">{currentQuestion.promptKoHint}</p>
                    )}
                  </div>
                )}

                {/* Recording Status & Live LED VU Meter Panel */}
                <div
                  className={`rounded-xl border-2 p-4 transition-colors ${
                    phase === 'recording'
                      ? 'border-red-200 bg-red-50/40'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      {phase === 'recording' ? (
                        <>
                          <span className="relative flex h-3 w-3">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                            <span className="relative inline-flex h-3 w-3 rounded-full bg-red-600" />
                          </span>
                          <span className="text-sm font-extrabold tracking-wide text-red-700">
                            RECORDING (답변 녹음 중)
                          </span>
                        </>
                      ) : phase === 'speaking' || phase === 'idle' ? (
                        <>
                          <Volume2 className="h-4 w-4 animate-pulse text-[#F26522]" />
                          <span className="text-sm font-bold text-slate-700">
                            {phase === 'idle' ? 'PREPARING QUESTION...' : 'LISTENING TO QUESTION...'}
                          </span>
                        </>
                      ) : (
                        <span className="text-sm font-bold text-slate-600">답변 저장 중...</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 font-mono text-sm font-bold text-slate-800 shadow-2xs border border-slate-200">
                      {phase === 'recording' ? (
                        <Mic className="h-3.5 w-3.5 text-red-500" />
                      ) : (
                        <MicOff className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      <span>{formatClock(answerSec)}</span>
                    </div>
                  </div>

                  {/* 24-Segment OPIc-style LED Audio Level Bar */}
                  <div className="mt-4">
                    <div className="mb-1 flex justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <span>Mic Input</span>
                      <span>{phase === 'recording' ? 'Active' : 'Standby'}</span>
                    </div>
                    <div className="flex gap-1 rounded-md border border-slate-200 bg-white p-2">
                      {Array.from({ length: vuSegments }).map((_, i) => {
                        const threshold = ((i + 1) / vuSegments) * 100
                        const lit = phase === 'recording' && micLevel >= threshold
                        const segColor =
                          i >= 19
                            ? 'bg-red-500'
                            : i >= 14
                              ? 'bg-amber-400'
                              : 'bg-emerald-500'
                        return (
                          <div
                            key={i}
                            className={`h-5 flex-1 rounded-xs transition-colors duration-75 ${
                              lit ? segColor : 'bg-slate-200'
                            }`}
                          />
                        )
                      })}
                    </div>
                  </div>

                  {/* Emergency TTS stall recovery (only shown if speaking exceeds expected ceiling) */}
                  {phase === 'speaking' && stuckSpeakingRunId === speakingRunId && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <span>질문 음성이 멈추거나 무음 상태인가요? 다시 재생하거나 바로 답변 녹음을 시작할 수 있습니다.</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleRetrySpeaking}
                          className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                        >
                          음성 다시 재생
                        </button>
                        <button
                          type="button"
                          onClick={handleForceStartRecording}
                          className="rounded-md bg-[#F26522] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-orange-600 cursor-pointer"
                        >
                          바로 녹음 시작
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TTS error notice (non-blocking) */}
                  {ttsNotice && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{ttsNotice}</span>
                      </div>
                      <button
                        type="button"
                        onClick={requestOpenLogViewer}
                        className="shrink-0 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                      >
                        로그 보기
                      </button>
                    </div>
                  )}

                  {/* Fallback text input ONLY if mic failed */}
                  {micError && (
                    <div className="mt-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{micError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={requestOpenLogViewer}
                          className="shrink-0 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                        >
                          로그 복사
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={manualFallbackText}
                        onChange={(e) => setManualFallbackText(e.target.value)}
                        placeholder="마이크를 사용할 수 없는 환경이라면 여기에 영어 답변을 직접 입력하고 Next를 누르세요..."
                        className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs focus:border-[#F26522] focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ===== Bottom Authentic OPIc Navigation Footer ===== */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-[#F4F6F9] px-6 py-4">
              <p className="text-xs text-slate-600">
                {phase === 'speaking' || phase === 'idle'
                  ? '질문이 끝날 때까지 기다려 주세요. 종료 직후 비프음과 함께 녹음이 시작됩니다.'
                  : isLastQuestion
                    ? '마지막 문항입니다. 답변을 마친 후 Finish Test 버튼을 눌러 채점을 시작하세요.'
                    : '답변을 마치셨으면 오른쪽 Next 버튼을 클릭하여 다음 질문으로 이동하세요.'}
              </p>

              <button
                type="button"
                disabled={phase === 'speaking' || phase === 'idle' || phase === 'saving'}
                onClick={handleNextOrFinish}
                className="inline-flex min-w-[140px] items-center justify-center gap-2 rounded-lg bg-[#F26522] px-6 py-3 text-sm font-extrabold text-white shadow-md transition-all hover:bg-orange-600 disabled:cursor-not-allowed disabled:bg-slate-300 cursor-pointer"
              >
                {phase === 'saving' ? (
                  '저장 중...'
                ) : isLastQuestion ? (
                  'Finish Test (시험 종료)'
                ) : (
                  <>
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Exit Confirmation Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-slate-900">
              모의시험을 중단하시겠습니까?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              지금 종료하면 현재 진행 중인 모의시험 기록이 저장되지 않고 시험 대기 화면으로 돌아갑니다.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                계속 응시하기
              </button>
              <button
                type="button"
                onClick={async () => {
                  ttsService.stop()
                  await stopActiveRecordingSilently()
                  onAbortExam()
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
              >
                시험 중단
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export type { RecordedAnswer }
