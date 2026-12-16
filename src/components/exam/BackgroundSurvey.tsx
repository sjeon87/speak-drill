import React from 'react'
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import {
  countPart4Selections,
  HOBBY_OPTIONS,
  LEISURE_OPTIONS,
  OCCUPATION_OPTIONS,
  PRESET_SURVEYS,
  RESIDENCE_OPTIONS,
  SPORTS_OPTIONS,
  STUDENT_OPTIONS,
  TRAVEL_OPTIONS,
} from '../../data/opicSurvey'
import type { BackgroundSurveyData } from '../../types'

interface BackgroundSurveyProps {
  survey: BackgroundSurveyData
  onChange: (next: BackgroundSurveyData) => void
  onBack: () => void
  onNext: () => void
}

export const BackgroundSurvey: React.FC<BackgroundSurveyProps> = ({
  survey,
  onChange,
  onBack,
  onNext,
}) => {
  const totalPart4 = countPart4Selections(survey)
  const isValid =
    Boolean(survey.occupation) &&
    Boolean(survey.isStudent) &&
    Boolean(survey.residence) &&
    totalPart4 >= 12

  const toggleMulti = (
    field: 'leisure' | 'hobbies' | 'sports' | 'travel',
    id: string,
  ) => {
    const current = survey[field]
    // Exclusive rule for 'no_sports' in sports section, just like real OPIc
    if (field === 'sports') {
      if (id === 'no_sports') {
        onChange({ ...survey, sports: current.includes('no_sports') ? [] : ['no_sports'] })
        return
      }
      const cleaned = current.filter((x) => x !== 'no_sports')
      const exists = cleaned.includes(id)
      onChange({
        ...survey,
        sports: exists ? cleaned.filter((x) => x !== id) : [...cleaned, id],
      })
      return
    }

    const exists = current.includes(id)
    onChange({
      ...survey,
      [field]: exists ? current.filter((x) => x !== id) : [...current, id],
    })
  }

  return (
    <div className="mx-auto max-w-4xl">
      {/* Authentic OPIc Console Header */}
      <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#2B333E] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="rounded bg-[#F26522] px-2.5 py-1 text-sm font-black tracking-wide">
              OPIc
            </span>
            <div>
              <h2 className="text-base font-bold">Background Survey (배경 설문)</h2>
              <p className="text-xs text-slate-300">
                실제 오픽 시험과 동일하게 선택한 항목을 바탕으로 맞춤형 질문이 출제됩니다.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-full bg-white/10 px-3 py-1 font-semibold">
              Step 1 / 3
            </span>
          </div>
        </div>

        {/* Quick Strategy Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-orange-50/70 px-6 py-3">
          <div className="flex items-center gap-2 text-xs font-medium text-orange-900">
            <Sparkles className="h-4 w-4 text-[#F26522]" />
            <span>빠른 선택: 실제 수험생들이 자주 쓰는 전략 서베이 조합</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(PRESET_SURVEYS) as Array<'office' | 'student'>).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => onChange(structuredClone(PRESET_SURVEYS[key].data))}
                className="rounded-lg border border-orange-200 bg-white px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100/70 transition-colors cursor-pointer"
              >
                {PRESET_SURVEYS[key].label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-7 p-6">
          {/* Part 1: Occupation */}
          <section>
            <h3 className="mb-3 text-sm font-bold text-slate-900">
              Part 1. 현재 귀하는 어느 분야에 종사하고 계십니까?
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {OCCUPATION_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-all ${
                    survey.occupation === opt.id
                      ? 'border-[#F26522] bg-orange-50/60 font-semibold text-slate-900'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="occupation"
                    checked={survey.occupation === opt.id}
                    onChange={() => onChange({ ...survey, occupation: opt.id })}
                    className="accent-[#F26522]"
                  />
                  <span>{opt.labelKo}</span>
                </label>
              ))}
            </div>
          </section>

          {/* Part 2: Student */}
          <section>
            <h3 className="mb-3 text-sm font-bold text-slate-900">
              Part 2. 현재 귀하는 학생입니까?
            </h3>
            <div className="grid gap-2 sm:grid-cols-3">
              {STUDENT_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-all ${
                    survey.isStudent === opt.id
                      ? 'border-[#F26522] bg-orange-50/60 font-semibold text-slate-900'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="isStudent"
                    checked={survey.isStudent === opt.id}
                    onChange={() => onChange({ ...survey, isStudent: opt.id })}
                    className="accent-[#F26522]"
                  />
                  <span>{opt.labelKo}</span>
                </label>
              ))}
            </div>
          </section>

          {/* Part 3: Residence */}
          <section>
            <h3 className="mb-3 text-sm font-bold text-slate-900">
              Part 3. 현재 귀하는 어디에 살고 계십니까?
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {RESIDENCE_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-all ${
                    survey.residence === opt.id
                      ? 'border-[#F26522] bg-orange-50/60 font-semibold text-slate-900'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="residence"
                    checked={survey.residence === opt.id}
                    onChange={() => onChange({ ...survey, residence: opt.id })}
                    className="accent-[#F26522]"
                  />
                  <span>{opt.labelKo}</span>
                </label>
              ))}
            </div>
          </section>

          {/* Part 4: 4 Categories (Minimum 12 selections total) */}
          <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Part 4. 여가 활동 · 취미 · 운동 · 휴가/출장 (총 12개 이상 선택)
                </h3>
                <p className="text-xs text-slate-500">
                  실제 오픽 규정과 동일하게 아래 4개 영역을 합쳐 최소 12개 이상 선택해야 다음 단계로 이동합니다.
                </p>
              </div>
              <div
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  totalPart4 >= 12
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {totalPart4 >= 12 ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5" />
                )}
                <span>
                  {totalPart4} / 12개 이상 선택됨
                </span>
              </div>
            </div>

            <div className="space-y-5">
              {[
                { title: '4-1. 여가 활동 (Leisure)', field: 'leisure' as const, options: LEISURE_OPTIONS },
                { title: '4-2. 취미 및 관심사 (Hobbies)', field: 'hobbies' as const, options: HOBBY_OPTIONS },
                { title: '4-3. 운동 (Sports)', field: 'sports' as const, options: SPORTS_OPTIONS },
                { title: '4-4. 휴가 및 출장 (Travel)', field: 'travel' as const, options: TRAVEL_OPTIONS },
              ].map((group) => (
                <div key={group.field}>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                    {group.title} ({survey[group.field].length})
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {group.options.map((opt) => {
                      const selected = survey[group.field].includes(opt.id)
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleMulti(group.field, opt.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                            selected
                              ? 'border-[#F26522] bg-[#F26522] text-white shadow-xs'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {opt.labelKo}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            이전
          </button>

          <button
            type="button"
            disabled={!isValid}
            onClick={onNext}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F26522] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:bg-slate-300 cursor-pointer"
          >
            Next (자가 난이도 선택)
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
