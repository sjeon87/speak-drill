import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mic,
  RefreshCw,
  Search,
  Shield,
  Smartphone,
  Terminal,
  Trash2,
  User,
  Volume2,
  XCircle,
} from 'lucide-react'
import { useDiagnosticLogs } from '../../hooks/useDiagnosticLogs'
import type { PwaState } from '../../hooks/usePwa'
import {
  clearLogs,
  copyTextToClipboard,
  formatDiagnosticReport,
  requestOpenLogViewer,
} from '../../services/logger'
import {
  fetchOpenRouterModels,
  formatModelPricePerM,
  isTranscriptionOnlyModel,
  RECOMMENDED_LLM_MODELS,
  RECOMMENDED_STT_MODELS,
  RECOMMENDED_TRANSCRIPTION_MODELS,
  testOpenRouterKey,
} from '../../services/openrouter'
import { clearAllUserData } from '../../services/storage'
import { ttsService } from '../../services/tts'
import { isBrowserSttSupported } from '../../services/webSpeechStt'
import type { AppSettings, OpenRouterModelInfo, TargetGrade } from '../../types'

interface SettingsViewProps {
  settings: AppSettings
  pwa: PwaState
  onChangeSettings: (next: AppSettings) => void
  onDataCleared: () => Promise<void>
  onOpenInstall: () => void
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  pwa,
  onChangeSettings,
  onDataCleared,
  onOpenInstall,
}) => {
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [catalogLlm, setCatalogLlm] = useState<OpenRouterModelInfo[]>([])
  const [catalogAudio, setCatalogAudio] = useState<OpenRouterModelInfo[]>([])
  const [catalogTranscription, setCatalogTranscription] = useState<OpenRouterModelInfo[]>([])
  const [catalogUpdatedAt, setCatalogUpdatedAt] = useState<string | null>(null)
  const [modelSearch, setModelSearch] = useState('')
  const [modelFetchError, setModelFetchError] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [logsCopied, setLogsCopied] = useState(false)
  const { logs, counts: logCounts } = useDiagnosticLogs()
  const latestErrorLog = useMemo(
    () => [...logs].reverse().find((entry) => entry.level === 'error') ?? null,
    [logs],
  )

  const browserSttAvailable = isBrowserSttSupported()

  const handleLoadOpenRouterCatalog = useCallback(async () => {
    setLoadingModels(true)
    setModelFetchError(null)
    try {
      const { allModels, audioModels, transcriptionModels } = await fetchOpenRouterModels(
        settings.openRouterApiKey,
      )
      setCatalogLlm(allModels)
      setCatalogAudio(audioModels)
      setCatalogTranscription(transcriptionModels)
      setCatalogUpdatedAt(new Date().toLocaleTimeString('ko-KR'))
    } catch (err) {
      setModelFetchError(err instanceof Error ? err.message : '모델 목록 조회 실패')
    } finally {
      setLoadingModels(false)
    }
  }, [settings.openRouterApiKey])

  useEffect(() => {
    const unsub = ttsService.subscribeVoicesChanged((list) => {
      setVoices(list)
    })
    return () => {
      unsub()
      ttsService.stop()
    }
  }, [])

  // Auto-load live OpenRouter catalog once when opening Settings
  useEffect(() => {
    let active = true
    fetchOpenRouterModels()
      .then(({ allModels, audioModels, transcriptionModels }) => {
        if (!active) return
        setCatalogLlm(allModels)
        setCatalogAudio(audioModels)
        setCatalogTranscription(transcriptionModels)
        setCatalogUpdatedAt(new Date().toLocaleTimeString('ko-KR'))
      })
      .catch(() => {
        // Offline or network blocked: fall back quietly to curated latest presets
      })
    return () => {
      active = false
    }
  }, [])

  const filteredCatalogLlm = useMemo(() => {
    const q = modelSearch.trim().toLowerCase()
    if (!q) return catalogLlm
    return catalogLlm.filter(
      (m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q),
    )
  }, [catalogLlm, modelSearch])

  const filteredCatalogAudio = useMemo(() => {
    const q = modelSearch.trim().toLowerCase()
    if (!q) return catalogAudio
    return catalogAudio.filter(
      (m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q),
    )
  }, [catalogAudio, modelSearch])

  const filteredCatalogTranscription = useMemo(() => {
    const q = modelSearch.trim().toLowerCase()
    if (!q) return catalogTranscription
    return catalogTranscription.filter(
      (m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q),
    )
  }, [catalogTranscription, modelSearch])

  const isSelectedSttTranscription = useMemo(() => {
    const id = settings.sttModel.trim().toLowerCase()
    if (!id) return false
    if (catalogTranscription.some((m) => m.id.toLowerCase() === id)) return true
    if (catalogAudio.some((m) => m.id.toLowerCase() === id)) return false
    return isTranscriptionOnlyModel(settings.sttModel)
  }, [settings.sttModel, catalogTranscription, catalogAudio])

  const update = (patch: Partial<AppSettings>) => {
    onChangeSettings({ ...settings, ...patch })
  }

  const handleTestConnection = async () => {
    setTesting(true)
    setTestResult(null)
    const res = await testOpenRouterKey(settings)
    setTestResult(res)
    setTesting(false)
  }

  const handlePreviewVoice = () => {
    ttsService.speak(
      "Hi there! I'm Ava, your OPIc interviewer. Let's start the interview now. Tell me something about yourself.",
      {
        voiceName: settings.ttsVoiceName,
        rate: settings.ttsRate,
        pitch: settings.ttsPitch,
        volume: settings.ttsVolume,
      },
    )
  }

  const handleClearAll = async () => {
    await clearAllUserData()
    setConfirmReset(false)
    await onDataCleared()
  }

  const handleQuickCopyLogs = async () => {
    const ok = await copyTextToClipboard(formatDiagnosticReport(logs))
    if (ok) {
      setLogsCopied(true)
      window.setTimeout(() => setLogsCopied(false), 2200)
    } else {
      requestOpenLogViewer()
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
          설정 (OpenRouter BYOK · STT · OS TTS)
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          API 키와 모델, 음성 인식(STT) 방식, OS/브라우저 기본 TTS 음성을 설정합니다. 모든 키와 기록은 오직 내 브라우저에만 저장됩니다.
        </p>
      </div>

      {/* ===== 1. OpenRouter BYOK ===== */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#F26522]">
              <KeyRound className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">OpenRouter BYOK 설정</h3>
              <p className="text-xs text-slate-500">
                LLM(채점·약점 분석·스크립트·문법)과 Audio STT 모두 OpenRouter API 키 하나로 동작합니다.
              </p>
            </div>
          </div>

          <a
            href="https://openrouter.ai/keys"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-bold text-orange-600 hover:underline"
          >
            OpenRouter 키 발급받기 ↗
          </a>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            OpenRouter API Key
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={settings.openRouterApiKey}
                onChange={(e) => update({ openRouterApiKey: e.target.value })}
                placeholder="sk-or-v1-..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 font-mono text-sm focus:border-[#F26522] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <button
              type="button"
              disabled={testing || !settings.openRouterApiKey.trim()}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:bg-slate-300 cursor-pointer"
            >
              {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : '연결 테스트'}
            </button>
          </div>
          <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-400">
            <Shield className="h-3.5 w-3.5 text-emerald-500" />
            키는 브라우저 localStorage에만 저장되며, OpenRouter 공식 API 엔드포인트 외 어디에도 전송되지 않습니다.
          </p>

          {testResult && (
            <div
              className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                testResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {testResult.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{testResult.message}</span>
              </div>
              {!testResult.ok && (
                <button
                  type="button"
                  onClick={requestOpenLogViewer}
                  className="shrink-0 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  로그 보기
                </button>
              )}
            </div>
          )}
        </div>

        {/* Model Selection */}
        <div className="space-y-4 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-slate-800">모델 선택 (LLM / STT)</span>
              {catalogUpdatedAt && (
                <span className="ml-2 text-[11px] text-emerald-600 font-medium">
                  실시간 카탈로그 동기화 ({catalogLlm.length}개 · 오디오 {catalogAudio.length}개 · 전용 STT{' '}
                  {catalogTranscription.length}개 · {catalogUpdatedAt})
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={loadingModels}
              onClick={handleLoadOpenRouterCatalog}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${loadingModels ? 'animate-spin' : ''}`} />
              최신 모델 새로고침
            </button>
          </div>

          {catalogLlm.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                placeholder="OpenRouter 전체 모델 검색 (예: gemini-4, claude, gpt-6, whisper, voxtral, audio)..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs focus:border-[#F26522] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          {modelFetchError && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-rose-600">
              <span>{modelFetchError}</span>
              <button
                type="button"
                onClick={requestOpenLogViewer}
                className="shrink-0 rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                로그 보기
              </button>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {/* LLM Model */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                LLM 모델 (채점 · 약점 분석 · 스크립트 · 문법 코칭)
              </label>
              <select
                value={
                  RECOMMENDED_LLM_MODELS.some((m) => m.id === settings.llmModel) ||
                  filteredCatalogLlm.some((m) => m.id === settings.llmModel)
                    ? settings.llmModel
                    : '__custom__'
                }
                onChange={(e) => {
                  if (e.target.value !== '__custom__') update({ llmModel: e.target.value })
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#F26522] focus:outline-none"
              >
                <optgroup label="추천 최신 모델">
                  {RECOMMENDED_LLM_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
                {filteredCatalogLlm.length > 0 && (
                  <optgroup label={`OpenRouter 실시간 카탈로그 (${filteredCatalogLlm.length})`}>
                    {filteredCatalogLlm.map((m) => {
                      const price = formatModelPricePerM(m.pricing)
                      return (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.id}){price ? ` · ${price}` : ''}
                        </option>
                      )
                    })}
                  </optgroup>
                )}
                <option value="__custom__">직접 모델 ID 입력</option>
              </select>
              <input
                type="text"
                value={settings.llmModel}
                onChange={(e) => update({ llmModel: e.target.value })}
                placeholder="예: google/gemini-3.8-flash"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs focus:border-[#F26522] focus:bg-white focus:outline-none"
              />
            </div>

            {/* STT Engine & Audio Model */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                STT (음성 인식) 모델 — 멀티모달 오디오 · Whisper 등 전용 STT 지원
              </label>
              <select
                value={
                  RECOMMENDED_STT_MODELS.some((m) => m.id === settings.sttModel) ||
                  RECOMMENDED_TRANSCRIPTION_MODELS.some((m) => m.id === settings.sttModel) ||
                  filteredCatalogAudio.some((m) => m.id === settings.sttModel) ||
                  filteredCatalogTranscription.some((m) => m.id === settings.sttModel)
                    ? settings.sttModel
                    : '__custom__'
                }
                onChange={(e) => {
                  if (e.target.value !== '__custom__') update({ sttModel: e.target.value })
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#F26522] focus:outline-none"
              >
                <optgroup label="추천 멀티모달 Audio STT (원음·문법오류 보존 추천)">
                  {RECOMMENDED_STT_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="추천 전용 전사 STT (Whisper 등 · /audio/transcriptions)">
                  {RECOMMENDED_TRANSCRIPTION_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
                {filteredCatalogAudio.length > 0 && (
                  <optgroup label={`OpenRouter 멀티모달 오디오 모델 (${filteredCatalogAudio.length})`}>
                    {filteredCatalogAudio.map((m) => {
                      const price = formatModelPricePerM(m.pricing)
                      return (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.id}){price ? ` · ${price}` : ''}
                        </option>
                      )
                    })}
                  </optgroup>
                )}
                {filteredCatalogTranscription.length > 0 && (
                  <optgroup label={`OpenRouter 전용 전사 STT 모델 (${filteredCatalogTranscription.length})`}>
                    {filteredCatalogTranscription.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.id})
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="__custom__">직접 오디오/STT 모델 ID 입력</option>
              </select>
              <input
                type="text"
                value={settings.sttModel}
                onChange={(e) => update({ sttModel: e.target.value })}
                placeholder="예: google/gemini-3.8-flash 또는 openai/whisper-large-v3-turbo"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs focus:border-[#F26522] focus:bg-white focus:outline-none"
              />
              {settings.sttModel.trim() && (
                <p className="text-[11px] leading-relaxed text-slate-500">
                  {isSelectedSttTranscription ? (
                    <>
                      <span className="mr-1.5 inline-block rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700">
                        /audio/transcriptions
                      </span>
                      전용 전사 API로 자동 요청됩니다. (참고: Whisper 등 전용 STT는 사소한 문법 실수를 자연스럽게 보정할 수 있어, 문법 오류 정밀 감지에는 멀티모달 오디오 모델을 권장합니다.)
                    </>
                  ) : (
                    <>
                      <span className="mr-1.5 inline-block rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                        /chat/completions
                      </span>
                      멀티모달 오디오 API로 요청되어 문법 실수와 필러를 보정 없이 원음 그대로 전사합니다.
                    </>
                  )}
                </p>
              )}
            </div>
          </div>

          {/* STT Engine Mode Switch */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-800">
              <Mic className="h-4 w-4 text-[#F26522]" />
              STT 엔진 방식 선택
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <label
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${
                  settings.sttEngine === 'openrouter'
                    ? 'border-[#F26522] bg-white shadow-2xs'
                    : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <input
                  type="radio"
                  name="sttEngine"
                  checked={settings.sttEngine === 'openrouter'}
                  onChange={() => update({ sttEngine: 'openrouter' })}
                  className="mt-0.5 accent-[#F26522]"
                />
                <div>
                  <div className="font-extrabold text-slate-900">
                    OpenRouter Audio STT (BYOK · 추천)
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                    16kHz WAV 녹음을 선택한 모델에 맞춰 멀티모달 오디오 API 또는 전용 전사 API(Whisper 등)로 자동 전송해 전사합니다.
                  </p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${
                  settings.sttEngine === 'browser'
                    ? 'border-[#F26522] bg-white shadow-2xs'
                    : 'border-slate-200 bg-slate-50/70'
                } ${!browserSttAvailable ? 'opacity-60' : ''}`}
              >
                <input
                  type="radio"
                  name="sttEngine"
                  disabled={!browserSttAvailable}
                  checked={settings.sttEngine === 'browser'}
                  onChange={() => update({ sttEngine: 'browser' })}
                  className="mt-0.5 accent-[#F26522]"
                />
                <div>
                  <div className="font-extrabold text-slate-900">
                    브라우저 내장 Web Speech STT (무료)
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                    {browserSttAvailable
                      ? 'API 비용 없이 실시간으로 영어를 인식합니다. (Chrome/Safari 지원)'
                      : '현재 브라우저에서는 Web Speech STT를 지원하지 않습니다.'}
                  </p>
                </div>
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* ===== 2. OS / Browser Native TTS Settings ===== */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Volume2 className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                OS / 브라우저 기본 TTS 설정 (면접관 Ava 음성)
              </h3>
              <p className="text-xs text-slate-500">
                별도 유료 TTS 없이 기기(macOS/Windows/브라우저)에 내장된 고품질 영어 음성을 사용합니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePreviewVoice}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B333E] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Ava 음성 미리듣기
          </button>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            영어 음성 선택 ({voices.length}개 감지됨)
          </label>
          <select
            value={settings.ttsVoiceName}
            onChange={(e) => update({ ttsVoiceName: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#F26522] focus:outline-none"
          >
            <option value="">자동 추천 (Ava 최적 영어 음성 자동 선택)</option>
            {voices.map((v) => (
              <option key={`${v.name}_${v.lang}`} value={v.name}>
                {v.name} ({v.lang}){v.localService ? ' · OS 기본' : ' · 온라인'}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
              <span>말하기 속도 (Rate)</span>
              <span className="text-orange-600">{settings.ttsRate.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.65}
              max={1.3}
              step={0.05}
              value={settings.ttsRate}
              onChange={(e) => update({ ttsRate: Number(e.target.value) })}
              className="w-full accent-[#F26522]"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
              <span>음높이 (Pitch)</span>
              <span className="text-orange-600">{settings.ttsPitch.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.25}
              step={0.05}
              value={settings.ttsPitch}
              onChange={(e) => update({ ttsPitch: Number(e.target.value) })}
              className="w-full accent-[#F26522]"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
              <span>볼륨 (Volume)</span>
              <span className="text-orange-600">{Math.round(settings.ttsVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1.0}
              step={0.05}
              value={settings.ttsVolume}
              onChange={(e) => update({ ttsVolume: Number(e.target.value) })}
              className="w-full accent-[#F26522]"
            />
          </div>
        </div>
      </section>

      {/* ===== 3. Candidate Profile & Target Grade ===== */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <User className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">응시자 프로필 & 목표 등급</h3>
            <p className="text-xs text-slate-500">
              모의시험 업그레이드 모범 답안과 스크립트 생성의 난이도 기준이 됩니다.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              응시자 이름 (시험 화면 표시용)
            </label>
            <input
              type="text"
              value={settings.candidateName}
              onChange={(e) => update({ candidateName: e.target.value })}
              placeholder="예: Minji Kim"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#F26522] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">목표 OPIc 등급</label>
            <div className="grid grid-cols-4 gap-2">
              {(['IM2', 'IM3', 'IH', 'AL'] as TargetGrade[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => update({ targetGrade: g })}
                  className={`rounded-xl border py-2.5 text-xs font-extrabold transition-colors cursor-pointer ${
                    settings.targetGrade === g
                      ? 'border-[#F26522] bg-[#F26522] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ===== 4. PWA App Install & Offline Cache ===== */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Smartphone className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                PWA 앱 설치 & 오프라인 지원
              </h3>
              <p className="text-xs text-slate-500">
                홈 화면/데스크톱에 앱으로 설치하면 전체 화면으로 빠르게 실행되고, 오프라인에서도 문법 퀴즈·치트시트·저장된 스크립트/리포트를 복습할 수 있습니다.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pwa.isInstalled ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" /> 앱 모드로 실행 중
              </span>
            ) : pwa.canInstall || pwa.isIosSafari ? (
              <button
                type="button"
                onClick={onOpenInstall}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F26522] px-4 py-2 text-xs font-extrabold text-white hover:bg-orange-600 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                앱으로 설치하기
              </button>
            ) : (
              <span className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600">
                브라우저 주소창/메뉴에서 앱 설치 가능
              </span>
            )}

            {pwa.hasUpdate ? (
              <button
                type="button"
                onClick={pwa.applyUpdate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />새 버전 즉시 적용
              </button>
            ) : pwa.swRegistered ? (
              <button
                type="button"
                onClick={() => pwa.checkForUpdates()}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                업데이트 확인
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-[11px]">
          <span
            className={`rounded-full px-2.5 py-1 font-semibold ${
              pwa.swRegistered
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            Service Worker: {pwa.swRegistered ? '활성 (오프라인 캐시 준비됨)' : '개발 모드 (프로덕션 배포 시 자동 활성)'}
          </span>
          <span
            className={`rounded-full px-2.5 py-1 font-semibold ${
              pwa.isOffline ? 'bg-amber-100 text-amber-800' : 'bg-sky-50 text-sky-700'
            }`}
          >
            네트워크: {pwa.isOffline ? '오프라인' : '온라인'}
          </span>
        </div>
      </section>

      {/* ===== 5. Diagnostic Logs (Troubleshooting & Copy) ===== */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Terminal className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                진단 로그 (문제 해결 · 복사)
              </h3>
              <p className="text-xs text-slate-500">
                API 오류, 마이크 녹음, 음성 재생(TTS), 런타임 오류를 자동 기록합니다. 문제가 생기면 로그를 복사해 전달하세요. (API 키 자동 마스킹)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={requestOpenLogViewer}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Terminal className="h-3.5 w-3.5" />
              진단 로그 보기
            </button>

            <button
              type="button"
              onClick={handleQuickCopyLogs}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer ${
                logsCopied
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-[#F26522] hover:bg-orange-600'
              }`}
            >
              {logsCopied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  로그 복사됨!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  전체 로그 복사
                </>
              )}
            </button>

            <button
              type="button"
              disabled={logs.length === 0}
              onClick={() => clearLogs()}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              비우기
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
            전체 {logCounts.total}건
          </span>
          <span
            className={`rounded-full px-2.5 py-1 font-semibold ${
              logCounts.error > 0
                ? 'bg-rose-100 text-rose-800'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            오류 {logCounts.error}건
          </span>
          <span
            className={`rounded-full px-2.5 py-1 font-semibold ${
              logCounts.warn > 0
                ? 'bg-amber-100 text-amber-800'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            경고 {logCounts.warn}건
          </span>
        </div>

        {latestErrorLog && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-900">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-rose-700">
              <span>
                최근 오류 [{latestErrorLog.category}] ·{' '}
                {new Date(latestErrorLog.timestamp).toLocaleString('ko-KR')}
              </span>
              <button
                type="button"
                onClick={requestOpenLogViewer}
                className="underline hover:text-rose-900 cursor-pointer"
              >
                상세 보기
              </button>
            </div>
            <p className="mt-1 break-words font-medium">{latestErrorLog.message}</p>
          </div>
        )}
      </section>

      {/* ===== 6. Local Data Management ===== */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">학습 데이터 초기화</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              저장된 모의시험 기록, 녹음 오디오, 스크립트, 문법 훈련 통계를 모두 삭제합니다. (API 키 설정은 유지)
            </p>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              학습 기록 전체 초기화
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
              >
                정말 모두 삭제
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
