import React from 'react'
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  ChevronRight,
  KeyRound,
  Mic,
  SpellCheck,
  Target,
  TrendingUp,
} from 'lucide-react'
import type {
  AppSettings,
  GrammarCategory,
  GrammarProgressMap,
  MockExamSession,
  OpicScript,
} from '../../types'
import { GRAMMAR_CATEGORIES, GRAMMAR_CATEGORY_LIST } from '../../types'
import { GradeBadge, GrammarErrorBars } from '../common/Charts'

interface DashboardProps {
  settings: AppSettings
  examHistory: MockExamSession[]
  scripts: OpicScript[]
  grammarProgress: GrammarProgressMap
  onGoToExam: () => void
  onOpenReport: (examId: string) => void
  onGoToScripts: () => void
  onGoToGrammar: (category?: GrammarCategory) => void
  onGoToSettings: () => void
}

export const Dashboard: React.FC<DashboardProps> = ({
  settings,
  examHistory,
  scripts,
  grammarProgress,
  onGoToExam,
  onOpenReport,
  onGoToScripts,
  onGoToGrammar,
  onGoToSettings,
}) => {
  const gradedExams = examHistory.filter((e) => e.status === 'graded' && e.predictedGrade)
  const latestGraded = gradedExams[0] ?? null

  const totalGrammarAttempts = GRAMMAR_CATEGORY_LIST.reduce(
    (sum, cat) => sum + grammarProgress[cat].attempts,
    0,
  )
  const totalGrammarCorrect = GRAMMAR_CATEGORY_LIST.reduce(
    (sum, cat) => sum + grammarProgress[cat].correct,
    0,
  )
  const overallGrammarAcc =
    totalGrammarAttempts > 0 ? Math.round((totalGrammarCorrect / totalGrammarAttempts) * 100) : null

  // Aggregate grammar errors across all graded mock exams
  const cumulativeExamErrors: Record<GrammarCategory, number> = {
    tense: 0,
    articles: 0,
    prepositions: 0,
    countable: 0,
    singular_plural: 0,
  }
  for (const ex of gradedExams) {
    if (!ex.grammarCounts) continue
    for (const cat of GRAMMAR_CATEGORY_LIST) {
      cumulativeExamErrors[cat] += ex.grammarCounts[cat] ?? 0
    }
  }
  const hasExamErrors = Object.values(cumulativeExamErrors).some((n) => n > 0)

  // Find weakest grammar category
  const weakestCategory: GrammarCategory = (() => {
    if (hasExamErrors) {
      return [...GRAMMAR_CATEGORY_LIST].sort(
        (a, b) => cumulativeExamErrors[b] - cumulativeExamErrors[a],
      )[0]
    }
    const practiced = GRAMMAR_CATEGORY_LIST.filter((c) => grammarProgress[c].attempts > 0)
    if (practiced.length > 0) {
      return [...practiced].sort(
        (a, b) =>
          grammarProgress[a].correct / grammarProgress[a].attempts -
          grammarProgress[b].correct / grammarProgress[b].attempts,
      )[0]
    }
    return 'tense'
  })()

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      {/* Welcome Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            안녕하세요, {settings.candidateName || '수험생'}님
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            목표 등급 <strong className="text-[#F26522]">{settings.targetGrade}</strong> 달성을 위한
            실전 모의시험 · 맞춤 스크립트 · 5대 문법 집중 훈련 대시보드입니다.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToExam}
          className="inline-flex items-center gap-2 rounded-xl bg-[#F26522] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-orange-600 cursor-pointer"
        >
          <Mic className="h-4 w-4" />
          실전 모의시험 시작
        </button>
      </div>

      {/* Onboarding Banner if API Key missing */}
      {!settings.openRouterApiKey.trim() && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50 p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F26522] text-white">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                시작 전 OpenRouter BYOK 키를 연결해 주세요
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                SpeakDrill은 별도 서버 없이 브라우저에서 직접 OpenRouter로 통신합니다. 본인의 API 키를
                입력하면 Audio STT 원음 전사, ACTFL 모의시험 채점, 맞춤 스크립트 생성, AI 문법 코칭이
                모두 활성화됩니다. (오프라인 반사 문법 퀴즈와 OS TTS 테스트는 키 없이도 바로 사용 가능합니다.)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToSettings}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
          >
            BYOK 키 설정하기
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>최근 예상 등급</span>
            <Target className="h-4 w-4 text-[#F26522]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            {latestGraded?.predictedGrade ? (
              <>
                <GradeBadge grade={latestGraded.predictedGrade} />
                <span className="text-xs font-semibold text-slate-500">
                  목표 {settings.targetGrade}
                </span>
              </>
            ) : (
              <span className="text-lg font-extrabold text-slate-400">응시 전</span>
            )}
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            {latestGraded
              ? `최근 종합 ${latestGraded.overallScore ?? '-'}점`
              : '모의시험 완료 시 ACTFL 기준 자동 예측'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>모의시험 응시</span>
            <Mic className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-3 text-2xl font-black text-slate-900">{examHistory.length}회</div>
          <p className="mt-2 text-[11px] text-slate-400">
            채점 완료 {gradedExams.length}회 · 녹음 자동 보관
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>저장된 스크립트</span>
            <BookOpen className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-3 text-2xl font-black text-slate-900">{scripts.length}개</div>
          <p className="mt-2 text-[11px] text-slate-400">
            총 쉐도잉 {scripts.reduce((acc, s) => acc + s.practiceCount, 0)}회 완료
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>5대 문법 드릴</span>
            <TrendingUp className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">{totalGrammarAttempts}문항</span>
            {overallGrammarAcc !== null && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                정답률 {overallGrammarAcc}%
              </span>
            )}
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            시제·관사·전치사·가산·단복수
          </p>
        </div>
      </div>

      {/* 3 Core Feature Quick Launch Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={onGoToExam}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-[#F26522] hover:shadow-md cursor-pointer"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#F26522]">
              <Mic className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 text-base font-extrabold text-slate-900">
              실전 모의시험 + 채점 · 약점 분석
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              배경 설문, 자가 난이도, Ava 면접관 UI, 5초 Replay 제한, 7번 후 난이도 재조정까지 실제 OPIc 그대로 체험합니다.
            </p>
          </div>
          <div className="mt-4 inline-flex items-center gap-1 text-xs font-extrabold text-[#F26522] group-hover:translate-x-0.5 transition-transform">
            시험장 입장하기 <ChevronRight className="h-4 w-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={onGoToScripts}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-indigo-400 hover:shadow-md cursor-pointer"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <BookOpen className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 text-base font-extrabold text-slate-900">
              맞춤 스크립트 생성 & 쉐도잉
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              내 경험 메모로 구어체 스크립트를 만들고, OS TTS 쉐도잉 · 문법 빈칸 암기 · 발화 일치도 체크로 체화합니다.
            </p>
          </div>
          <div className="mt-4 inline-flex items-center gap-1 text-xs font-extrabold text-indigo-600 group-hover:translate-x-0.5 transition-transform">
            스크립트 스튜디오 열기 <ChevronRight className="h-4 w-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onGoToGrammar(weakestCategory)}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-emerald-400 hover:shadow-md cursor-pointer"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <SpellCheck className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 text-base font-extrabold text-slate-900">
              5대 문법 스피킹 집중 훈련
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              시제 · 관사 · 전치사 · 가산/불가산명사 · 단수/복수를 한→영 말하기와 오류 교정 스피킹으로 교정합니다.
            </p>
          </div>
          <div className="mt-4 inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 group-hover:translate-x-0.5 transition-transform">
            추천 집중 영역({GRAMMAR_CATEGORIES[weakestCategory].labelKo}) 훈련{' '}
            <ChevronRight className="h-4 w-4" />
          </div>
        </button>
      </div>

      {/* Bottom 2-Column Insights */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* 5-Category Grammar Health */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                {hasExamErrors ? '누적 모의시험 5대 문법 오류 현황' : '5대 문법 집중 훈련 현황'}
              </h3>
              <p className="text-xs text-slate-500">
                {hasExamErrors
                  ? '실제 모의시험에서 가장 자주 감점된 영역부터 바로 훈련하세요.'
                  : '각 영역을 클릭하면 해당 문법 스피킹 드릴로 바로 이동합니다.'}
              </p>
            </div>
          </div>

          {hasExamErrors ? (
            <GrammarErrorBars
              counts={cumulativeExamErrors}
              onSelectCategory={(cat) => onGoToGrammar(cat)}
            />
          ) : (
            <div className="space-y-3">
              {GRAMMAR_CATEGORY_LIST.map((cat) => {
                const meta = GRAMMAR_CATEGORIES[cat]
                const stat = grammarProgress[cat]
                const acc = stat.attempts > 0 ? Math.round((stat.correct / stat.attempts) * 100) : 0
                return (
                  <div
                    key={cat}
                    onClick={() => onGoToGrammar(cat)}
                    className="cursor-pointer rounded-xl border border-slate-100 bg-slate-50/70 p-3 hover:border-slate-200 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span className="font-bold text-slate-900">{meta.labelKo}</span>
                        <span className="text-slate-400">{meta.labelEn}</span>
                      </div>
                      <span className="font-bold text-slate-700">
                        {stat.attempts > 0 ? `${acc}% (${stat.correct}/${stat.attempts})` : '시작하기 →'}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${acc}%`, backgroundColor: meta.color }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Recent Mock Exams */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">최근 모의시험 리포트</h3>
            {examHistory.length > 0 && (
              <button
                type="button"
                onClick={onGoToExam}
                className="text-xs font-bold text-orange-600 hover:text-orange-700 cursor-pointer"
              >
                전체 보기 →
              </button>
            )}
          </div>

          {examHistory.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-12 text-center">
              <AlertCircle className="h-7 w-7 text-slate-300" />
              <p className="mt-2 text-xs font-semibold text-slate-500">
                아직 완료된 모의시험이 없습니다.
              </p>
              <button
                type="button"
                onClick={onGoToExam}
                className="mt-3 rounded-lg bg-[#F26522] px-4 py-2 text-xs font-bold text-white hover:bg-orange-600 cursor-pointer"
              >
                첫 모의시험 도전하기
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {examHistory.slice(0, 5).map((ex) => (
                <div
                  key={ex.id}
                  onClick={() => onOpenReport(ex.id)}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3.5 transition-colors hover:border-orange-300 hover:bg-orange-50/30"
                >
                  <div className="flex items-center gap-3">
                    {ex.predictedGrade ? (
                      <GradeBadge grade={ex.predictedGrade} size="sm" />
                    ) : (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        미채점
                      </span>
                    )}
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {ex.mode === 'full' ? `실전 풀 모의시험 (${ex.questions.length}문항)` : '미니 모의시험 (5문항)'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {new Date(ex.createdAt).toLocaleDateString('ko-KR')} · Lv.{ex.initialLevel}
                        {ex.overallScore !== undefined ? ` · ${ex.overallScore}점` : ''}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
