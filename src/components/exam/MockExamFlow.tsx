import React, { useState } from 'react'
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  Clock,
  FileAudio,
  Loader2,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { assembleExamQuestions, buildSecondHalfQuestions } from '../../data/opicQuestions'
import { PRESET_SURVEYS } from '../../data/opicSurvey'
import { blobToBase64 } from '../../services/audioRecorder'
import { logger, requestOpenLogViewer } from '../../services/logger'
import { openRouterChatJson, transcribeAudioViaOpenRouter } from '../../services/openrouter'
import { buildExamGradingMessages } from '../../services/opicPrompts'
import {
  deleteExamSession,
  loadAudioBlob,
  loadLastSurvey,
  saveExamSession,
  saveLastSurvey,
} from '../../services/storage'
import type {
  AppSettings,
  BackgroundSurveyData,
  ExamQuestion,
  ExamRubricScores,
  GrammarCategory,
  GrammarErrorItem,
  MockExamSession,
  OpicGrade,
  OpicScript,
  QuestionEvaluation,
  RecordedAnswer,
  WeaknessInsight,
} from '../../types'
import { GRAMMAR_CATEGORY_LIST } from '../../types'
import { GradeBadge } from '../common/Charts'
import { BackgroundSurvey } from './BackgroundSurvey'
import { EquipmentCheck } from './EquipmentCheck'
import { ExamReport } from './ExamReport'
import { ExamRoom, type RawExamAnswer } from './ExamRoom'
import { SelfAssessment } from './SelfAssessment'

interface MockExamFlowProps {
  settings: AppSettings
  examHistory: MockExamSession[]
  selectedReportId: string | null
  onSelectReportId: (id: string | null) => void
  onExamsChanged: () => Promise<void>
  onUpdateVolume: (vol: number) => void
  onGoToSettings: () => void
  onGoToGrammar: (category?: GrammarCategory) => void
  onGoToScript: (topicLabelKo?: string, questionPrompt?: string) => void
  onSaveScript: (script: OpicScript) => void
}

type ExamStage = 'hub' | 'survey' | 'level' | 'check' | 'testing' | 'grading' | 'report'

interface GradingAiResponse {
  predictedGrade: OpicGrade
  gradeConfidence: string
  overallScore: number
  rubricScores: ExamRubricScores
  executiveSummaryKo: string
  weaknesses: WeaknessInsight[]
  questionEvaluations: Array<{
    questionNumber: number
    questionId: string
    score: number
    taskFulfillment: string
    strengthsKo: string[]
    grammarErrors: GrammarErrorItem[]
    vocabularyFeedbackKo: string
    upgradedAnswer: string
    upgradedAnswerKo?: string
  }>
}

function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0
}

export const MockExamFlow: React.FC<MockExamFlowProps> = ({
  settings,
  examHistory,
  selectedReportId,
  onSelectReportId,
  onExamsChanged,
  onUpdateVolume,
  onGoToSettings,
  onGoToGrammar,
  onGoToScript,
  onSaveScript,
}) => {
  const [stage, setStage] = useState<ExamStage>(selectedReportId ? 'report' : 'hub')
  const [examMode, setExamMode] = useState<'full' | 'mini'>('full')
  const [allowSubtitleAssist, setAllowSubtitleAssist] = useState(false)
  const [survey, setSurvey] = useState<BackgroundSurveyData>(
    () => loadLastSurvey() ?? structuredClone(PRESET_SURVEYS.office.data),
  )
  const [initialLevel, setInitialLevel] = useState(5)
  const [adjustedLevel, setAdjustedLevel] = useState<number | undefined>(undefined)
  const [activeExamId, setActiveExamId] = useState('')
  const [activeQuestions, setActiveQuestions] = useState<ExamQuestion[]>([])
  const [gradingStatusText, setGradingStatusText] = useState('')
  const [gradingProgressPct, setGradingProgressPct] = useState(0)
  const [gradingError, setGradingError] = useState<string | null>(null)
  const [currentReport, setCurrentReport] = useState<MockExamSession | null>(() =>
    selectedReportId ? examHistory.find((e) => e.id === selectedReportId) ?? null : null,
  )

  const resolvedReport =
    selectedReportId
      ? examHistory.find((e) => e.id === selectedReportId) ?? currentReport
      : currentReport
  const effectiveStage: ExamStage =
    selectedReportId && resolvedReport && stage === 'hub' ? 'report' : stage

  const handleStartSetup = (mode: 'full' | 'mini') => {
    setExamMode(mode)
    setAdjustedLevel(undefined)
    setStage('survey')
  }

  const handleStartTesting = () => {
    saveLastSurvey(survey)
    const id = `exam_${Date.now()}`
    const assembled = assembleExamQuestions({
      survey,
      level: initialLevel,
      mode: examMode,
    })
    logger.info('Exam', `모의시험 시작 (${examMode}, Lv.${initialLevel}, ${assembled.length}문항)`, {
      examId: id,
      sttEngine: settings.sttEngine,
    })
    setActiveExamId(id)
    setActiveQuestions(assembled)
    setStage('testing')
  }

  const handleMidTestAdjust = (choice: 'easier' | 'similar' | 'harder') => {
    const nextLevel =
      choice === 'easier'
        ? Math.max(1, initialLevel - 1)
        : choice === 'harder'
          ? Math.min(6, initialLevel + 1)
          : initialLevel
    setAdjustedLevel(nextLevel)
    setActiveQuestions((prev) => {
      const first7 = prev.slice(0, 7)
      const usedTopics = new Set(first7.map((q) => q.topicId))
      const nextHalf = buildSecondHalfQuestions({
        survey,
        adjustedLevel: nextLevel,
        startNumber: 8,
        usedTopicIds: usedTopics,
        totalTarget: initialLevel <= 2 ? 12 : 15,
      })
      return [...first7, ...nextHalf]
    })
  }

  const runGradingPipeline = async (
    baseSession: MockExamSession,
    rawMap?: Map<string, RawExamAnswer>,
  ) => {
    setStage('grading')
    setGradingError(null)
    setGradingProgressPct(5)
    logger.info('Exam', `채점 파이프라인 시작 (${baseSession.id}, ${baseSession.questions.length}문항)`, {
      sttEngine: settings.sttEngine,
      sttModel: settings.sttModel,
      llmModel: settings.llmModel,
    })

    const updatedAnswers: RecordedAnswer[] = [...baseSession.answers]
    const totalQ = baseSession.questions.length

    // Step 1: Transcribe each recorded WAV via OpenRouter Audio STT (if OpenRouter STT enabled and transcript missing)
    for (let i = 0; i < totalQ; i++) {
      const q = baseSession.questions[i]
      const ans = updatedAnswers[i]
      if (!ans) continue

      const raw = rawMap?.get(q.id)
      const alreadyHasText = Boolean(ans.transcript && ans.transcript.trim())

      if (!alreadyHasText && settings.sttEngine === 'openrouter' && settings.openRouterApiKey.trim()) {
        setGradingStatusText(`OpenRouter Audio STT로 Q${q.number} 발화 전사 중... (${i + 1}/${totalQ})`)
        setGradingProgressPct(Math.round(((i + 0.5) / (totalQ + 2)) * 100))

        let base64Wav = raw?.base64Wav
        if (!base64Wav && ans.audioBlobId) {
          const blob = await loadAudioBlob(ans.audioBlobId)
          if (blob) {
            base64Wav = await blobToBase64(blob)
          }
        }

        if (base64Wav && ans.durationSec >= 0.8) {
          try {
            const text = await transcribeAudioViaOpenRouter({
              apiKey: settings.openRouterApiKey,
              sttModel: settings.sttModel,
              base64Wav,
              contextHint: `${q.topicLabelEn} - ${q.promptText.slice(0, 120)}`,
            })
            ans.transcript = text
            ans.wordCount = countWords(text)
            ans.wpm = ans.durationSec > 0 ? Math.round((ans.wordCount / ans.durationSec) * 60) : 0
            ans.sttError = undefined
          } catch (err) {
            ans.sttError = err instanceof Error ? err.message : 'STT 전사 오류'
            logger.error('Exam', `Q${q.number} STT 전사 실패`, {
              examId: baseSession.id,
              questionId: q.id,
              durationSec: ans.durationSec,
              error: err,
            })
          }
        }
      }
    }

    const sessionWithTranscripts: MockExamSession = {
      ...baseSession,
      answers: updatedAnswers,
    }
    await saveExamSession(sessionWithTranscripts)

    // Step 2: ACTFL Grading & Weakness Analysis via OpenRouter LLM
    if (!settings.openRouterApiKey.trim()) {
      setGradingError('OpenRouter API 키가 설정되지 않아 녹음만 저장되었습니다. 설정에서 키를 입력한 뒤 재채점해 주세요.')
      setCurrentReport(sessionWithTranscripts)
      await onExamsChanged()
      setStage('report')
      return
    }

    try {
      setGradingStatusText('ACTFL 채점 기준에 따라 등급 예측 · 5대 문법 분석 · 약점 리포트 생성 중...')
      setGradingProgressPct(88)

      const messages = buildExamGradingMessages({
        questions: sessionWithTranscripts.questions,
        answers: sessionWithTranscripts.answers,
        initialLevel: sessionWithTranscripts.initialLevel,
        adjustedLevel: sessionWithTranscripts.adjustedLevel,
        targetGrade: settings.targetGrade,
      })

      const ai = await openRouterChatJson<GradingAiResponse>({
        apiKey: settings.openRouterApiKey,
        model: settings.llmModel,
        messages,
        temperature: 0.2,
        maxTokens: 16384,
      })

      // Normalize & merge per-question evaluations with metadata and tally 5 grammar categories
      const grammarCounts: Record<GrammarCategory, number> = {
        tense: 0,
        articles: 0,
        prepositions: 0,
        countable: 0,
        singular_plural: 0,
      }

      const mergedEvaluations: QuestionEvaluation[] = sessionWithTranscripts.questions.map((q) => {
        const ans = sessionWithTranscripts.answers.find((a) => a.questionId === q.id)
        const aiEv = ai.questionEvaluations?.find(
          (e) => e.questionId === q.id || e.questionNumber === q.number,
        )

        const safeErrors: GrammarErrorItem[] = (aiEv?.grammarErrors ?? []).map((e) => {
          const validCat: GrammarCategory = GRAMMAR_CATEGORY_LIST.includes(e.category)
            ? e.category
            : 'tense'
          grammarCounts[validCat] += 1
          return { ...e, category: validCat }
        })

        return {
          questionNumber: q.number,
          questionId: q.id,
          topicLabelKo: q.topicLabelKo,
          questionType: q.questionType,
          promptText: q.promptText,
          transcript: ans?.transcript ?? '',
          durationSec: ans?.durationSec ?? 0,
          wordCount: ans?.wordCount ?? 0,
          wpm: ans?.wpm ?? 0,
          audioBlobId: ans?.audioBlobId,
          score: aiEv?.score ?? 0,
          taskFulfillment: aiEv?.taskFulfillment ?? '평가 정보가 생성되지 않았습니다.',
          strengthsKo: aiEv?.strengthsKo ?? [],
          grammarErrors: safeErrors,
          vocabularyFeedbackKo: aiEv?.vocabularyFeedbackKo ?? '',
          upgradedAnswer: aiEv?.upgradedAnswer ?? '',
          upgradedAnswerKo: aiEv?.upgradedAnswerKo,
        }
      })

      const gradedSession: MockExamSession = {
        ...sessionWithTranscripts,
        status: 'graded',
        predictedGrade: ai.predictedGrade ?? 'IM1',
        gradeConfidence: ai.gradeConfidence ?? '',
        overallScore: ai.overallScore ?? 65,
        rubricScores: ai.rubricScores ?? {
          globalTasks: 65,
          textType: 65,
          grammarAccuracy: 65,
          vocabulary: 65,
          fluency: 65,
        },
        grammarCounts,
        executiveSummaryKo: ai.executiveSummaryKo ?? '',
        weaknesses: ai.weaknesses ?? [],
        questionEvaluations: mergedEvaluations,
      }

      await saveExamSession(gradedSession)
      await onExamsChanged()
      logger.info('Exam', `모의시험 채점 완료 (${gradedSession.predictedGrade}, ${gradedSession.overallScore}점)`, {
        examId: gradedSession.id,
      })
      setGradingProgressPct(100)
      setCurrentReport(gradedSession)
      onSelectReportId(gradedSession.id)
      setStage('report')
    } catch (err) {
      logger.error('Exam', `AI 채점 실패 (${baseSession.id})`, err)
      setGradingError(err instanceof Error ? err.message : 'AI 채점 중 오류가 발생했습니다.')
      setCurrentReport(sessionWithTranscripts)
      await onExamsChanged()
      setStage('report')
    }
  }

  const handleFinishExam = async (result: {
    rawAnswers: RawExamAnswer[]
    totalDurationSec: number
    midTestAdjustment?: 'easier' | 'similar' | 'harder'
  }) => {
    const rawMap = new Map<string, RawExamAnswer>()
    for (const r of result.rawAnswers) {
      rawMap.set(r.questionId, r)
    }

    const answers: RecordedAnswer[] = activeQuestions.map((q) => {
      const r = rawMap.get(q.id)
      const initialTranscript = r?.manualText || (settings.sttEngine === 'browser' ? r?.browserTranscript ?? '' : '')
      const words = countWords(initialTranscript)
      const dur = r?.durationSec ?? 0
      return {
        questionId: q.id,
        questionNumber: q.number,
        audioBlobId: r?.audioBlobId,
        durationSec: dur,
        replayUsed: r?.replayUsed ?? false,
        transcript: initialTranscript,
        wordCount: words,
        wpm: dur > 0 ? Math.round((words / dur) * 60) : 0,
      }
    })

    const baseSession: MockExamSession = {
      id: activeExamId,
      createdAt: new Date().toISOString(),
      mode: examMode,
      initialLevel,
      adjustedLevel,
      midTestAdjustment: result.midTestAdjustment,
      survey: structuredClone(survey),
      questions: activeQuestions,
      answers,
      status: 'completed',
      totalDurationSec: result.totalDurationSec,
    }

    await saveExamSession(baseSession)
    await runGradingPipeline(baseSession, rawMap)
  }

  const handleDeleteExam = async (session: MockExamSession) => {
    await deleteExamSession(session)
    if (currentReport?.id === session.id) {
      setCurrentReport(null)
      onSelectReportId(null)
    }
    await onExamsChanged()
  }

  if (effectiveStage === 'survey') {
    return (
      <BackgroundSurvey
        survey={survey}
        onChange={setSurvey}
        onBack={() => setStage('hub')}
        onNext={() => setStage('level')}
      />
    )
  }

  if (effectiveStage === 'level') {
    return (
      <SelfAssessment
        level={initialLevel}
        mode={examMode}
        settings={settings}
        onChangeLevel={setInitialLevel}
        onBack={() => setStage('survey')}
        onNext={() => setStage('check')}
      />
    )
  }

  if (effectiveStage === 'check') {
    return (
      <EquipmentCheck
        settings={settings}
        onUpdateVolume={onUpdateVolume}
        onBack={() => setStage('level')}
        onStartExam={handleStartTesting}
      />
    )
  }

  if (effectiveStage === 'testing') {
    return (
      <ExamRoom
        examId={activeExamId}
        mode={examMode}
        questions={activeQuestions}
        initialLevel={initialLevel}
        settings={settings}
        allowSubtitleAssist={allowSubtitleAssist}
        onUpdateVolume={onUpdateVolume}
        onMidTestAdjust={handleMidTestAdjust}
        onFinishExam={handleFinishExam}
        onAbortExam={() => setStage('hub')}
      />
    )
  }

  if (effectiveStage === 'grading') {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center text-center">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-[#F26522]">
            <Loader2 className="h-7 w-7 animate-spin" />
          </div>
          <h2 className="mt-4 text-lg font-extrabold text-slate-900">
            OPIc 정밀 채점 및 약점 분석 중...
          </h2>
          <p className="mt-2 text-xs text-slate-600">{gradingStatusText}</p>

          <div className="mt-6 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F26522] to-amber-500 transition-all duration-500"
              style={{ width: `${gradingProgressPct}%` }}
            />
          </div>
          <div className="mt-2 text-xs font-bold text-slate-400">{gradingProgressPct}%</div>

          <p className="mt-4 text-[11px] text-slate-400">
            OpenRouter BYOK ({settings.sttEngine === 'openrouter' ? settings.sttModel : 'Browser STT'} · {settings.llmModel})로
            원음 전사와 5대 문법 오류 검수를 진행하고 있습니다.
          </p>
        </div>
      </div>
    )
  }

  if (effectiveStage === 'report' && resolvedReport) {
    return (
      <div className="space-y-4">
        {gradingError && (
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{gradingError}</span>
            </div>
            <button
              type="button"
              onClick={requestOpenLogViewer}
              className="shrink-0 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              로그 보기 · 복사
            </button>
          </div>
        )}
        <ExamReport
          session={resolvedReport}
          settings={settings}
          onBack={() => {
            onSelectReportId(null)
            setCurrentReport(null)
            setStage('hub')
          }}
          onRetryGrading={() => runGradingPipeline(resolvedReport)}
          onGoToGrammar={onGoToGrammar}
          onGoToScript={onGoToScript}
          onSaveUpgradedScript={onSaveScript}
        />
      </div>
    )
  }

  // ===== Exam Hub =====
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
          실전 OPIc 모의시험
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          배경 설문 → 자가 난이도(1~6) → 장비 점검 → Ava 실전 인터페이스(5초 1회 Replay · 7번 후 난이도 재조정)까지 실제 시험과 동일하게 응시합니다.
        </p>
      </div>

      {!settings.openRouterApiKey.trim() && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-xs leading-relaxed text-amber-900">
              <strong className="font-bold">OpenRouter BYOK API 키가 아직 설정되지 않았습니다.</strong>
              <p className="mt-0.5">
                모의시험 진행과 녹음은 가능하지만, OpenRouter Audio STT 전사와 AI 등급 예측/채점을 받으려면 먼저 API 키를 입력해 주세요.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToSettings}
            className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
          >
            설정으로 이동
          </button>
        </div>
      )}

      {/* Exam Mode Selection Cards */}
      <div className="grid gap-5 md:grid-cols-2">
        {/* Full Real Exam */}
        <div className="flex flex-col justify-between rounded-2xl border-2 border-[#F26522]/40 bg-white p-6 shadow-xs transition-all hover:border-[#F26522]">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-xs font-extrabold text-orange-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                실제 시험 100% 동일 구성
              </span>
              <span className="flex items-center gap-1 text-xs font-semibold text-slate-400">
                <Clock className="h-3.5 w-3.5" /> 최대 40분
              </span>
            </div>

            <h3 className="mt-4 text-lg font-extrabold text-slate-900">
              실전 풀 모의시험 (15문항 · Lv1~2 12문항)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              자기소개(Q1) → 서베이 콤보 2세트(Q2~Q7) → <strong>난이도 재조정</strong> → 돌발/서베이 콤보(Q8~Q10) → 롤플레이 3콤보(Q11~Q13) → 어드밴스드 2콤보(Q14~Q15)
            </p>

            <ul className="mt-4 space-y-1.5 text-xs text-slate-600">
              <li>• Ava 면접관 UI + 5초 1회 Replay 제한 + 비프음 후 자동 녹음</li>
              <li>• OpenRouter Audio STT 원음 전사 (문법 오류 자동보정 방지)</li>
              <li>• ACTFL 예상 등급(NL~AL), 5대 문법 집중 진단 및 약점 분석</li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => handleStartSetup('full')}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F26522] px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-orange-600 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            실전 풀 모의시험 시작하기
          </button>
        </div>

        {/* Mini Mock Exam */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-all hover:border-slate-300">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-extrabold text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                데일리 집중 점검
              </span>
              <span className="flex items-center gap-1 text-xs font-semibold text-slate-400">
                <Clock className="h-3.5 w-3.5" /> 약 7~10분
              </span>
            </div>

            <h3 className="mt-4 text-lg font-extrabold text-slate-900">
              빠른 미니 모의시험 (핵심 5문항)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              실제 오픽 시험 인터페이스 그대로 핵심 유형만 압축 테스트합니다: 자기소개(Q1) → 묘사(Q2) → 과거경험(Q3) → 롤플레이 문제해결(Q4) → 이슈/의견(Q5).
            </p>

            <ul className="mt-4 space-y-1.5 text-xs text-slate-600">
              <li>• 매일 부담 없이 실전 감각과 5대 문법 오류율 체크</li>
              <li>• API 토큰 비용 절약하면서 전체 유형 채점 리포트 획득</li>
              <li>• 약점 감지 시 문법 드릴 · 스크립트 생성으로 바로 연계</li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => handleStartSetup('mini')}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-extrabold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Mic className="h-4 w-4" />
            미니 모의시험 시작하기 (5문항)
          </button>
        </div>
      </div>

      {/* Practice Option Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-xs">
        <div>
          <span className="font-bold text-slate-800">연습 보조: 질문 자막 토글 버튼 허용</span>
          <p className="text-slate-500">
            실제 오픽 시험은 음성만 들려주며 질문 텍스트가 나오지 않습니다. 리스닝 연습 중 자막 힌트가 필요할 때만 켜세요.
          </p>
        </div>
        <label className="relative inline-flex cursor-pointer items-center">
          <input
            type="checkbox"
            checked={allowSubtitleAssist}
            onChange={(e) => setAllowSubtitleAssist(e.target.checked)}
            className="peer sr-only"
          />
          <div className="peer h-6 w-11 rounded-full bg-slate-200 after:absolute after:top-0.5 after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:bg-[#F26522] peer-checked:after:translate-x-full" />
        </label>
      </div>

      {/* Past Exam History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-extrabold text-slate-900">
            지난 모의시험 기록 ({examHistory.length})
          </h3>
        </div>

        {examHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-12 text-center">
            <FileAudio className="h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-500">
              아직 응시한 모의시험 기록이 없습니다.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              위에서 풀 모의시험 또는 미니 모의시험을 시작해 예상 등급과 약점을 진단해 보세요.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {examHistory.map((exam) => {
              const totalErrs = exam.grammarCounts
                ? Object.values(exam.grammarCounts).reduce((a, b) => a + b, 0)
                : 0
              return (
                <div
                  key={exam.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-3.5">
                    {exam.predictedGrade ? (
                      <GradeBadge grade={exam.predictedGrade} />
                    ) : (
                      <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                        미채점
                      </span>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {exam.mode === 'full' ? `실전 풀 모의시험 (${exam.questions.length}문항)` : '미니 모의시험 (5문항)'}
                        </span>
                        <span className="text-xs text-slate-500">Lv.{exam.initialLevel}</span>
                        {exam.overallScore !== undefined && (
                          <span className="text-xs font-bold text-orange-600">
                            {exam.overallScore}점
                          </span>
                        )}
                        {exam.status === 'graded' && (
                          <span className="text-xs text-slate-400">· 문법 오류 {totalErrs}건</span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                        <Calendar className="h-3 w-3" />
                        <span>{new Date(exam.createdAt).toLocaleString('ko-KR')}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentReport(exam)
                        onSelectReportId(exam.id)
                        setStage('report')
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      리포트 보기
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteExam(exam)}
                      title="기록 삭제"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
