import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  Plus,
  Save,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react'
import { ALL_SCRIPT_TOPICS, QUESTION_TYPE_LABELS } from '../../data/opicQuestions'
import { VoiceRecorder } from '../../services/audioRecorder'
import { logger, requestOpenLogViewer } from '../../services/logger'
import { openRouterChatJson, transcribeAudioViaOpenRouter } from '../../services/openrouter'
import { buildScriptGenerationMessages } from '../../services/opicPrompts'
import { ttsService } from '../../services/tts'
import { BrowserSpeechStt } from '../../services/webSpeechStt'
import type {
  AppSettings,
  ExamQuestionType,
  OpicScript,
  ScriptGrammarCheckpoint,
  ScriptKeyExpression,
  ScriptSentencePair,
  TargetGrade,
} from '../../types'
import { GRAMMAR_CATEGORIES } from '../../types'

interface ScriptStudioProps {
  settings: AppSettings
  scripts: OpicScript[]
  initialTopicHint?: string
  initialPromptHint?: string
  onSaveScript: (script: OpicScript) => void
  onUpdateScript: (script: OpicScript) => void
  onDeleteScript: (id: string) => void
  onGoToSettings: () => void
}

interface GeneratedScriptPayload {
  title: string
  estimatedDurationSec: number
  sentences: ScriptSentencePair[]
  keyExpressions: ScriptKeyExpression[]
  grammarCheckpoints: ScriptGrammarCheckpoint[]
}

const GRAMMAR_CLOZE_WORDS = new Set([
  'a',
  'an',
  'the',
  'in',
  'on',
  'at',
  'to',
  'for',
  'during',
  'with',
  'about',
  'from',
  'into',
  'of',
  'was',
  'were',
  'went',
  'had',
  'did',
  'have',
  'has',
  'is',
  'are',
  'used',
])

function computeWordMatchScore(target: string, spoken: string): {
  pct: number
  missingWords: string[]
} {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9'\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)

  const targetWords = norm(target)
  const spokenSet = new Set(norm(spoken))
  if (targetWords.length === 0) return { pct: 0, missingWords: [] }

  let hits = 0
  const missing: string[] = []
  for (const w of targetWords) {
    if (spokenSet.has(w)) {
      hits++
    } else if (w.length > 2 && !missing.includes(w)) {
      missing.push(w)
    }
  }
  return {
    pct: Math.round((hits / targetWords.length) * 100),
    missingWords: missing.slice(0, 12),
  }
}

export const ScriptStudio: React.FC<ScriptStudioProps> = ({
  settings,
  scripts,
  initialTopicHint,
  initialPromptHint,
  onSaveScript,
  onUpdateScript,
  onDeleteScript,
  onGoToSettings,
}) => {
  const [selectedTopicId, setSelectedTopicId] = useState<string>(() => {
    if (initialTopicHint) {
      const match = ALL_SCRIPT_TOPICS.find(
        (t) =>
          t.topicLabelKo.includes(initialTopicHint) ||
          initialTopicHint.includes(t.topicLabelKo),
      )
      if (match) return match.topicId
    }
    return ALL_SCRIPT_TOPICS[0].topicId
  })

  const selectedTopic = useMemo(
    () => ALL_SCRIPT_TOPICS.find((t) => t.topicId === selectedTopicId) ?? ALL_SCRIPT_TOPICS[0],
    [selectedTopicId],
  )

  const availableTypes = useMemo(() => {
    const keys = Object.keys(selectedTopic.samplePrompts) as ExamQuestionType[]
    return keys.length > 0 ? keys : (['description', 'routine', 'past_experience'] as ExamQuestionType[])
  }, [selectedTopic])

  const [questionType, setQuestionType] = useState<ExamQuestionType>(availableTypes[0])
  const [questionPrompt, setQuestionPrompt] = useState<string>(
    initialPromptHint ||
      selectedTopic.samplePrompts[availableTypes[0]] ||
      'Tell me about your favorite experience related to this topic.',
  )
  const [targetGrade, setTargetGrade] = useState<TargetGrade>(settings.targetGrade)
  const [personalMemo, setPersonalMemo] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [genError, setGenError] = useState<string | null>(null)

  const [activeScriptId, setActiveScriptId] = useState<string | null>(scripts[0]?.id ?? null)
  const [showGenerator, setShowGenerator] = useState(scripts.length === 0 || Boolean(initialTopicHint))

  // Reader & Practice controls
  const [showKorean, setShowKorean] = useState(true)
  const [clozeMode, setClozeMode] = useState<'none' | 'grammar' | 'hard'>('none')
  const [revealedTokens, setRevealedTokens] = useState<Set<string>>(new Set())
  const [playRate, setPlayRate] = useState(settings.ttsRate)
  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  // Inline editing
  const [editing, setEditing] = useState(false)
  const [editDraft, setEditDraft] = useState('')

  // Spoken Shadowing Check
  const [isRecShadow, setIsRecShadow] = useState(false)
  const [shadowProcessing, setShadowProcessing] = useState(false)
  const [shadowMicLevel, setShadowMicLevel] = useState(0)
  const [shadowTranscript, setShadowTranscript] = useState<string | null>(null)
  const [shadowScore, setShadowScore] = useState<{ pct: number; missingWords: string[] } | null>(null)
  const [shadowError, setShadowError] = useState<string | null>(null)

  const recorderRef = useRef<VoiceRecorder | null>(null)
  const browserSttRef = useRef<BrowserSpeechStt | null>(null)

  const activeScript = useMemo(
    () => scripts.find((s) => s.id === activeScriptId) ?? scripts[0] ?? null,
    [scripts, activeScriptId],
  )

  useEffect(() => {
    return () => {
      ttsService.stop()
      recorderRef.current?.cancel().catch(() => {})
      browserSttRef.current?.stop()
    }
  }, [])

  const handleTopicChange = (topicId: string) => {
    setSelectedTopicId(topicId)
    const found = ALL_SCRIPT_TOPICS.find((t) => t.topicId === topicId)
    if (found) {
      const types = Object.keys(found.samplePrompts) as ExamQuestionType[]
      const nextType = types[0] ?? 'description'
      setQuestionType(nextType)
      setQuestionPrompt(
        found.samplePrompts[nextType] ?? `Tell me in detail about ${found.topicLabelEn}.`,
      )
    }
  }

  const handleQuestionTypeChange = (qt: ExamQuestionType) => {
    setQuestionType(qt)
    const preset = selectedTopic.samplePrompts[qt]
    if (preset) setQuestionPrompt(preset)
  }

  const handleGenerateScript = async () => {
    setGenError(null)
    if (!settings.openRouterApiKey.trim()) {
      setGenError('OpenRouter BYOK API 키가 필요합니다. [설정]에서 API 키를 입력해 주세요.')
      return
    }
    setIsGenerating(true)
    try {
      const messages = buildScriptGenerationMessages({
        topicLabelKo: selectedTopic.topicLabelKo,
        topicLabelEn: selectedTopic.topicLabelEn,
        questionType,
        questionPrompt,
        targetGrade,
        personalMemo,
      })

      const data = await openRouterChatJson<GeneratedScriptPayload>({
        apiKey: settings.openRouterApiKey,
        model: settings.llmModel,
        messages,
        temperature: 0.65,
        maxTokens: 6000,
        reasoningEffort: 'low',
      })

      const sentences = Array.isArray(data.sentences) ? data.sentences : []
      const fullTextEn = sentences.map((s) => s.en).join(' ').trim()

      const newScript: OpicScript = {
        id: `script_${Date.now()}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        topicLabelKo: selectedTopic.topicLabelKo,
        topicLabelEn: selectedTopic.topicLabelEn,
        questionType,
        questionPrompt,
        targetGrade,
        personalMemo,
        title: data.title || `${selectedTopic.topicLabelKo} (${targetGrade})`,
        fullTextEn,
        sentences,
        keyExpressions: data.keyExpressions ?? [],
        grammarCheckpoints: data.grammarCheckpoints ?? [],
        estimatedDurationSec: data.estimatedDurationSec || 70,
        practiceCount: 0,
      }

      onSaveScript(newScript)
      setActiveScriptId(newScript.id)
      setShowGenerator(false)
      setClozeMode('none')
      setRevealedTokens(new Set())
      setShadowTranscript(null)
      setShadowScore(null)
    } catch (err) {
      logger.error('Script', `맞춤 스크립트 생성 실패 (${selectedTopic.topicLabelEn})`, err)
      setGenError(err instanceof Error ? err.message : '스크립트 생성 중 오류가 발생했습니다.')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleSpeak = (id: string, text: string) => {
    if (speakingId === id) {
      ttsService.stop()
      setSpeakingId(null)
      return
    }
    setSpeakingId(id)
    ttsService.speak(text, {
      voiceName: settings.ttsVoiceName,
      rate: playRate,
      pitch: settings.ttsPitch,
      volume: settings.ttsVolume,
      onEnd: () => setSpeakingId(null),
      onError: () => setSpeakingId(null),
    })
  }

  const handleToggleShadowRecord = async () => {
    if (!activeScript) return
    setShadowError(null)

    if (isRecShadow) {
      setIsRecShadow(false)
      setShadowProcessing(true)
      const browserText = browserSttRef.current?.stop() ?? ''
      browserSttRef.current = null
      try {
        const rec = await recorderRef.current?.stop()
        recorderRef.current = null
        setShadowMicLevel(0)

        let transcript = browserText
        if (settings.sttEngine === 'openrouter' && settings.openRouterApiKey.trim() && rec?.base64Wav) {
          transcript = await transcribeAudioViaOpenRouter({
            apiKey: settings.openRouterApiKey,
            sttModel: settings.sttModel,
            base64Wav: rec.base64Wav,
            contextHint: activeScript.topicLabelEn,
          })
        }

        if (!transcript) {
          setShadowError('음성이 인식되지 않았습니다. 마이크 입력 또는 설정의 STT 엔진을 확인해 주세요.')
        } else {
          setShadowTranscript(transcript)
          const match = computeWordMatchScore(activeScript.fullTextEn, transcript)
          setShadowScore(match)
          onUpdateScript({
            ...activeScript,
            practiceCount: activeScript.practiceCount + 1,
            lastShadowScore: match.pct,
            updatedAt: new Date().toISOString(),
          })
        }
      } catch (err) {
        logger.error('Script', '쉐도잉 음성 전사 실패', err)
        setShadowError(err instanceof Error ? err.message : '음성 전사 중 오류가 발생했습니다.')
      } finally {
        setShadowProcessing(false)
      }
      return
    }

    try {
      ttsService.stop()
      setSpeakingId(null)
      setShadowTranscript(null)
      setShadowScore(null)
      const rec = new VoiceRecorder()
      recorderRef.current = rec
      await rec.start((lvl) => setShadowMicLevel(lvl))
      if (settings.sttEngine === 'browser') {
        const stt = new BrowserSpeechStt()
        browserSttRef.current = stt
        stt.start(undefined, 'en-US')
      }
      setIsRecShadow(true)
    } catch (err) {
      logger.error('Script', '쉐도잉 마이크 접근 실패', err)
      setShadowError(
        err instanceof Error ? `마이크 접근 실패: ${err.message}` : '마이크 권한이 필요합니다.',
      )
    }
  }

  const renderSentenceWithCloze = (sentence: string, sIdx: number) => {
    if (clozeMode === 'none') return <span>{sentence}</span>
    const tokens = sentence.split(/(\s+)/)
    let wordCounter = 0

    return tokens.map((tok, tIdx) => {
      if (/^\s+$/.test(tok)) return <React.Fragment key={tIdx}>{tok}</React.Fragment>
      wordCounter++
      const clean = tok.toLowerCase().replace(/[^a-z]/g, '')
      const key = `${sIdx}_${tIdx}`
      const isRevealed = revealedTokens.has(key)

      const shouldHide =
        clozeMode === 'grammar'
          ? GRAMMAR_CLOZE_WORDS.has(clean) || (clean.endsWith('ed') && clean.length > 4) || (clean.endsWith('s') && clean.length > 5 && wordCounter % 2 === 0)
          : wordCounter % 2 === 0 && clean.length > 2

      if (!shouldHide) return <span key={tIdx}>{tok}</span>

      return (
        <button
          key={tIdx}
          type="button"
          onClick={() =>
            setRevealedTokens((prev) => {
              const next = new Set(prev)
              if (next.has(key)) next.delete(key)
              else next.add(key)
              return next
            })
          }
          className={`mx-0.5 inline-block rounded px-1.5 py-0.5 text-sm font-semibold transition-all cursor-pointer ${
            isRevealed
              ? 'bg-orange-100 text-orange-800'
              : 'bg-slate-200 text-transparent hover:bg-slate-300 select-none'
          }`}
          title="클릭하여 정답 확인"
        >
          {tok}
        </button>
      )
    })
  }

  const handleSaveEdit = () => {
    if (!activeScript) return
    const updatedText = editDraft.trim()
    if (!updatedText) return
    const splitSentences = (updatedText.match(/[^.!?]+[.!?]*/g) ?? [updatedText])
      .map((s) => s.trim())
      .filter(Boolean)
      .map((en, i, arr) => ({
        en,
        ko: activeScript.sentences[i]?.ko ?? '',
        section:
          activeScript.sentences[i]?.section ??
          ((i === 0 ? 'opening' : i === arr.length - 1 ? 'closing' : 'body') as
            | 'opening'
            | 'body'
            | 'closing'),
      }))

    onUpdateScript({
      ...activeScript,
      fullTextEn: updatedText,
      sentences: splitSentences,
      updatedAt: new Date().toISOString(),
    })
    setEditing(false)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            OPIc 스크립트 스튜디오
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            내 실제 경험 키워드를 넣어 자연스러운 구어체 스크립트를 생성하고, TTS 쉐도잉 · 문법 빈칸 암기 · 말하기 정확도 체크까지 한 번에 훈련하세요.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowGenerator((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F26522] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-orange-600 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {showGenerator ? '생성 폼 닫기' : '새 스크립트 생성'}
        </button>
      </div>

      {/* ===== Script Generator Panel ===== */}
      {showGenerator && (
        <section className="rounded-2xl border border-orange-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#F26522]" />
            <h3 className="text-base font-extrabold text-slate-900">맞춤형 구어체 스크립트 생성</h3>
          </div>

          {!settings.openRouterApiKey.trim() && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <span>AI 스크립트 생성을 위해 OpenRouter BYOK 키가 필요합니다.</span>
              <button
                type="button"
                onClick={onGoToSettings}
                className="rounded-lg bg-amber-600 px-3 py-1 font-bold text-white cursor-pointer"
              >
                키 설정하기
              </button>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">주제 선택</label>
              <select
                value={selectedTopicId}
                onChange={(e) => handleTopicChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#F26522] focus:outline-none"
              >
                {(['서베이 주제', '돌발 주제', '롤플레이'] as const).map((grp) => (
                  <optgroup key={grp} label={grp}>
                    {ALL_SCRIPT_TOPICS.filter((t) => t.group === grp).map((t) => (
                      <option key={t.topicId} value={t.topicId}>
                        {t.topicLabelKo} ({t.topicLabelEn})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">질문 유형</label>
              <select
                value={questionType}
                onChange={(e) => handleQuestionTypeChange(e.target.value as ExamQuestionType)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#F26522] focus:outline-none"
              >
                {(Object.keys(QUESTION_TYPE_LABELS) as ExamQuestionType[]).map((qt) => (
                  <option key={qt} value={qt}>
                    {QUESTION_TYPE_LABELS[qt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">목표 등급</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['IM2', 'IM3', 'IH', 'AL'] as TargetGrade[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setTargetGrade(g)}
                    className={`rounded-xl border py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                      targetGrade === g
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

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                질문 프롬프트 (수정 가능)
              </label>
              <textarea
                rows={3}
                value={questionPrompt}
                onChange={(e) => setQuestionPrompt(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-xs leading-relaxed focus:border-[#F26522] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                내 실제 경험 / 넣고 싶은 키워드 (한국어 OK)
              </label>
              <textarea
                rows={3}
                value={personalMemo}
                onChange={(e) => setPersonalMemo(e.target.value)}
                placeholder="예: 집 앞 개인 카페 자주 감, 주말 아침에 아이스 아메리카노 마시며 독서, 저번 주에 비 와서 3시간 동안 수다 떨었던 기억"
                className="w-full rounded-xl border border-slate-300 p-3 text-xs leading-relaxed focus:border-[#F26522] focus:outline-none"
              />
            </div>
          </div>

          {genError && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{genError}</span>
              </div>
              <button
                type="button"
                onClick={requestOpenLogViewer}
                className="shrink-0 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                로그 보기
              </button>
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerateScript}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F26522] px-6 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-orange-600 disabled:bg-slate-300 cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  구어체 스크립트 생성 중...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  AI 맞춤 스크립트 생성 ({targetGrade})
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* ===== Main Split Workspace: Saved Library + Active Script Trainer ===== */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Saved Library List */}
        <aside className="space-y-3 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h3 className="mb-3 text-sm font-extrabold text-slate-900">
              내 스크립트 라이브러리 ({scripts.length})
            </h3>

            {scripts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
                <BookOpen className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-xs font-semibold text-slate-500">저장된 스크립트가 없습니다.</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  위에서 첫 번째 맞춤 스크립트를 생성해 보세요.
                </p>
              </div>
            ) : (
              <div className="max-h-[620px] space-y-2 overflow-y-auto pr-1">
                {scripts.map((sc) => {
                  const selected = activeScript?.id === sc.id
                  return (
                    <div
                      key={sc.id}
                      onClick={() => {
                        setActiveScriptId(sc.id)
                        setEditing(false)
                        setClozeMode('none')
                        setRevealedTokens(new Set())
                        setShadowTranscript(null)
                        setShadowScore(null)
                      }}
                      className={`group cursor-pointer rounded-xl border p-3 transition-all ${
                        selected
                          ? 'border-[#F26522] bg-orange-50/50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-extrabold text-orange-800">
                              {sc.targetGrade}
                            </span>
                            <span className="truncate text-[11px] font-semibold text-slate-500">
                              {sc.topicLabelKo}
                            </span>
                          </div>
                          <div className="mt-1 truncate text-xs font-bold text-slate-900">
                            {sc.title}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onDeleteScript(sc.id)
                          }}
                          className="rounded p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="삭제"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                        <span>약 {sc.estimatedDurationSec}초</span>
                        <span>
                          쉐도잉 {sc.practiceCount}회
                          {sc.lastShadowScore !== undefined ? ` · 최근 ${sc.lastShadowScore}%` : ''}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Active Script Practice Console */}
        <div className="lg:col-span-8">
          {!activeScript ? (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
              <Sparkles className="h-9 w-9 text-orange-300" />
              <h3 className="mt-3 text-base font-bold text-slate-700">
                스크립트를 생성하거나 왼쪽에서 선택하세요
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                생성된 스크립트에는 5대 문법 체크포인트, OS TTS 문장별 쉐도잉, 빈칸 암기 모드가 자동으로 제공됩니다.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Main Script Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#F26522] px-2 py-0.5 text-xs font-extrabold text-white">
                        {activeScript.targetGrade}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                        {activeScript.topicLabelKo}
                      </span>
                      <span className="text-xs text-slate-400">
                        {QUESTION_TYPE_LABELS[activeScript.questionType]} · 약 {activeScript.estimatedDurationSec}초
                      </span>
                    </div>
                    <h3 className="mt-2 text-lg font-extrabold text-slate-900">
                      {activeScript.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">Q: {activeScript.questionPrompt}</p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(activeScript.fullTextEn)
                        setCopied(true)
                        window.setTimeout(() => setCopied(false), 1800)
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? '복사됨' : '복사'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editing) {
                          setEditing(false)
                        } else {
                          setEditDraft(activeScript.fullTextEn)
                          setEditing(true)
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {editing ? '취소' : '편집'}
                    </button>
                  </div>
                </div>

                {/* TTS & Cloze Practice Toolbar */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSpeak('full', activeScript.fullTextEn)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer ${
                        speakingId === 'full'
                          ? 'bg-rose-600 hover:bg-rose-700'
                          : 'bg-[#2B333E] hover:bg-slate-800'
                      }`}
                    >
                      {speakingId === 'full' ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" /> 정지
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5" /> 전체 듣기 (OS TTS)
                        </>
                      )}
                    </button>

                    <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
                      {[0.75, 0.9, 1.0, 1.15].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setPlayRate(r)}
                          className={`rounded-md px-2 py-1 cursor-pointer ${
                            Math.abs(playRate - r) < 0.05
                              ? 'bg-orange-100 text-orange-800'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {r}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowKorean((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {showKorean ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      해석 {showKorean ? '숨기기' : '보기'}
                    </button>

                    <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
                      {[
                        { id: 'none' as const, label: '원문' },
                        { id: 'grammar' as const, label: '문법 빈칸' },
                        { id: 'hard' as const, label: '암기 빈칸' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setClozeMode(m.id)
                            setRevealedTokens(new Set())
                          }}
                          className={`rounded-md px-2.5 py-1 cursor-pointer ${
                            clozeMode === m.id
                              ? 'bg-[#F26522] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Script Body or Inline Editor */}
                {editing ? (
                  <div className="mt-4 space-y-3">
                    <textarea
                      rows={8}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-sm leading-relaxed focus:border-[#F26522] focus:outline-none"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveEdit}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> 변경사항 저장
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {activeScript.sentences.map((pair, idx) => {
                      const secLabel =
                        pair.section === 'opening'
                          ? { text: 'Opening', cls: 'bg-blue-50 text-blue-700' }
                          : pair.section === 'closing'
                            ? { text: 'Closing', cls: 'bg-emerald-50 text-emerald-700' }
                            : { text: 'Body', cls: 'bg-slate-100 text-slate-600' }

                      return (
                        <div
                          key={idx}
                          className="group rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 transition-colors hover:border-slate-200 hover:bg-white"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1">
                              <span
                                className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${secLabel.cls}`}
                              >
                                {secLabel.text}
                              </span>
                              <p className="text-[15px] leading-relaxed font-medium text-slate-900">
                                {renderSentenceWithCloze(pair.en, idx)}
                              </p>
                              {showKorean && pair.ko && (
                                <p className="text-xs leading-relaxed text-slate-500">{pair.ko}</p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleSpeak(`s_${idx}`, pair.en)}
                              title="이 문장만 따라 말하기(TTS)"
                              className={`shrink-0 rounded-lg p-2 transition-colors cursor-pointer ${
                                speakingId === `s_${idx}`
                                  ? 'bg-[#F26522] text-white'
                                  : 'bg-white text-slate-500 border border-slate-200 hover:text-[#F26522]'
                              }`}
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* Spoken Shadowing Accuracy Check */}
                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900">
                        실전 말하기 체크 (Shadowing · STT 정확도 검증)
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        빈칸 모드에서 소리 내어 말해보고 원문과 얼마나 정확히 일치하는지 확인하세요.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={shadowProcessing}
                      onClick={handleToggleShadowRecord}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white transition-colors cursor-pointer ${
                        isRecShadow
                          ? 'bg-red-600 hover:bg-red-700'
                          : 'bg-[#F26522] hover:bg-orange-600'
                      }`}
                    >
                      {shadowProcessing ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> STT 분석 중...
                        </>
                      ) : isRecShadow ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" /> 녹음 종료 & 채점
                        </>
                      ) : (
                        <>
                          <Mic className="h-3.5 w-3.5" /> 소리 내어 말하기 시작
                        </>
                      )}
                    </button>
                  </div>

                  {isRecShadow && (
                    <div className="mt-3 flex items-center gap-2">
                      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-75"
                          style={{ width: `${Math.max(5, shadowMicLevel)}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-bold text-red-600">녹음 중...</span>
                    </div>
                  )}

                  {shadowError && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-600">
                      <span>{shadowError}</span>
                      <button
                        type="button"
                        onClick={requestOpenLogViewer}
                        className="shrink-0 rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        로그 보기
                      </button>
                    </div>
                  )}

                  {shadowScore && shadowTranscript && (
                    <div className="mt-3 space-y-2 rounded-xl border border-emerald-200 bg-white p-3.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800">내 발화 전사 결과</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-extrabold ${
                            shadowScore.pct >= 80
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          원문 일치도 {shadowScore.pct}%
                        </span>
                      </div>
                      <p className="leading-relaxed text-slate-700">{shadowTranscript}</p>
                      {shadowScore.missingWords.length > 0 && (
                        <div className="pt-1 text-[11px] text-slate-500">
                          누락/불일치 주요 단어:{' '}
                          <span className="font-semibold text-rose-600">
                            {shadowScore.missingWords.join(', ')}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Grammar Checkpoints & Key Expressions */}
              <div className="grid gap-5 md:grid-cols-2">
                {activeScript.grammarCheckpoints.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h4 className="mb-3 text-sm font-extrabold text-slate-900">
                      스크립트 속 5대 문법 체크포인트
                    </h4>
                    <div className="space-y-2.5">
                      {activeScript.grammarCheckpoints.map((cp, i) => {
                        const meta = GRAMMAR_CATEGORIES[cp.category] ?? GRAMMAR_CATEGORIES.tense
                        return (
                          <div
                            key={i}
                            className={`rounded-xl border p-3 text-xs ${meta.bgClass} ${meta.borderClass}`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${meta.badgeClass}`}
                              >
                                {meta.labelKo}
                              </span>
                              <span className="font-bold text-slate-900">"{cp.phrase}"</span>
                            </div>
                            <p className="mt-1.5 leading-relaxed text-slate-700">
                              {cp.explanationKo}
                            </p>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {activeScript.keyExpressions.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h4 className="mb-3 text-sm font-extrabold text-slate-900">
                      핵심 구어체 표현 & 이디엄
                    </h4>
                    <div className="space-y-2.5">
                      {activeScript.keyExpressions.map((exp, i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-orange-700">
                              {exp.expression}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSpeak(`exp_${i}`, exp.expression)}
                              className="rounded p-1 text-slate-400 hover:bg-white hover:text-orange-600 cursor-pointer"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="mt-1 font-semibold text-slate-800">{exp.meaningKo}</div>
                          <p className="mt-0.5 text-slate-500">{exp.usageTipKo}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
