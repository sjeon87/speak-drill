import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  ChevronRight,
  Flame,
  Loader2,
  Mic,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react'
import { CURATED_GRAMMAR_DRILLS, GRAMMAR_CHEAT_SHEETS } from '../../data/grammarBank'
import { VoiceRecorder } from '../../services/audioRecorder'
import { logger, requestOpenLogViewer } from '../../services/logger'
import { openRouterChatJson, transcribeAudioViaOpenRouter } from '../../services/openrouter'
import {
  buildAiGrammarDrillGeneratorMessages,
  buildGrammarCheckMessages,
} from '../../services/opicPrompts'
import { ttsService } from '../../services/tts'
import { BrowserSpeechStt } from '../../services/webSpeechStt'
import type {
  AppSettings,
  GrammarCategory,
  GrammarDrillItem,
  GrammarDrillMode,
  GrammarEvaluationResult,
  GrammarProgressMap,
  MockExamSession,
} from '../../types'
import { GRAMMAR_CATEGORIES, GRAMMAR_CATEGORY_LIST } from '../../types'

interface GrammarTrainerProps {
  settings: AppSettings
  progress: GrammarProgressMap
  examHistory: MockExamSession[]
  initialCategory?: GrammarCategory
  onRecordAttempt: (category: GrammarCategory, isCorrect: boolean) => void
  onGoToSettings: () => void
  onGoToExam: () => void
}

function normalizeForLocalCompare(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function evaluateLocally(userText: string, expected: string, errorHighlight?: string): GrammarEvaluationResult {
  const normUser = normalizeForLocalCompare(userText)
  const normExp = normalizeForLocalCompare(expected)

  if (!normUser) {
    return {
      isCorrect: false,
      score: 0,
      userAnswer: userText,
      targetHit: false,
      correctedEn: expected,
      feedbackKo: '답변이 비어 있습니다. 영어로 말하거나 입력해 주세요.',
      detectedErrors: [],
    }
  }

  // Simple token overlap + mistake-absence check for offline fallback
  const expWords = normExp.split(' ')
  const userSet = new Set(normUser.split(' '))
  const matched = expWords.filter((w) => userSet.has(w)).length
  const overlap = Math.round((matched / Math.max(1, expWords.length)) * 100)
  const stillHasBadPhrase =
    errorHighlight &&
    normalizeForLocalCompare(errorHighlight).length > 2 &&
    normUser.includes(normalizeForLocalCompare(errorHighlight))

  const isExact = normUser === normExp
  const isCorrect = !stillHasBadPhrase && (isExact || overlap >= 85)

  return {
    isCorrect,
    score: stillHasBadPhrase ? Math.min(45, overlap) : overlap,
    userAnswer: userText,
    targetHit: isCorrect,
    correctedEn: expected,
    feedbackKo: isCorrect
      ? '핵심 문법 표현이 정확하게 일치합니다! (참고: OpenRouter 키를 설정하면 다양한 의역과 세밀한 문법 피드백까지 AI가 정밀 판정합니다.)'
      : stillHasBadPhrase
        ? `아직 오류 표현("${errorHighlight}")이 남아 있습니다. 모범 문장과 비교해 다시 소리 내어 말해 보세요.`
        : '모범 문장과 일부 차이가 있습니다. 핵심 시제·관사·전치사·명사 형태를 확인해 보세요.',
    detectedErrors: [],
  }
}

export const GrammarTrainer: React.FC<GrammarTrainerProps> = ({
  settings,
  progress,
  examHistory,
  initialCategory,
  onRecordAttempt,
  onGoToSettings,
  onGoToExam,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<GrammarCategory | 'all'>(
    initialCategory ?? 'tense',
  )
  const [mode, setMode] = useState<GrammarDrillMode>('spoken_translate')
  const [showCheatSheet, setShowCheatSheet] = useState(false)
  const [customDrills, setCustomDrills] = useState<GrammarDrillItem[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)

  // Quick Quiz state
  const [selectedOption, setSelectedOption] = useState<number | null>(null)

  // Spoken / Typed Answer state
  const [userInput, setUserInput] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [micLevel, setMicLevel] = useState(0)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [isEvaluating, setIsEvaluating] = useState(false)
  const [evalResult, setEvalResult] = useState<GrammarEvaluationResult | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)

  // AI Drill Generation state
  const [isGeneratingDrills, setIsGeneratingDrills] = useState(false)

  const recorderRef = useRef<VoiceRecorder | null>(null)
  const browserSttRef = useRef<BrowserSpeechStt | null>(null)

  useEffect(() => {
    return () => {
      ttsService.stop()
      recorderRef.current?.cancel().catch(() => {})
      browserSttRef.current?.stop()
    }
  }, [])

  // Build personalized drills directly from user's Mock Exam grammar errors!
  const examMistakeDrills = useMemo<GrammarDrillItem[]>(() => {
    const list: GrammarDrillItem[] = []
    for (const exam of examHistory) {
      for (const ev of exam.questionEvaluations ?? []) {
        for (let idx = 0; idx < ev.grammarErrors.length; idx++) {
          const err = ev.grammarErrors[idx]
          list.push({
            id: `exam_err_${exam.id}_${ev.questionId}_${idx}`,
            category: err.category,
            subRuleKo: err.ruleTag || `${GRAMMAR_CATEGORIES[err.category].labelKo} 실전 오답 복습`,
            difficulty: 'IH',
            opicContextKo: `내 모의시험 Q${ev.questionNumber} (${ev.topicLabelKo})`,
            quizPromptEn: `Choose the corrected form for: "${err.original}"`,
            quizOptions: [err.corrected, err.original],
            correctOptionIndex: 0,
            koreanPrompt: `내 모의시험 오답 교정: "${err.original}" 부분을 자연스럽게 고쳐 말해보세요.`,
            targetAnswerEn: err.corrected,
            brokenSentenceEn: err.original,
            repairedSentenceEn: err.corrected,
            errorHighlight: err.original,
            explanationKo: err.explanationKo,
            keyTipKo: `실제 내 발화에서 틀린 표현: "${err.original}" → "${err.corrected}"`,
            fromExamId: exam.id,
          })
        }
      }
    }
    return list
  }, [examHistory])

  const activeDeck = useMemo<GrammarDrillItem[]>(() => {
    const source =
      mode === 'my_mistakes'
        ? examMistakeDrills
        : [...customDrills, ...CURATED_GRAMMAR_DRILLS]

    if (selectedCategory === 'all') return source
    return source.filter((item) => item.category === selectedCategory)
  }, [mode, examMistakeDrills, customDrills, selectedCategory])

  const currentItem = activeDeck[currentIndex % Math.max(1, activeDeck.length)] ?? null

  const resetItemState = () => {
    setSelectedOption(null)
    setUserInput('')
    setEvalResult(null)
    setStatusError(null)
    ttsService.stop()
  }

  const handleSelectCategory = (cat: GrammarCategory | 'all') => {
    setSelectedCategory(cat)
    setCurrentIndex(0)
    resetItemState()
  }

  const handleSelectMode = (nextMode: GrammarDrillMode) => {
    setMode(nextMode)
    setCurrentIndex(0)
    resetItemState()
  }

  const handleNextItem = () => {
    setCurrentIndex((prev) => (prev + 1) % Math.max(1, activeDeck.length))
    resetItemState()
  }

  const speakText = (text: string) => {
    ttsService.speak(text, {
      voiceName: settings.ttsVoiceName,
      rate: settings.ttsRate,
      pitch: settings.ttsPitch,
      volume: settings.ttsVolume,
    })
  }

  // Handle Quick Quiz click
  const handlePickQuizOption = (idx: number) => {
    if (!currentItem || selectedOption !== null) return
    setSelectedOption(idx)
    const isCorrect = idx === currentItem.correctOptionIndex
    onRecordAttempt(currentItem.category, isCorrect)
    // Auto-speak complete right sentence for ear + mouth reinforcement
    speakText(currentItem.targetAnswerEn)
  }

  // Handle Mic Toggle for Spoken Drill
  const handleToggleMic = async () => {
    if (!currentItem) return
    setStatusError(null)

    if (isRecording) {
      setIsRecording(false)
      setIsTranscribing(true)
      const browserText = browserSttRef.current?.stop() ?? ''
      browserSttRef.current = null
      try {
        const rec = await recorderRef.current?.stop()
        recorderRef.current = null
        setMicLevel(0)

        let transcript = browserText
        if (settings.sttEngine === 'openrouter' && settings.openRouterApiKey.trim() && rec?.base64Wav) {
          transcript = await transcribeAudioViaOpenRouter({
            apiKey: settings.openRouterApiKey,
            sttModel: settings.sttModel,
            base64Wav: rec.base64Wav,
            contextHint: currentItem.opicContextKo,
          })
        } else if (settings.sttEngine === 'openrouter' && !settings.openRouterApiKey.trim()) {
          setStatusError(
            'OpenRouter 키가 없어 음성 전사를 건너뛰었습니다. 설정에서 키를 입력하거나 STT 엔진을 브라우저 Web Speech로 변경하세요.',
          )
        }

        if (transcript) {
          setUserInput(transcript)
          await evaluateSpokenAnswer(transcript)
        } else if (settings.openRouterApiKey.trim() || settings.sttEngine === 'browser') {
          setStatusError('음성이 인식되지 않았습니다. 조금 더 크게 영어로 말씀해 보시거나 직접 입력해 주세요.')
        }
      } catch (err) {
        logger.error('Grammar', '문법 드릴 음성 전사 실패', err)
        setStatusError(err instanceof Error ? err.message : '음성 전사 중 오류가 발생했습니다.')
      } finally {
        setIsTranscribing(false)
      }
      return
    }

    try {
      ttsService.stop()
      setEvalResult(null)
      const rec = new VoiceRecorder()
      recorderRef.current = rec
      await rec.start((lvl) => setMicLevel(lvl))
      if (settings.sttEngine === 'browser') {
        const stt = new BrowserSpeechStt()
        browserSttRef.current = stt
        stt.start((live) => setUserInput(live), 'en-US')
      }
      setIsRecording(true)
    } catch (err) {
      logger.error('Grammar', '문법 드릴 마이크 접근 실패', err)
      setStatusError(
        err instanceof Error ? `마이크 권한 오류: ${err.message}` : '마이크를 사용할 수 없습니다.',
      )
    }
  }

  const evaluateSpokenAnswer = async (textOverride?: string) => {
    if (!currentItem) return
    const answerText = (textOverride ?? userInput).trim()
    if (!answerText) return

    setStatusError(null)
    setIsEvaluating(true)

    const isRepair = mode === 'error_repair' || mode === 'my_mistakes'
    const expected = isRepair ? currentItem.repairedSentenceEn : currentItem.targetAnswerEn
    const promptShown = isRepair ? currentItem.brokenSentenceEn : currentItem.koreanPrompt

    try {
      let result: GrammarEvaluationResult
      if (settings.openRouterApiKey.trim()) {
        const messages = buildGrammarCheckMessages({
          category: currentItem.category,
          mode: isRepair ? 'error_repair' : 'spoken_translate',
          promptShown,
          expectedEn: expected,
          userSpokenText: answerText,
          subRuleKo: currentItem.subRuleKo,
        })

        const aiRes = await openRouterChatJson<Omit<GrammarEvaluationResult, 'userAnswer'>>({
          apiKey: settings.openRouterApiKey,
          model: settings.llmModel,
          messages,
          temperature: 0.15,
          maxTokens: 2500,
          reasoningEffort: 'low',
        })
        result = {
          ...aiRes,
          userAnswer: answerText,
          detectedErrors: aiRes.detectedErrors ?? [],
        }
      } else {
        result = evaluateLocally(answerText, expected, isRepair ? currentItem.errorHighlight : undefined)
      }

      setEvalResult(result)
      onRecordAttempt(currentItem.category, result.isCorrect && result.targetHit)
    } catch (err) {
      logger.error('Grammar', 'AI 문법 채점 실패 — 로컬 평가로 대체', err)
      setStatusError(err instanceof Error ? err.message : 'AI 문법 채점 중 오류가 발생했습니다.')
      const fallback = evaluateLocally(answerText, expected, isRepair ? currentItem.errorHighlight : undefined)
      setEvalResult(fallback)
    } finally {
      setIsEvaluating(false)
    }
  }

  const handleGenerateMoreAiDrills = async () => {
    if (!settings.openRouterApiKey.trim()) {
      setStatusError('AI 무한 드릴 생성을 위해 [설정]에서 OpenRouter BYOK 키를 입력해 주세요.')
      return
    }
    const targetCat: GrammarCategory =
      selectedCategory === 'all' ? 'tense' : selectedCategory
    setIsGeneratingDrills(true)
    setStatusError(null)

    try {
      const recentMistakesNote = examMistakeDrills
        .filter((d) => d.category === targetCat)
        .slice(0, 4)
        .map((d) => `"${d.brokenSentenceEn}" -> "${d.repairedSentenceEn}"`)
        .join('; ')

      const messages = buildAiGrammarDrillGeneratorMessages({
        category: targetCat,
        count: 5,
        difficulty: settings.targetGrade === 'AL' ? 'AL' : settings.targetGrade === 'IH' ? 'IH' : 'IM',
        focusWeaknessNote: recentMistakesNote || undefined,
      })

      const res = await openRouterChatJson<{
        items: Array<Omit<GrammarDrillItem, 'id' | 'category' | 'difficulty'>>
      }>({
        apiKey: settings.openRouterApiKey,
        model: settings.llmModel,
        messages,
        temperature: 0.6,
        maxTokens: 8192,
        reasoningEffort: 'low',
      })

      const generated: GrammarDrillItem[] = (res.items ?? []).map((it, i) => ({
        ...it,
        id: `ai_${targetCat}_${Date.now()}_${i}`,
        category: targetCat,
        difficulty: settings.targetGrade === 'AL' ? 'AL' : settings.targetGrade === 'IH' ? 'IH' : 'IM',
      }))

      if (generated.length > 0) {
        setCustomDrills((prev) => [...generated, ...prev])
        setCurrentIndex(0)
        resetItemState()
      }
    } catch (err) {
      logger.error('Grammar', `AI 드릴 생성 실패 (${targetCat})`, err)
      setStatusError(err instanceof Error ? err.message : 'AI 드릴 생성 실패')
    } finally {
      setIsGeneratingDrills(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            5대 취약 문법 집중 훈련
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            한국인 오픽 응시자가 IH·AL 문턱에서 가장 많이 감점되는{' '}
            <strong>시제 · 관사 · 전치사 · 가산/불가산명사 · 단수/복수</strong>를 입으로 직접 말하며 교정합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCheatSheet((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
              showCheatSheet
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" />
            {showCheatSheet ? '핵심 공식 닫기' : '오픽 문법 치트시트'}
          </button>

          <button
            type="button"
            disabled={isGeneratingDrills}
            onClick={handleGenerateMoreAiDrills}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:bg-slate-400 cursor-pointer"
          >
            {isGeneratingDrills ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-orange-400" />
            )}
            AI 맞춤 문제 +5 생성
          </button>
        </div>
      </div>

      {/* ===== 5-Category Mastery Selector Cards ===== */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => handleSelectCategory('all')}
          className={`flex flex-col justify-between rounded-2xl border-2 p-3.5 text-left transition-all cursor-pointer ${
            selectedCategory === 'all'
              ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-extrabold">전체 혼합</span>
          <div className="mt-2">
            <div className="text-lg font-black">5대 영역</div>
            <div
              className={`text-[11px] ${
                selectedCategory === 'all' ? 'text-slate-300' : 'text-slate-400'
              }`}
            >
              랜덤 실전 집중
            </div>
          </div>
        </button>

        {GRAMMAR_CATEGORY_LIST.map((cat) => {
          const meta = GRAMMAR_CATEGORIES[cat]
          const stat = progress[cat]
          const acc = stat.attempts > 0 ? Math.round((stat.correct / stat.attempts) * 100) : null
          const active = selectedCategory === cat

          return (
            <button
              key={cat}
              type="button"
              onClick={() => handleSelectCategory(cat)}
              className={`flex flex-col justify-between rounded-2xl border-2 p-3.5 text-left transition-all cursor-pointer ${
                active
                  ? `${meta.borderClass} ${meta.bgClass} shadow-xs ring-1 ring-inset`
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: meta.color }}
                />
                {stat.streak >= 2 && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-orange-600">
                    <Flame className="h-3 w-3" /> {stat.streak}
                  </span>
                )}
              </div>
              <div className="mt-2">
                <div className="text-sm font-extrabold text-slate-900">{meta.labelKo}</div>
                <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                  <span>{acc !== null ? `정답률 ${acc}%` : '미훈련'}</span>
                  <span>{stat.attempts}회</span>
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {/* ===== Optional Grammar Cheat Sheet ===== */}
      {showCheatSheet && (
        <section className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">
              {selectedCategory === 'all'
                ? '시제 핵심 치트시트 (카테고리를 선택하면 해당 공식이 표시됩니다)'
                : `${GRAMMAR_CATEGORIES[selectedCategory].labelKo} (${GRAMMAR_CATEGORIES[selectedCategory].labelEn}) 오픽 필수 공식`}
            </h3>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {GRAMMAR_CHEAT_SHEETS[selectedCategory === 'all' ? 'tense' : selectedCategory].map(
              (rule, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-slate-900">{rule.title}</span>
                    <button
                      type="button"
                      onClick={() => speakText(rule.right)}
                      className="rounded-md bg-white p-1.5 text-slate-500 border border-slate-200 hover:text-orange-600 cursor-pointer"
                      title="정확한 문장 듣기"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="rounded bg-rose-50 px-2 py-1 text-rose-700 line-through">
                    ✗ {rule.wrong}
                  </div>
                  <div className="rounded bg-emerald-50 px-2 py-1 font-semibold text-emerald-800">
                    ✓ {rule.right}
                  </div>
                  <p className="leading-relaxed text-slate-600">{rule.tipKo}</p>
                </div>
              ),
            )}
          </div>
        </section>
      )}

      {/* ===== 4 Training Mode Tabs ===== */}
      <div className="flex flex-wrap gap-2">
        {[
          {
            id: 'spoken_translate' as const,
            label: '한→영 스피킹 드릴',
            desc: '한국어 제시문을 영어로 바로 말하기',
          },
          {
            id: 'error_repair' as const,
            label: '오류 교정 스피킹',
            desc: '틀린 문법 문장을 정확히 고쳐 말하기',
          },
          {
            id: 'quick_quiz' as const,
            label: '초스피드 반사 퀴즈',
            desc: '4지선다 빈칸 + 자동 TTS 리스닝',
          },
          {
            id: 'my_mistakes' as const,
            label: `내 모의시험 오답 (${examMistakeDrills.length})`,
            desc: '실제 내 발화 오류만 집중 복습',
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleSelectMode(tab.id)}
            className={`rounded-xl border px-4 py-2.5 text-left transition-all cursor-pointer ${
              mode === tab.id
                ? 'border-[#F26522] bg-orange-50 text-orange-900 shadow-2xs'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <div className="text-xs font-extrabold">{tab.label}</div>
            <div className="text-[11px] text-slate-500">{tab.desc}</div>
          </button>
        ))}
      </div>

      {statusError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{statusError}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {!settings.openRouterApiKey.trim() && (
              <button
                type="button"
                onClick={onGoToSettings}
                className="rounded-lg bg-amber-600 px-3 py-1 font-bold text-white cursor-pointer"
              >
                설정 열기
              </button>
            )}
            <button
              type="button"
              onClick={requestOpenLogViewer}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              로그 보기
            </button>
          </div>
        </div>
      )}

      {/* ===== Active Drill Arena ===== */}
      {!currentItem ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <Sparkles className="h-9 w-9 text-slate-300" />
          <h3 className="mt-3 text-base font-bold text-slate-700">
            {mode === 'my_mistakes'
              ? '아직 수집된 모의시험 문법 오답이 없습니다.'
              : '해당 조건의 문항이 없습니다.'}
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            {mode === 'my_mistakes'
              ? '실전/미니 모의시험을 1회 응시하고 AI 채점을 완료하면, 본인이 실제로 틀린 시제·관사·전치사·명사 오류가 이곳에 자동 등록됩니다.'
              : '다른 카테고리를 선택하거나 상단의 [AI 맞춤 문제 +5 생성]을 눌러 보세요.'}
          </p>
          {mode === 'my_mistakes' && (
            <button
              type="button"
              onClick={onGoToExam}
              className="mt-4 rounded-xl bg-[#F26522] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-orange-600 cursor-pointer"
            >
              미니 모의시험 응시하러 가기
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          {/* Drill Card Top Meta */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${
                  GRAMMAR_CATEGORIES[currentItem.category].badgeClass
                }`}
              >
                {GRAMMAR_CATEGORIES[currentItem.category].labelKo}
              </span>
              <span className="text-xs font-bold text-slate-800">{currentItem.subRuleKo}</span>
              <span className="rounded bg-slate-200/70 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {currentItem.opicContextKo}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
              <span>
                문항 {(currentIndex % activeDeck.length) + 1} / {activeDeck.length}
              </span>
              <button
                type="button"
                onClick={handleNextItem}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                건너뛰기 <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-6 p-6">
            {/* ===== MODE 3: QUICK REFLEX QUIZ ===== */}
            {mode === 'quick_quiz' ? (
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 text-center">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    빈칸에 들어갈 정확한 문법 형태를 선택하세요
                  </div>
                  <p className="mt-3 text-xl font-extrabold leading-relaxed text-slate-900">
                    {currentItem.quizPromptEn}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">해석: {currentItem.koreanPrompt}</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {currentItem.quizOptions.map((opt, idx) => {
                    const isPicked = selectedOption === idx
                    const isRight = idx === currentItem.correctOptionIndex
                    let style = 'border-slate-200 bg-white text-slate-800 hover:border-[#F26522] hover:bg-orange-50/40'
                    if (selectedOption !== null) {
                      if (isRight) {
                        style = 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200'
                      } else if (isPicked) {
                        style = 'border-rose-400 bg-rose-50 text-rose-900'
                      } else {
                        style = 'border-slate-200 bg-slate-50 text-slate-400'
                      }
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={selectedOption !== null}
                        onClick={() => handlePickQuizOption(idx)}
                        className={`flex items-center justify-between rounded-xl border-2 px-4 py-3.5 text-left text-sm font-bold transition-all cursor-pointer disabled:cursor-default ${style}`}
                      >
                        <span>
                          <span className="mr-2 text-xs opacity-60">{idx + 1}.</span>
                          {opt}
                        </span>
                        {selectedOption !== null && isRight && (
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        )}
                        {selectedOption !== null && isPicked && !isRight && (
                          <XCircle className="h-5 w-5 text-rose-500" />
                        )}
                      </button>
                    )
                  })}
                </div>

                {selectedOption !== null && (
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-sm font-extrabold ${
                          selectedOption === currentItem.correctOptionIndex
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {selectedOption === currentItem.correctOptionIndex
                          ? '정답입니다! 소리 내어 한 번 따라 읽어보세요.'
                          : '오답입니다. 정확한 문장 구조를 입에 붙여보세요.'}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakText(currentItem.targetAnswerEn)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2B333E] px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" /> 완성 문장 다시 듣기
                      </button>
                    </div>
                    <p className="rounded-xl bg-white p-3.5 text-sm font-bold text-slate-900 border border-slate-200">
                      {currentItem.targetAnswerEn}
                    </p>
                    <p className="text-xs leading-relaxed text-slate-700">
                      {currentItem.explanationKo}
                    </p>
                    <div className="rounded-lg bg-orange-50 px-3 py-2 text-xs font-bold text-orange-800">
                      💡 암기 팁: {currentItem.keyTipKo}
                    </div>
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={handleNextItem}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F26522] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-orange-600 cursor-pointer"
                      >
                        다음 문제 <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* ===== MODE 1 / 2 / 4: SPOKEN TRANSLATE & ERROR REPAIR ===== */
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6">
                  {mode === 'spoken_translate' ? (
                    <>
                      <div className="text-xs font-bold text-[#F26522]">
                        한국어 문장을 영어로 소리 내어 말해보세요 (핵심: {GRAMMAR_CATEGORIES[currentItem.category].labelKo})
                      </div>
                      <p className="mt-2.5 text-xl font-extrabold leading-relaxed text-slate-900">
                        "{currentItem.koreanPrompt}"
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="text-xs font-bold text-rose-600">
                        아래 문장의 {GRAMMAR_CATEGORIES[currentItem.category].labelKo} 오류를 찾아 정확하게 고쳐 말해보세요
                      </div>
                      <p className="mt-2.5 text-xl font-extrabold leading-relaxed text-slate-900">
                        "{currentItem.brokenSentenceEn}"
                      </p>
                      <p className="mt-2 text-xs text-slate-500">의도한 뜻: {currentItem.koreanPrompt}</p>
                    </>
                  )}
                </div>

                {/* Mic Speaking + Text Fallback Control */}
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={isTranscribing || isEvaluating}
                      onClick={handleToggleMic}
                      className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold text-white shadow-sm transition-colors cursor-pointer ${
                        isRecording
                          ? 'bg-red-600 hover:bg-red-700'
                          : 'bg-[#F26522] hover:bg-orange-600'
                      }`}
                    >
                      {isTranscribing ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> STT 전사 중...
                        </>
                      ) : isRecording ? (
                        <>
                          <Square className="h-4 w-4 fill-current" /> 말하기 완료 (자동 채점)
                        </>
                      ) : (
                        <>
                          <Mic className="h-4 w-4" /> 마이크로 말하기
                        </>
                      )}
                    </button>

                    {isRecording && (
                      <div className="flex flex-1 items-center gap-2">
                        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full bg-emerald-500 transition-all duration-75"
                            style={{ width: `${Math.max(6, micLevel)}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-red-600">듣고 있습니다...</span>
                      </div>
                    )}
                  </div>

                  {/* Direct text input / edit before submit */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={userInput}
                      onChange={(e) => setUserInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !isEvaluating) evaluateSpokenAnswer()
                      }}
                      placeholder="마이크로 말하면 자동 입력됩니다. 직접 영어로 타이핑해서 제출할 수도 있습니다..."
                      className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#F26522] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isEvaluating || !userInput.trim()}
                      onClick={() => evaluateSpokenAnswer()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:bg-slate-300 cursor-pointer"
                    >
                      {isEvaluating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      채점
                    </button>
                  </div>
                </div>

                {/* Evaluation Result Panel */}
                {evalResult && (
                  <div
                    className={`space-y-4 rounded-2xl border-2 p-5 ${
                      evalResult.isCorrect && evalResult.targetHit
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : 'border-rose-200 bg-rose-50/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {evalResult.isCorrect && evalResult.targetHit ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        ) : (
                          <XCircle className="h-5 w-5 text-rose-600" />
                        )}
                        <span
                          className={`text-sm font-extrabold ${
                            evalResult.isCorrect && evalResult.targetHit
                              ? 'text-emerald-800'
                              : 'text-rose-800'
                          }`}
                        >
                          {evalResult.isCorrect && evalResult.targetHit
                            ? `정확합니다! (${evalResult.score}점)`
                            : `목표 문법(${GRAMMAR_CATEGORIES[currentItem.category].labelKo})을 다시 체크해 보세요 (${evalResult.score}점)`}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            speakText(
                              mode === 'error_repair' || mode === 'my_mistakes'
                                ? currentItem.repairedSentenceEn
                                : evalResult.correctedEn || currentItem.targetAnswerEn,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2B333E] px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <Volume2 className="h-3.5 w-3.5" /> 원어민 발음 듣기
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEvalResult(null)
                            setUserInput('')
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> 다시 말하기
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                        <div className="font-bold text-slate-400">내 답변</div>
                        <p className="mt-1 text-sm font-medium text-slate-800">
                          {evalResult.userAnswer}
                        </p>
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-white p-3.5 text-xs">
                        <div className="font-bold text-emerald-700">추천 교정 문장</div>
                        <p className="mt-1 text-sm font-bold text-slate-900">
                          {evalResult.correctedEn || currentItem.targetAnswerEn}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-700">{evalResult.feedbackKo}</p>

                    {evalResult.detectedErrors.length > 0 && (
                      <div className="space-y-1.5">
                        {evalResult.detectedErrors.map((e, i) => {
                          const meta = GRAMMAR_CATEGORIES[e.category] ?? GRAMMAR_CATEGORIES.tense
                          return (
                            <div
                              key={i}
                              className={`rounded-lg border px-3 py-2 text-xs ${meta.bgClass} ${meta.borderClass}`}
                            >
                              <span
                                className={`mr-2 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${meta.badgeClass}`}
                              >
                                {meta.labelKo}
                              </span>
                              <span className="text-rose-700 line-through">{e.original}</span> →{' '}
                              <strong className="text-emerald-800">{e.corrected}</strong>
                              <span className="ml-2 text-slate-600">({e.explanationKo})</span>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    <div className="rounded-xl bg-white/80 p-3 text-xs text-slate-600 border border-slate-200/70">
                      <div>
                        <strong className="text-slate-800">핵심 해설:</strong> {currentItem.explanationKo}
                      </div>
                      <div className="mt-1 font-bold text-orange-700">
                        💡 {currentItem.keyTipKo}
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleNextItem}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F26522] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-orange-600 cursor-pointer"
                      >
                        다음 문항 <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
