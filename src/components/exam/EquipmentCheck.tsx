import React, { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronLeft,
  Mic,
  Play,
  Square,
  Volume2,
  AlertTriangle,
} from 'lucide-react'
import { VoiceRecorder, playCueBeep } from '../../services/audioRecorder'
import { logger, requestOpenLogViewer } from '../../services/logger'
import { ttsService } from '../../services/tts'
import type { AppSettings } from '../../types'
import { AvaAvatar } from '../common/AvaAvatar'

interface EquipmentCheckProps {
  settings: AppSettings
  onUpdateVolume: (vol: number) => void
  onBack: () => void
  onStartExam: () => void
}

export const EquipmentCheck: React.FC<EquipmentCheckProps> = ({
  settings,
  onUpdateVolume,
  onBack,
  onStartExam,
}) => {
  const [avaSpeaking, setAvaSpeaking] = useState(false)
  const [audioTested, setAudioTested] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [micLevel, setMicLevel] = useState(0)
  const [testAudioUrl, setTestAudioUrl] = useState<string | null>(null)
  const [micTested, setMicTested] = useState(false)
  const [micError, setMicError] = useState<string | null>(null)

  const recorderRef = useRef<VoiceRecorder | null>(null)

  useEffect(() => {
    return () => {
      ttsService.stop()
      recorderRef.current?.cancel().catch(() => {})
      if (testAudioUrl) URL.revokeObjectURL(testAudioUrl)
    }
  }, [testAudioUrl])

  const handleTestAvaVoice = () => {
    setAvaSpeaking(true)
    ttsService.speak(
      'Hello! My name is Ava, and I will be your interviewer today. If you can hear my voice clearly, please test your microphone next.',
      {
        voiceName: settings.ttsVoiceName,
        rate: settings.ttsRate,
        pitch: settings.ttsPitch,
        volume: settings.ttsVolume,
        onEnd: () => {
          setAvaSpeaking(false)
          setAudioTested(true)
        },
        onError: (err) => {
          logger.error('TTS', `장비 점검 Ava 음성 재생 실패: ${err}`)
          setAvaSpeaking(false)
        },
      },
    )
  }

  const handleToggleMicTest = async () => {
    setMicError(null)
    if (isRecording) {
      try {
        const res = await recorderRef.current?.stop()
        setIsRecording(false)
        setMicLevel(0)
        if (res) {
          if (testAudioUrl) URL.revokeObjectURL(testAudioUrl)
          setTestAudioUrl(URL.createObjectURL(res.wavBlob))
          setMicTested(true)
        }
      } catch (err) {
        logger.error('Audio', '장비 점검 마이크 녹음 종료 오류', err)
        setIsRecording(false)
        setMicError(err instanceof Error ? err.message : '녹음 종료 오류')
      }
      return
    }

    try {
      ttsService.stop()
      setAvaSpeaking(false)
      playCueBeep('start')
      const recorder = new VoiceRecorder()
      recorderRef.current = recorder
      await recorder.start((lvl) => setMicLevel(lvl))
      setIsRecording(true)
    } catch (err) {
      logger.error('Audio', '장비 점검 마이크 시작 실패', err)
      setIsRecording(false)
      setMicError(
        err instanceof Error
          ? `마이크 권한을 허용해 주세요: ${err.message}`
          : '마이크에 접근할 수 없습니다.',
      )
    }
  }

  const segments = 20

  return (
    <div className="mx-auto max-w-4xl">
      <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#2B333E] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="rounded bg-[#F26522] px-2.5 py-1 text-sm font-black tracking-wide">
              OPIc
            </span>
            <div>
              <h2 className="text-base font-bold">Orientation & Equipment Check (장비 점검)</h2>
              <p className="text-xs text-slate-300">
                실제 시험 시작 전 OS/브라우저 음성 출력(TTS)과 마이크 입력을 확인하세요.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
            Step 3 / 3
          </span>
        </div>

        <div className="grid gap-6 p-6 md:grid-cols-2">
          {/* Step 1: Speaker / Ava TTS Check */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">1. 면접관(Ava) 음성 확인</h3>
              {audioTested && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> 확인 완료
                </span>
              )}
            </div>

            <AvaAvatar isSpeaking={avaSpeaking} statusText="Audio Check" compact />

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleTestAvaVoice}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2B333E] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Volume2 className="h-4 w-4" />
                {avaSpeaking ? '재생 중...' : 'Ava 음성 테스트'}
              </button>
              <div className="flex flex-1 items-center gap-2">
                <span className="text-xs text-slate-500">볼륨</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={settings.ttsVolume}
                  onChange={(e) => onUpdateVolume(Number(e.target.value))}
                  className="w-full accent-[#F26522]"
                />
              </div>
            </div>
          </div>

          {/* Step 2: Mic Recording & Playback Check */}
          <div className="flex flex-col justify-between space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">2. 마이크 녹음 테스트</h3>
                {micTested && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> 확인 완료
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                아래 녹음 버튼을 누르고 영어로 짧게 말해 보세요. (예:{' '}
                <em>"Hello Ava, testing my microphone one two three."</em>)
              </p>

              {/* LED VU Meter */}
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                  <span className={isRecording ? 'text-red-600' : 'text-slate-500'}>
                    {isRecording ? '● RECORDING...' : 'MICROPHONE INPUT LEVEL'}
                  </span>
                  <span className="text-slate-400">{micLevel}%</span>
                </div>
                <div className="flex gap-1">
                  {Array.from({ length: segments }).map((_, i) => {
                    const threshold = ((i + 1) / segments) * 100
                    const lit = micLevel >= threshold
                    const color =
                      i >= 16 ? 'bg-red-500' : i >= 12 ? 'bg-amber-400' : 'bg-emerald-500'
                    return (
                      <div
                        key={i}
                        className={`h-4 flex-1 rounded-xs transition-colors ${
                          lit ? color : 'bg-slate-200'
                        }`}
                      />
                    )
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={handleToggleMicTest}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold text-white transition-colors cursor-pointer ${
                  isRecording
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#F26522] hover:bg-orange-600'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    녹음 중지 및 확인
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    마이크 테스트 녹음 시작
                  </>
                )}
              </button>

              {micError && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{micError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={requestOpenLogViewer}
                    className="shrink-0 rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    로그 보기
                  </button>
                </div>
              )}

              {testAudioUrl && (
                <div className="space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5">
                  <span className="text-[11px] font-semibold text-emerald-800">
                    녹음된 테스트 음성 재생:
                  </span>
                  <audio controls src={testAudioUrl} className="h-8 w-full" />
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3 text-[11px] leading-relaxed text-slate-600">
              <strong className="text-slate-800">실전 시험 규칙 안내:</strong>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                <li>각 질문 재생이 끝나면 비프음 후 <strong>자동으로 녹음이 시작</strong>됩니다.</li>
                <li>질문 다시 듣기(<strong>Replay</strong>)는 재생 종료 후 <strong>5초 이내 1회만</strong> 가능합니다.</li>
                <li>답변을 마치면 우측 하단 <strong>Next</strong> 버튼을 눌러 다음 문항으로 넘어갑니다.</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={() => {
              ttsService.stop()
              recorderRef.current?.cancel().catch(() => {})
              onBack()
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            난이도 선택으로
          </button>

          <button
            type="button"
            onClick={() => {
              ttsService.stop()
              recorderRef.current?.cancel().catch(() => {})
              onStartExam()
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F26522] px-7 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-orange-600 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            Begin Test (실전 시험 시작)
          </button>
        </div>
      </div>
    </div>
  )
}
