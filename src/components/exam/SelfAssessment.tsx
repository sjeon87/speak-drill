import React, { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Square, Volume2 } from 'lucide-react'
import { SELF_ASSESSMENT_LEVELS } from '../../data/opicSurvey'
import { ttsService } from '../../services/tts'
import type { AppSettings } from '../../types'

interface SelfAssessmentProps {
  level: number
  mode: 'full' | 'mini'
  settings: AppSettings
  onChangeLevel: (level: number) => void
  onBack: () => void
  onNext: () => void
}

export const SelfAssessment: React.FC<SelfAssessmentProps> = ({
  level,
  mode,
  settings,
  onChangeLevel,
  onBack,
  onNext,
}) => {
  const [playingLevel, setPlayingLevel] = useState<number | null>(null)

  useEffect(() => {
    return () => {
      ttsService.stop()
    }
  }, [])

  const handlePlaySample = (lvl: number, text: string) => {
    if (playingLevel === lvl) {
      ttsService.stop()
      setPlayingLevel(null)
      return
    }
    setPlayingLevel(lvl)
    ttsService.speak(text, {
      voiceName: settings.ttsVoiceName,
      rate: settings.ttsRate,
      pitch: settings.ttsPitch,
      volume: settings.ttsVolume,
      onEnd: () => setPlayingLevel(null),
      onError: () => setPlayingLevel(null),
    })
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#2B333E] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="rounded bg-[#F26522] px-2.5 py-1 text-sm font-black tracking-wide">
              OPIc
            </span>
            <div>
              <h2 className="text-base font-bold">Self Assessment (자가 난이도 선택)</h2>
              <p className="text-xs text-slate-300">
                각 단계의 설명을 읽고 샘플 음성을 들어본 뒤, 본인에게 가장 알맞은 난이도를 선택하세요.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
            Step 2 / 3
          </span>
        </div>

        <div className="space-y-3 p-6">
          {SELF_ASSESSMENT_LEVELS.map((item) => {
            const selected = level === item.level
            const isPlaying = playingLevel === item.level
            return (
              <div
                key={item.level}
                onClick={() => onChangeLevel(item.level)}
                className={`flex cursor-pointer flex-col gap-3 rounded-xl border-2 p-4 transition-all sm:flex-row sm:items-center sm:justify-between ${
                  selected
                    ? 'border-[#F26522] bg-orange-50/50 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-black ${
                      selected
                        ? 'bg-[#F26522] text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Lv.{item.level}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{item.titleKo}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        예상 범위 {item.targetRange}
                      </span>
                      {mode === 'full' && (
                        <span className="rounded bg-orange-100/80 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
                          {item.questionCount}문항
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {item.descriptionKo}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handlePlaySample(item.level, item.sampleTextEn)
                  }}
                  className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    isPlaying
                      ? 'border-[#F26522] bg-[#F26522] text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {isPlaying ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      정지
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" />
                      샘플 듣기
                    </>
                  )}
                </button>
              </div>
            )
          })}

          <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
            <strong>실전 팁:</strong> IM2~AL 등급을 목표로 한다면 실제 시험과 동일하게{' '}
            <strong>Level 5</strong>를 선택한 뒤, 7번 문항 종료 후 나타나는{' '}
            <strong>난이도 재조정 화면</strong>에서 유지(5-5) 또는 상향(5-6)하는 전략이 가장 효과적입니다.
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={() => {
              ttsService.stop()
              onBack()
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            배경 설문으로
          </button>
          <button
            type="button"
            onClick={() => {
              ttsService.stop()
              onNext()
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F26522] px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-orange-600 cursor-pointer"
          >
            Next (마이크·오디오 점검)
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
