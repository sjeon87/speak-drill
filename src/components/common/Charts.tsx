import React from 'react'
import type { ExamRubricScores, GrammarCategory, OpicGrade } from '../../types'
import { GRAMMAR_CATEGORIES, GRAMMAR_CATEGORY_LIST } from '../../types'

const GRADE_STYLE: Record<OpicGrade, { bg: string; ring: string; labelKo: string }> = {
  AL: { bg: 'from-orange-500 to-amber-500 text-white', ring: 'ring-orange-200', labelKo: 'Advanced Low (최상위)' },
  IH: { bg: 'from-indigo-600 to-blue-600 text-white', ring: 'ring-indigo-200', labelKo: 'Intermediate High (중상급)' },
  IM3: { bg: 'from-emerald-600 to-teal-600 text-white', ring: 'ring-emerald-200', labelKo: 'Intermediate Mid 3' },
  IM2: { bg: 'from-teal-600 to-cyan-600 text-white', ring: 'ring-teal-200', labelKo: 'Intermediate Mid 2' },
  IM1: { bg: 'from-sky-600 to-cyan-600 text-white', ring: 'ring-sky-200', labelKo: 'Intermediate Mid 1' },
  IL: { bg: 'from-amber-500 to-yellow-500 text-white', ring: 'ring-amber-200', labelKo: 'Intermediate Low' },
  NH: { bg: 'from-slate-600 to-slate-500 text-white', ring: 'ring-slate-200', labelKo: 'Novice High' },
  NM: { bg: 'from-slate-500 to-slate-400 text-white', ring: 'ring-slate-200', labelKo: 'Novice Mid' },
  NL: { bg: 'from-slate-400 to-slate-500 text-white', ring: 'ring-slate-200', labelKo: 'Novice Low' },
}

export const GradeBadge: React.FC<{ grade: OpicGrade; size?: 'sm' | 'md' | 'lg' }> = ({
  grade,
  size = 'md',
}) => {
  const st = GRADE_STYLE[grade] ?? GRADE_STYLE.IM2
  if (size === 'sm') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md bg-gradient-to-br ${st.bg} px-2 py-0.5 text-xs font-bold tracking-wide shadow-xs`}
      >
        {grade}
      </span>
    )
  }
  if (size === 'lg') {
    return (
      <div className="flex flex-col items-center">
        <div
          className={`flex h-24 w-24 items-center justify-center rounded-2xl bg-gradient-to-br ${st.bg} text-4xl font-extrabold tracking-tight shadow-md ring-4 ${st.ring}`}
        >
          {grade}
        </div>
        <span className="mt-2 text-xs font-medium text-slate-500">{st.labelKo}</span>
      </div>
    )
  }
  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg bg-gradient-to-br ${st.bg} px-3 py-1 text-sm font-bold tracking-wide shadow-xs`}
    >
      {grade}
    </span>
  )
}

export const RubricRadarChart: React.FC<{ scores: ExamRubricScores }> = ({ scores }) => {
  const axes = [
    { key: 'globalTasks' as const, label: '과제 수행', value: scores.globalTasks },
    { key: 'textType' as const, label: '발화량·구성', value: scores.textType },
    { key: 'grammarAccuracy' as const, label: '문법 정확도', value: scores.grammarAccuracy },
    { key: 'vocabulary' as const, label: '어휘·표현', value: scores.vocabulary },
    { key: 'fluency' as const, label: '유창성', value: scores.fluency },
  ]

  const cx = 140
  const cy = 128
  const maxR = 82
  const levels = [20, 40, 60, 80, 100]

  const getPoint = (idx: number, pct: number) => {
    const angle = (-90 + idx * 72) * (Math.PI / 180)
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    }
  }

  const polygonPoints = axes
    .map((a, i) => {
      const p = getPoint(i, a.value)
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
    })
    .join(' ')

  return (
    <svg viewBox="0 0 280 256" className="mx-auto w-full max-w-[290px]" aria-label="ACTFL 5-axis rubric radar chart">
      {/* Concentric pentagons */}
      {levels.map((lv) => {
        const pts = axes
          .map((_, i) => {
            const p = getPoint(i, lv)
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
          })
          .join(' ')
        return (
          <polygon
            key={lv}
            points={pts}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={lv === 100 ? '1.2' : '0.9'}
          />
        )
      })}

      {/* Spokes */}
      {axes.map((_, i) => {
        const p = getPoint(i, 100)
        return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="#e2e8f0" strokeWidth="1" />
      })}

      {/* Value polygon */}
      <polygon
        points={polygonPoints}
        fill="rgba(234, 88, 12, 0.16)"
        stroke="#EA580C"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />

      {/* Data dots */}
      {axes.map((a, i) => {
        const p = getPoint(i, a.value)
        return (
          <circle
            key={a.key}
            cx={p.x}
            cy={p.y}
            r="4"
            fill="#EA580C"
            stroke="#ffffff"
            strokeWidth="1.8"
          />
        )
      })}

      {/* Labels */}
      {axes.map((a, i) => {
        const p = getPoint(i, 124)
        const anchor = i === 0 ? 'middle' : i === 1 || i === 2 ? 'start' : 'end'
        const dx = i === 0 ? 0 : i === 1 || i === 2 ? 2 : -2
        return (
          <g key={a.key}>
            <text
              x={p.x + dx}
              y={p.y - 3}
              textAnchor={anchor}
              className="fill-slate-700 text-[11px] font-semibold"
            >
              {a.label}
            </text>
            <text
              x={p.x + dx}
              y={p.y + 11}
              textAnchor={anchor}
              className="fill-orange-600 text-[11px] font-bold"
            >
              {a.value}점
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export const GrammarErrorBars: React.FC<{
  counts: Record<GrammarCategory, number>
  onSelectCategory?: (cat: GrammarCategory) => void
}> = ({ counts, onSelectCategory }) => {
  const maxCount = Math.max(1, ...Object.values(counts))

  return (
    <div className="space-y-3">
      {GRAMMAR_CATEGORY_LIST.map((cat) => {
        const meta = GRAMMAR_CATEGORIES[cat]
        const count = counts[cat] ?? 0
        const pct = count === 0 ? 0 : Math.max(8, Math.round((count / maxCount) * 100))

        return (
          <div key={cat} className="group">
            <div className="mb-1 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: meta.color }}
                />
                <span className="font-semibold text-slate-800">{meta.labelKo}</span>
                <span className="text-slate-400">{meta.labelEn}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`font-bold ${count > 0 ? 'text-slate-900' : 'text-slate-400'}`}>
                  {count}건
                </span>
                {onSelectCategory && count > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectCategory(cat)}
                    className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-orange-600 hover:bg-orange-50 transition-colors cursor-pointer"
                  >
                    집중 훈련 →
                  </button>
                )}
              </div>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  backgroundColor: meta.color,
                  opacity: count === 0 ? 0.15 : 0.9,
                }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
