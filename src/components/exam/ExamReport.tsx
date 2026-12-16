import React, { useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Sparkles,
  SpellCheck,
  Volume2,
} from 'lucide-react'
import { QUESTION_TYPE_LABELS } from '../../data/opicQuestions'
import { ttsService } from '../../services/tts'
import type {
  AppSettings,
  GrammarCategory,
  MockExamSession,
  OpicScript,
  QuestionEvaluation,
} from '../../types'
import { GRAMMAR_CATEGORIES, GRAMMAR_CATEGORY_LIST } from '../../types'
import { AudioPlayer } from '../common/AudioPlayer'
import { GradeBadge, GrammarErrorBars, RubricRadarChart } from '../common/Charts'

interface ExamReportProps {
  session: MockExamSession
  settings: AppSettings
  onBack: () => void
  onRetryGrading?: () => void
  onGoToGrammar: (category?: GrammarCategory) => void
  onGoToScript: (topicLabelKo?: string, questionPrompt?: string) => void
  onSaveUpgradedScript: (script: OpicScript) => void
}

export const ExamReport: React.FC<ExamReportProps> = ({
  session,
  settings,
  onBack,
  onRetryGrading,
  onGoToGrammar,
  onGoToScript,
  onSaveUpgradedScript,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'errors' | 'low'>('all')
  const [expandedQ, setExpandedQ] = useState<number | null>(1)
  const [savedQIds, setSavedQIds] = useState<Set<string>>(new Set())

  const evaluations = session.questionEvaluations ?? []
  const grammarCounts: Record<GrammarCategory, number> = session.grammarCounts ?? {
    tense: 0,
    articles: 0,
    prepositions: 0,
    countable: 0,
    singular_plural: 0,
  }

  const totalErrors = GRAMMAR_CATEGORY_LIST.reduce((acc, c) => acc + (grammarCounts[c] ?? 0), 0)
  const totalWords = session.answers.reduce((acc, a) => acc + (a.wordCount || 0), 0)
  const avgWpm =
    session.answers.filter((a) => a.wpm > 0).length > 0
      ? Math.round(
          session.answers.reduce((acc, a) => acc + a.wpm, 0) /
            session.answers.filter((a) => a.wpm > 0).length,
        )
      : 0

  const filteredEvals = evaluations.filter((ev) => {
    if (filterMode === 'errors') return ev.grammarErrors.length > 0
    if (filterMode === 'low') return ev.score < 70
    return true
  })

  const handleSaveModelAsScript = (ev: QuestionEvaluation) => {
    const q = session.questions.find((item) => item.id === ev.questionId)
    const sentences = (ev.upgradedAnswer.match(/[^.!?]+[.!?]*/g) ?? [ev.upgradedAnswer])
      .map((s) => s.trim())
      .filter(Boolean)
      .map((en, idx, arr) => ({
        en,
        ko: idx === 0 && ev.upgradedAnswerKo ? ev.upgradedAnswerKo : '',
        section: (idx === 0 ? 'opening' : idx === arr.length - 1 ? 'closing' : 'body') as
          | 'opening'
          | 'body'
          | 'closing',
      }))

    const newScript: OpicScript = {
      id: `script_${Date.now()}_${ev.questionNumber}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      topicLabelKo: ev.topicLabelKo,
      topicLabelEn: q?.topicLabelEn ?? ev.topicLabelKo,
      questionType: ev.questionType,
      questionPrompt: ev.promptText,
      targetGrade: settings.targetGrade,
      personalMemo: `모의시험 Q${ev.questionNumber} 업그레이드 답안에서 저장됨`,
      title: `[모의시험 개선] ${ev.topicLabelKo} (Q${ev.questionNumber})`,
      fullTextEn: ev.upgradedAnswer,
      sentences,
      keyExpressions: [],
      grammarCheckpoints: ev.grammarErrors.slice(0, 5).map((g) => ({
        phrase: g.corrected,
        category: g.category,
        explanationKo: `${g.original} → ${g.corrected}: ${g.explanationKo}`,
      })),
      estimatedDurationSec: Math.max(35, Math.round((ev.upgradedAnswer.split(/\s+/).length / 130) * 60)),
      practiceCount: 0,
    }

    onSaveUpgradedScript(newScript)
    setSavedQIds((prev) => new Set(prev).add(ev.questionId))
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          모의시험 목록으로
        </button>

        <div className="flex items-center gap-2">
          {onRetryGrading && (
            <button
              type="button"
              onClick={onRetryGrading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              AI 재채점
            </button>
          )}
        </div>
      </div>

      {/* Ungraded Notice if saved without API grading */}
      {session.status !== 'graded' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 text-amber-600" />
            <div>
              <h3 className="text-sm font-bold text-amber-900">
                녹음은 안전하게 저장되었지만 AI 채점이 아직 완료되지 않았습니다.
              </h3>
              <p className="mt-1 text-xs text-amber-800">
                설정에서 OpenRouter BYOK API 키를 입력한 뒤 [AI 재채점] 버튼을 누르면 즉시 등급 예측과 약점 분석이 완료됩니다.
              </p>
            </div>
          </div>
          {onRetryGrading && (
            <button
              type="button"
              onClick={onRetryGrading}
              className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
            >
              지금 AI 채점 실행
            </button>
          )}
        </div>
      )}

      {/* ===== Hero Grade Prediction Card ===== */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="grid gap-6 p-6 md:grid-cols-12 md:items-center">
          <div className="flex flex-col items-center justify-center border-b border-slate-100 pb-5 md:col-span-3 md:border-r md:border-b-0 md:pb-0 md:pr-6">
            <span className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              예상 OPIc 등급
            </span>
            <GradeBadge grade={session.predictedGrade ?? 'IM1'} size="lg" />
            {session.overallScore !== undefined && (
              <span className="mt-2 rounded-full bg-slate-100 px-3 py-0.5 text-xs font-extrabold text-slate-700">
                종합 {session.overallScore} / 100점
              </span>
            )}
          </div>

          <div className="space-y-4 md:col-span-9">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-md bg-orange-50 px-2.5 py-1 font-bold text-orange-700">
                {session.mode === 'full' ? `실전 풀 모의시험 (${session.questions.length}문항)` : '미니 모의시험 (5문항)'}
              </span>
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-semibold text-slate-600">
                난이도 Lv.{session.initialLevel}
                {session.adjustedLevel && session.adjustedLevel !== session.initialLevel
                  ? ` → Lv.${session.adjustedLevel}`
                  : ''}
              </span>
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-semibold text-slate-600">
                총 발화 {totalWords}단어 · 평균 {avgWpm} WPM
              </span>
              <span className="text-slate-400">
                {new Date(session.createdAt).toLocaleString('ko-KR')}
              </span>
            </div>

            {session.gradeConfidence && (
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800">
                <Sparkles className="h-3.5 w-3.5" />
                {session.gradeConfidence}
              </div>
            )}

            <p className="text-sm leading-relaxed text-slate-700">
              {session.executiveSummaryKo ||
                '녹음된 발화를 바탕으로 ACTFL OPIc 기준에 따른 채점 리포트를 제공합니다.'}
            </p>
          </div>
        </div>
      </div>

      {/* ===== 5-Axis ACTFL Rubric & 5-Category Grammar Audit ===== */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-3">
            <h3 className="text-sm font-extrabold text-slate-900">ACTFL 5대 평가 영역 분석</h3>
            <p className="text-xs text-slate-500">
              과제 수행 · 발화량/문단 구성 · 문법 정확도 · 어휘/표현 · 유창성
            </p>
          </div>
          {session.rubricScores ? (
            <RubricRadarChart scores={session.rubricScores} />
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">채점 데이터가 없습니다.</div>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  5대 취약 문법 오류 분포
                </h3>
                <p className="text-xs text-slate-500">
                  시제 · 관사 · 전치사 · 가산/불가산명사 · 단수/복수 집중 진단
                </p>
              </div>
              <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-extrabold text-rose-700">
                총 {totalErrors}건 감지
              </span>
            </div>

            <GrammarErrorBars
              counts={grammarCounts}
              onSelectCategory={(cat) => onGoToGrammar(cat)}
            />
          </div>

          <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => onGoToGrammar()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              <SpellCheck className="h-3.5 w-3.5" />
              내 모의시험 오답으로 문법 집중 훈련하기
            </button>
          </div>
        </div>
      </div>

      {/* ===== Actionable Weakness Analysis ===== */}
      {session.weaknesses && session.weaknesses.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="text-base font-extrabold text-slate-900">핵심 약점 분석 & 맞춤 처방</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            발화 패턴을 기반으로 다음 시험에서 바로 등급을 올릴 수 있는 우선 개선 항목입니다.
          </p>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {session.weaknesses.map((w, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        w.severity === 'high'
                          ? 'bg-red-100 text-red-700'
                          : w.severity === 'medium'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      {w.severity === 'high' ? '최우선 개선' : w.severity === 'medium' ? '집중 보완' : '권장'}
                    </span>
                    {w.category && GRAMMAR_CATEGORIES[w.category] && (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${GRAMMAR_CATEGORIES[w.category].badgeClass}`}
                      >
                        {GRAMMAR_CATEGORIES[w.category].labelKo}
                      </span>
                    )}
                    <h4 className="text-sm font-bold text-slate-900">{w.title}</h4>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600">
                    <strong className="text-slate-800">발견 근거:</strong> {w.evidenceKo}
                  </p>
                  <p className="text-xs leading-relaxed text-slate-700">
                    <strong className="text-orange-700">개선 처방:</strong> {w.actionPlanKo}
                  </p>
                </div>

                <div className="mt-3 pt-2 border-t border-slate-200/70">
                  {w.recommendedFeature === 'grammar' ? (
                    <button
                      type="button"
                      onClick={() => onGoToGrammar(w.category)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-600 hover:text-orange-700 cursor-pointer"
                    >
                      <SpellCheck className="h-3.5 w-3.5" />
                      {w.category
                        ? `${GRAMMAR_CATEGORIES[w.category].labelKo} 집중 드릴 바로 시작 →`
                        : '문법 집중 훈련 바로 시작 →'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onGoToScript(w.recommendedTopic)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      맞춤 스크립트 생성하러 가기 →
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ===== Question-by-Question Review ===== */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">문항별 정밀 첨삭 & 녹음 다시 듣기</h3>
            <p className="text-xs text-slate-500">
              원음 전사 텍스트, 5대 문법 오류 교정, 목표 등급({settings.targetGrade}) 업그레이드 모범 답안을 확인하세요.
            </p>
          </div>
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
            {[
              { id: 'all' as const, label: `전체 (${evaluations.length})` },
              {
                id: 'errors' as const,
                label: `문법 오류 (${evaluations.filter((e) => e.grammarErrors.length > 0).length})`,
              },
              {
                id: 'low' as const,
                label: `취약 문항 (${evaluations.filter((e) => e.score < 70).length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {filteredEvals.map((ev) => {
            const isOpen = expandedQ === ev.questionNumber
            const isSaved = savedQIds.has(ev.questionId)
            return (
              <div
                key={ev.questionId}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <button
                  type="button"
                  onClick={() => setExpandedQ(isOpen ? null : ev.questionNumber)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2B333E] text-xs font-extrabold text-white">
                      Q{ev.questionNumber}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{ev.topicLabelKo}</span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {QUESTION_TYPE_LABELS[ev.questionType]}
                    </span>
                    {ev.grammarErrors.length > 0 && (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                        문법 오류 {ev.grammarErrors.length}건
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-md px-2.5 py-1 text-xs font-extrabold ${
                        ev.score >= 80
                          ? 'bg-emerald-50 text-emerald-700'
                          : ev.score >= 60
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {ev.score}점
                    </span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="space-y-4 border-t border-slate-100 bg-slate-50/40 p-5">
                    {/* Original Question */}
                    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Ava의 질문
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            ttsService.speak(ev.promptText, {
                              voiceName: settings.ttsVoiceName,
                              rate: settings.ttsRate,
                              volume: settings.ttsVolume,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                        >
                          <Volume2 className="h-3 w-3" /> 질문 듣기
                        </button>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{ev.promptText}</p>
                    </div>

                    {/* User Recording + Transcript */}
                    <div className="grid gap-4 md:grid-cols-12">
                      <div className="space-y-2 md:col-span-5">
                        <AudioPlayer
                          audioBlobId={ev.audioBlobId}
                          label={`내 답변 녹음 (${ev.durationSec}초 · ${ev.wordCount}단어 · ${ev.wpm} WPM)`}
                        />
                        <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">
                          <div className="font-bold text-slate-800">과제 수행 평가</div>
                          <p className="mt-1">{ev.taskFulfillment}</p>
                          {ev.strengthsKo.length > 0 && (
                            <ul className="mt-2 space-y-1 text-emerald-700">
                              {ev.strengthsKo.map((s, i) => (
                                <li key={i} className="flex items-start gap-1">
                                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                  <span>{s}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>

                      <div className="space-y-3 md:col-span-7">
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            내 발화 전사 (STT Verbatim)
                          </div>
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                            {ev.transcript && ev.transcript !== '[NO_RESPONSE]'
                              ? ev.transcript
                              : '(인식된 영어 발화가 없습니다)'}
                          </p>
                        </div>

                        {/* 5-Category Grammar Errors */}
                        {ev.grammarErrors.length > 0 && (
                          <div className="space-y-2">
                            <div className="text-xs font-bold text-slate-800">
                              감지된 5대 문법 오류 ({ev.grammarErrors.length}건)
                            </div>
                            {ev.grammarErrors.map((err, i) => {
                              const meta = GRAMMAR_CATEGORIES[err.category] ?? GRAMMAR_CATEGORIES.tense
                              return (
                                <div
                                  key={i}
                                  className={`rounded-xl border p-3 text-xs ${meta.bgClass} ${meta.borderClass}`}
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${meta.badgeClass}`}
                                    >
                                      {meta.labelKo}
                                    </span>
                                    {err.ruleTag && (
                                      <span className="font-semibold text-slate-600">
                                        {err.ruleTag}
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm">
                                    <span className="rounded bg-white/80 px-1.5 py-0.5 text-rose-700 line-through">
                                      {err.original}
                                    </span>
                                    <span className="font-bold text-slate-400">→</span>
                                    <span className="rounded bg-white px-1.5 py-0.5 font-bold text-emerald-700">
                                      {err.corrected}
                                    </span>
                                  </div>
                                  <p className="mt-1.5 leading-relaxed text-slate-700">
                                    {err.explanationKo}
                                  </p>
                                </div>
                              )
                            })}
                          </div>
                        )}

                        {ev.vocabularyFeedbackKo && (
                          <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                            <strong className="text-slate-900">어휘 · 유창성 코멘트: </strong>
                            {ev.vocabularyFeedbackKo}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Upgraded Target-Grade Answer */}
                    <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-orange-800">
                          {settings.targetGrade} 목표 업그레이드 모범 답안
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              ttsService.speak(ev.upgradedAnswer, {
                                voiceName: settings.ttsVoiceName,
                                rate: settings.ttsRate,
                                volume: settings.ttsVolume,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1 text-[11px] font-bold text-orange-700 hover:bg-orange-100/60 cursor-pointer"
                          >
                            <Volume2 className="h-3.5 w-3.5" /> 원어민 TTS 듣기
                          </button>
                          <button
                            type="button"
                            disabled={isSaved}
                            onClick={() => handleSaveModelAsScript(ev)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#F26522] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-orange-600 disabled:bg-emerald-600 cursor-pointer"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            {isSaved ? '스크립트 저장됨' : '스크립트에 저장'}
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-slate-900">
                        {ev.upgradedAnswer}
                      </p>
                      {ev.upgradedAnswerKo && (
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">
                          {ev.upgradedAnswerKo}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
