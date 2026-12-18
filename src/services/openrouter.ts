// OpenRouter BYOK client for both Chat LLM and Multimodal Audio STT

import type { AppSettings, OpenRouterModelInfo } from '../types'
import { logger } from './logger'

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1'

export const RECOMMENDED_LLM_MODELS = [
  { id: 'google/gemini-3.8-flash', label: 'Gemini 3.8 Flash (추천 · 최신 고속·가성비 · $0.83/$4.13)' },
  { id: 'google/gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (초저가 데일리 훈련 · $0.30/$2.50)' },
  { id: 'google/gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (밸런스 · 정밀 채점 · $1.50/$7.50)' },
  { id: 'google/gemini-4-neon', label: 'Gemini 4 Neon (고성능 추론 · 심층 분석 · $3.00/$15.00)' },
  { id: 'anthropic/claude-sonnet-5.5', label: 'Claude Sonnet 5.5 (자연스러운 스크립트·첨삭 · $2.00/$10.00)' },
  { id: 'anthropic/claude-haiku-5.5', label: 'Claude Haiku 5.5 (초경량 고속 · $0.10/$0.50)' },
  { id: 'openai/gpt-6.2-sol', label: 'GPT-6.2 Sol (OpenAI 최신 밸런스 · $2.00/$10.00)' },
  { id: 'openai/gpt-6-luna', label: 'GPT-6 Luna (OpenAI 초저가 · $0.10/$0.50)' },
  { id: 'openai/gpt-6.3-astra', label: 'GPT-6.3 Astra (OpenAI 최상위 · $8.00/$40.00)' },
]

export const RECOMMENDED_STT_MODELS = [
  { id: 'google/gemini-3.8-flash', label: 'Gemini 3.8 Flash Audio (추천 · 최신 원음 전사 · $0.83/M)' },
  { id: 'google/gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite Audio (초저가 원음 전사 · $0.30/M)' },
  { id: 'openai/gpt-audio-mini', label: 'GPT Audio Mini (OpenAI 경량 음성 전용 · $0.60/M)' },
  { id: 'openai/gpt-audio', label: 'GPT Audio (OpenAI 고정확도 음성 전용 · $2.50/M)' },
  { id: 'mistralai/voxtral-small-24b-2507', label: 'Voxtral Small 24B (초저가 음성 인식 특화 · $0.10/M)' },
  { id: 'google/gemini-4-hydrogen', label: 'Gemini 4 Hydrogen Audio (고정밀 전사 · $1.50/M)' },
  { id: 'google/gemini-4-neon', label: 'Gemini 4 Neon Audio (최상위 멀티모달 전사 · $3.00/M)' },
]

export const RECOMMENDED_TRANSCRIPTION_MODELS = [
  { id: 'openai/whisper-large-v3-turbo', label: 'Whisper Large V3 Turbo (전용 STT · 초고속 Whisper)' },
  { id: 'openai/whisper-large-v3', label: 'Whisper Large V3 (전용 STT · 고정확도 Whisper)' },
  { id: 'openai/gpt-4o-transcribe', label: 'GPT-4o Transcribe (OpenAI 전용 STT)' },
  { id: 'openai/gpt-4o-mini-transcribe', label: 'GPT-4o Mini Transcribe (OpenAI 경량 전용 STT)' },
  { id: 'deepgram/nova-3', label: 'Deepgram Nova-3 (초고속 전용 STT)' },
  { id: 'elevenlabs/scribe-v2', label: 'ElevenLabs Scribe v2 (고정밀 전용 STT)' },
  { id: 'google/gemini-3.5-transcribe', label: 'Gemini 3.5 Transcribe (Google 전용 STT)' },
]

const TRANSCRIPTION_MODEL_PATTERN =
  /(whisper|transcribe|-asr(?:$|-)|\/asr|-stt(?:$|-)|\/grok-stt|\/scribe-|deepgram\/nova-|\/parakeet-|\/chirp-|assemblyai\/universal-|azure-llm-speech|voxtral-mini-3b-2507)/i

const knownTranscriptionModelIds = new Set<string>(
  RECOMMENDED_TRANSCRIPTION_MODELS.map((m) => m.id.toLowerCase()),
)
const knownChatAudioModelIds = new Set<string>(
  RECOMMENDED_STT_MODELS.map((m) => m.id.toLowerCase()),
)

export function isTranscriptionOnlyModel(modelId: string): boolean {
  const normalized = modelId.trim().toLowerCase()
  if (!normalized) return false
  if (knownTranscriptionModelIds.has(normalized)) return true
  if (knownChatAudioModelIds.has(normalized)) return false
  return TRANSCRIPTION_MODEL_PATTERN.test(normalized)
}

function markModelAsTranscription(modelId: string): void {
  const normalized = modelId.trim().toLowerCase()
  if (!normalized) return
  knownTranscriptionModelIds.add(normalized)
  knownChatAudioModelIds.delete(normalized)
}

function markModelAsChatAudio(modelId: string): void {
  const normalized = modelId.trim().toLowerCase()
  if (!normalized) return
  knownChatAudioModelIds.add(normalized)
  knownTranscriptionModelIds.delete(normalized)
}

export const DEPRECATED_MODEL_MIGRATIONS: Record<string, string> = {
  'google/gemini-2.5-flash': 'google/gemini-3.8-flash',
  'google/gemini-2.5-pro': 'google/gemini-4-hydrogen',
  'google/gemini-2.0-flash-001': 'google/gemini-3.5-flash-lite',
  'openai/gpt-4o-audio-preview': 'openai/gpt-audio',
  'openai/gpt-4o-mini-audio-preview': 'openai/gpt-audio-mini',
  'anthropic/claude-sonnet-4': 'anthropic/claude-sonnet-5.5',
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content:
    | string
    | Array<
        | { type: 'text'; text: string }
        | { type: 'input_audio'; input_audio: { data: string; format: 'wav' | 'mp3' } }
      >
}

export class OpenRouterError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'OpenRouterError'
    this.status = status
  }
}

function buildHeaders(apiKey: string): HeadersInit {
  const referer = typeof window !== 'undefined' ? window.location.origin : 'https://speak-drill.local'
  return {
    Authorization: `Bearer ${apiKey.trim()}`,
    'Content-Type': 'application/json',
    'HTTP-Referer': referer,
    'X-Title': 'SpeakDrill OPIc Trainer',
  }
}

function parseApiError(status: number, bodyText: string): OpenRouterError {
  let detail = ''
  try {
    const parsed = JSON.parse(bodyText)
    detail = parsed?.error?.message || parsed?.message || ''
  } catch {
    detail = bodyText.slice(0, 200)
  }

  if (status === 401) {
    return new OpenRouterError(
      `OpenRouter API 키가 유효하지 않습니다. 설정에서 키를 확인해 주세요. (${detail})`,
      status,
    )
  }
  if (status === 402) {
    return new OpenRouterError(
      `OpenRouter 크레딧이 부족합니다. 계정에 크레딧을 충전하거나 다른 모델을 선택해 주세요. (${detail})`,
      status,
    )
  }
  if (status === 413) {
    return new OpenRouterError(
      `녹음 오디오 크기가 API 허용 한도를 초과했습니다. 조금 더 짧게 녹음해 주세요. (${detail})`,
      status,
    )
  }
  if (status === 429) {
    return new OpenRouterError(
      `요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요. (${detail})`,
      status,
    )
  }
  if (status === 400 || status === 404) {
    return new OpenRouterError(
      `선택한 모델이 이 요청(또는 오디오 입력)을 지원하지 않습니다. 설정에서 모델을 확인해 주세요. (${detail})`,
      status,
    )
  }
  return new OpenRouterError(
    `OpenRouter 요청 실패 (HTTP ${status}): ${detail || '알 수 없는 오류'}`,
    status,
  )
}

export type ReasoningEffort = 'low' | 'medium' | 'high'

interface ChatUsageMeta {
  promptTokens?: number
  completionTokens?: number
  reasoningTokens?: number
  totalTokens?: number
}

interface ChatCompletionMetaResult {
  text: string
  finishReason?: string
  usage?: ChatUsageMeta
}

function isTranscriptionEndpointText(text: string): boolean {
  const lower = text.toLowerCase()
  return (
    lower.includes('/audio/transcriptions') ||
    lower.includes('audio/transcriptions') ||
    lower.includes('is a transcription model')
  )
}

async function openRouterChatInternal(params: {
  apiKey: string
  model: string
  messages: ChatMessage[]
  temperature?: number
  maxTokens?: number
  jsonMode?: boolean
  reasoningEffort?: ReasoningEffort
}): Promise<ChatCompletionMetaResult> {
  if (!params.apiKey || !params.apiKey.trim()) {
    logger.warn('OpenRouter', 'API 키가 비어 있어 요청을 중단했습니다.', { model: params.model })
    throw new OpenRouterError('OpenRouter API 키가 설정되지 않았습니다. [설정] 메뉴에서 BYOK 키를 입력해 주세요.')
  }

  const hasAudio = params.messages.some(
    (m) => Array.isArray(m.content) && m.content.some((part) => part.type === 'input_audio'),
  )
  const startedAt = Date.now()

  const body: Record<string, unknown> = {
    model: params.model,
    messages: params.messages,
    temperature: params.temperature ?? 0.3,
  }
  if (params.maxTokens) {
    body.max_tokens = params.maxTokens
  }
  if (params.jsonMode) {
    body.response_format = { type: 'json_object' }
  }
  if (params.reasoningEffort) {
    body.reasoning = { effort: params.reasoningEffort }
  }

  const parseSuccessResponse = async (response: Response, retried: boolean): Promise<ChatCompletionMetaResult> => {
    const data = await response.json()
    const output = extractAssistantText(data)
    const finishReason = extractFinishReason(data)
    const usage = extractUsageMeta(data)
    const logPayload = {
      model: params.model,
      hasAudio,
      jsonMode: Boolean(params.jsonMode),
      finishReason,
      elapsedMs: Date.now() - startedAt,
      outputChars: output.length,
      ...(usage?.completionTokens !== undefined ? { completionTokens: usage.completionTokens } : {}),
      ...(usage?.reasoningTokens !== undefined ? { reasoningTokens: usage.reasoningTokens } : {}),
      ...(retried ? { retried: true } : {}),
    }

    if (!output) {
      logger.warn('OpenRouter', `응답 본문이 비어 있습니다 (${params.model})`, logPayload)
    } else if (finishReason === 'length') {
      logger.warn('OpenRouter', `응답이 토큰 한도(length)에 도달했습니다 (${params.model})`, logPayload)
    } else {
      logger.info(
        'OpenRouter',
        `${retried ? '재시도 ' : ''}응답 성공 (${params.model})`,
        logPayload,
      )
    }
    return { text: output, finishReason, usage }
  }

  let res: Response
  try {
    res = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: buildHeaders(params.apiKey),
      body: JSON.stringify(body),
    })
  } catch (err) {
    logger.error('OpenRouter', `네트워크 요청 실패 (${params.model})`, {
      model: params.model,
      hasAudio,
      jsonMode: Boolean(params.jsonMode),
      elapsedMs: Date.now() - startedAt,
      error: err,
    })
    throw new OpenRouterError(
      `OpenRouter 서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요. (${
        err instanceof Error ? err.message : String(err)
      })`,
    )
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    const hasOptionalParams = Boolean(body.response_format || body.reasoning)
    // Some models don't support response_format: json_object or reasoning — retry once without unsupported optional params
    if (res.status === 400 && hasOptionalParams && !isTranscriptionEndpointText(text)) {
      const lower = text.toLowerCase()
      const mentionsReasoning = lower.includes('reasoning')
      const mentionsResponseFormat = lower.includes('response_format') || lower.includes('json_object')
      const stripped: string[] = []

      if (body.reasoning && (mentionsReasoning || !body.response_format || !mentionsResponseFormat)) {
        delete body.reasoning
        stripped.push('reasoning')
      }
      if (body.response_format && (mentionsResponseFormat || !mentionsReasoning)) {
        delete body.response_format
        stripped.push('response_format')
      }

      if (stripped.length > 0) {
        logger.warn('OpenRouter', `HTTP 400 발생으로 옵션(${stripped.join(', ')}) 제외 후 재시도 (${params.model})`, {
          model: params.model,
          status: res.status,
          bodySnippet: text.slice(0, 400),
        })
        let retry: Response
        try {
          retry = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
            method: 'POST',
            headers: buildHeaders(params.apiKey),
            body: JSON.stringify(body),
          })
        } catch (err) {
          logger.error('OpenRouter', `재시도 네트워크 요청 실패 (${params.model})`, {
            model: params.model,
            elapsedMs: Date.now() - startedAt,
            error: err,
          })
          throw new OpenRouterError(
            `OpenRouter 재시도 연결 실패: ${err instanceof Error ? err.message : String(err)}`,
          )
        }
        if (retry.ok) {
          return parseSuccessResponse(retry, true)
        }
        const retryText = await retry.text().catch(() => '')
        logger.error('OpenRouter', `재시도 HTTP ${retry.status} 오류 (${params.model})`, {
          model: params.model,
          status: retry.status,
          elapsedMs: Date.now() - startedAt,
          bodySnippet: retryText.slice(0, 500),
        })
        throw parseApiError(retry.status, retryText)
      }
    }
    logger.error('OpenRouter', `HTTP ${res.status} 오류 (${params.model})`, {
      model: params.model,
      hasAudio,
      jsonMode: Boolean(params.jsonMode),
      status: res.status,
      elapsedMs: Date.now() - startedAt,
      bodySnippet: text.slice(0, 500),
    })
    throw parseApiError(res.status, text)
  }

  return parseSuccessResponse(res, false)
}

export async function openRouterChat(params: {
  apiKey: string
  model: string
  messages: ChatMessage[]
  temperature?: number
  maxTokens?: number
  jsonMode?: boolean
  reasoningEffort?: ReasoningEffort
}): Promise<string> {
  const result = await openRouterChatInternal(params)
  return result.text
}

function extractFinishReason(data: unknown): string | undefined {
  const d = data as {
    choices?: Array<{
      finish_reason?: string | null
    }>
  }
  const reason = d?.choices?.[0]?.finish_reason
  return typeof reason === 'string' && reason ? reason : undefined
}

function extractUsageMeta(data: unknown): ChatUsageMeta | undefined {
  const d = data as {
    usage?: {
      prompt_tokens?: number
      completion_tokens?: number
      total_tokens?: number
      completion_tokens_details?: {
        reasoning_tokens?: number
      }
    }
  }
  const u = d?.usage
  if (!u || typeof u !== 'object') return undefined
  return {
    promptTokens: typeof u.prompt_tokens === 'number' ? u.prompt_tokens : undefined,
    completionTokens: typeof u.completion_tokens === 'number' ? u.completion_tokens : undefined,
    reasoningTokens:
      typeof u.completion_tokens_details?.reasoning_tokens === 'number'
        ? u.completion_tokens_details.reasoning_tokens
        : undefined,
    totalTokens: typeof u.total_tokens === 'number' ? u.total_tokens : undefined,
  }
}

function extractAssistantText(data: unknown): string {
  const d = data as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ type?: string; text?: string }>
      }
    }>
  }
  const content = d?.choices?.[0]?.message?.content
  if (typeof content === 'string') return content.trim()
  if (Array.isArray(content)) {
    return content
      .map((part) => part.text ?? '')
      .join('')
      .trim()
  }
  return ''
}

/**
 * Light structural sanitizer for LLM-produced JSON:
 * - Escapes raw control characters (\n, \r, \t) accidentally placed inside string literals
 * - Removes trailing commas before `}` or `]` outside strings
 */
function sanitizeRelaxedJson(input: string): string {
  let out = ''
  let inString = false
  let escaped = false

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (inString) {
      if (escaped) {
        out += ch
        escaped = false
      } else if (ch === '\\') {
        out += ch
        escaped = true
      } else if (ch === '"') {
        out += ch
        inString = false
      } else if (ch === '\n') {
        out += '\\n'
      } else if (ch === '\r') {
        out += '\\r'
      } else if (ch === '\t') {
        out += '\\t'
      } else {
        out += ch
      }
      continue
    }

    if (ch === '"') {
      inString = true
      out += ch
      continue
    }

    if (ch === ',') {
      // Look ahead past whitespace to see if this comma precedes `}` or `]`
      let j = i + 1
      while (j < input.length && /\s/.test(input[j])) j++
      if (j < input.length && (input[j] === '}' || input[j] === ']')) {
        continue
      }
    }

    out += ch
  }

  return out
}

function tryParseJsonCandidate<T>(candidate: string): { ok: true; value: T } | { ok: false; error: unknown } {
  try {
    return { ok: true, value: JSON.parse(candidate) as T }
  } catch (strictErr) {
    try {
      const repaired = sanitizeRelaxedJson(candidate)
      if (repaired !== candidate) {
        return { ok: true, value: JSON.parse(repaired) as T }
      }
    } catch {
      // fall through and report original parse error
    }
    return { ok: false, error: strictErr }
  }
}

export function extractJsonFromText<T>(
  raw: string,
  meta?: { model?: string; finishReason?: string; silent?: boolean },
): T {
  // Strip leaked <think>...</think> blocks if an upstream reasoning provider embedded them in content
  const withoutThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  const trimmed = withoutThink || raw.trim()
  let lastError: unknown = null

  // 1. Direct parse
  if (trimmed) {
    const direct = tryParseJsonCandidate<T>(trimmed)
    if (direct.ok) return direct.value
    lastError = direct.error
  }

  // 2. Markdown code fence ```json ... ```
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenceMatch) {
    const fenced = tryParseJsonCandidate<T>(fenceMatch[1].trim())
    if (fenced.ok) return fenced.value
    lastError = fenced.error
  }

  // 3. First outermost { ... } or [ ... ]
  const firstObj = trimmed.indexOf('{')
  const lastObj = trimmed.lastIndexOf('}')
  if (firstObj !== -1 && lastObj > firstObj) {
    const slicedObj = tryParseJsonCandidate<T>(trimmed.slice(firstObj, lastObj + 1))
    if (slicedObj.ok) return slicedObj.value
    lastError = slicedObj.error
  }

  const firstArr = trimmed.indexOf('[')
  const lastArr = trimmed.lastIndexOf(']')
  if (firstArr !== -1 && lastArr > firstArr) {
    const slicedArr = tryParseJsonCandidate<T>(trimmed.slice(firstArr, lastArr + 1))
    if (slicedArr.ok) return slicedArr.value
    lastError = slicedArr.error
  }

  if (!meta?.silent) {
    logger.error('OpenRouter', 'AI 응답 JSON 파싱 실패', {
      model: meta?.model,
      finishReason: meta?.finishReason,
      rawLength: trimmed.length,
      parseError: lastError instanceof Error ? lastError.message : String(lastError ?? ''),
      rawPreview: trimmed.slice(0, 500),
      rawTail: trimmed.length > 500 ? trimmed.slice(-400) : undefined,
    })
  }

  if (meta?.finishReason === 'length') {
    throw new Error(
      'AI 응답이 최대 출력 토큰 한도에 도달해 중간에 잘렸습니다. 다시 시도하거나 설정에서 다른 LLM 모델을 선택해 주세요.',
    )
  }
  throw new Error('AI 응답을 JSON으로 파싱하지 못했습니다. 다시 시도해 주세요.')
}

export async function openRouterChatJson<T>(params: {
  apiKey: string
  model: string
  messages: ChatMessage[]
  temperature?: number
  maxTokens?: number
  reasoningEffort?: ReasoningEffort
}): Promise<T> {
  const first = await openRouterChatInternal({
    ...params,
    jsonMode: true,
  })

  try {
    return extractJsonFromText<T>(first.text, {
      model: params.model,
      finishReason: first.finishReason,
      silent: true,
    })
  } catch (firstErr) {
    const wasTruncatedOrEmpty = first.finishReason === 'length' || !first.text.trim()
    const expandedTokens = Math.max((params.maxTokens ?? 4096) * 2, 12000)

    logger.warn(
      'OpenRouter',
      wasTruncatedOrEmpty
        ? `JSON 응답이 ${first.finishReason === 'length' ? '토큰 한도(length)로 잘림' : '비어 있음'} — max_tokens(${expandedTokens}) 확대·저추론으로 1회 재시도 (${params.model})`
        : `JSON 파싱 오류 발생 — strict JSON 재요청 1회 재시도 (${params.model})`,
      {
        model: params.model,
        finishReason: first.finishReason,
        rawLength: first.text.length,
        rawTail: first.text.slice(-300),
        firstError: firstErr instanceof Error ? firstErr.message : String(firstErr),
      },
    )

    const retryMessages: ChatMessage[] = wasTruncatedOrEmpty
      ? params.messages
      : [
          ...params.messages,
          {
            role: 'user',
            content:
              'Your previous output could not be parsed as strict JSON. Return ONLY one complete, valid RFC 8259 JSON object matching the exact requested schema. Do not include markdown fences, comments, trailing commas, or unescaped double quotes inside string values.',
          },
        ]

    const retry = await openRouterChatInternal({
      ...params,
      messages: retryMessages,
      jsonMode: true,
      maxTokens: wasTruncatedOrEmpty ? expandedTokens : Math.max(params.maxTokens ?? 4096, 8192),
      temperature: wasTruncatedOrEmpty ? params.temperature : Math.min(params.temperature ?? 0.3, 0.2),
      reasoningEffort: 'low',
    })

    return extractJsonFromText<T>(retry.text, {
      model: params.model,
      finishReason: retry.finishReason,
    })
  }
}

function isUseTranscriptionsEndpointError(err: unknown): boolean {
  if (!(err instanceof OpenRouterError)) return false
  if (err.status !== 400 && err.status !== 404) return false
  const msg = err.message.toLowerCase()
  return (
    msg.includes('/audio/transcriptions') ||
    msg.includes('audio/transcriptions') ||
    msg.includes('is a transcription model')
  )
}

function isUseChatEndpointError(err: unknown): boolean {
  if (!(err instanceof OpenRouterError)) return false
  if (err.status !== 400 && err.status !== 404) return false
  const msg = err.message.toLowerCase()
  return (
    msg.includes('chat/completions') ||
    msg.includes('not a transcription model') ||
    msg.includes('no endpoints found') ||
    msg.includes('not a valid model id')
  )
}

/**
 * Transcribe 16kHz Mono PCM WAV audio via OpenRouter dedicated STT endpoint
 * (`POST /api/v1/audio/transcriptions`), used by Whisper, GPT-4o Transcribe,
 * Deepgram Nova, ElevenLabs Scribe, and other transcription-only models.
 */
export async function openRouterAudioTranscription(params: {
  apiKey: string
  model: string
  base64Wav: string
  language?: string
}): Promise<string> {
  if (!params.apiKey || !params.apiKey.trim()) {
    logger.warn('STT', 'API 키가 비어 있어 전용 전사 요청을 중단했습니다.', { model: params.model })
    throw new OpenRouterError('OpenRouter API 키가 설정되지 않았습니다. [설정] 메뉴에서 BYOK 키를 입력해 주세요.')
  }

  const startedAt = Date.now()
  const approxKb = Math.round((params.base64Wav.length * 3) / 4 / 1024)
  logger.info('STT', `OpenRouter 전용 전사 API 요청 시작 (${params.model}, ~${approxKb}KB)`)

  const body: Record<string, unknown> = {
    model: params.model,
    input_audio: {
      data: params.base64Wav,
      format: 'wav',
    },
    response_format: 'json',
  }
  if (params.language) {
    body.language = params.language
  }

  let res: Response
  try {
    res = await fetch(`${OPENROUTER_BASE_URL}/audio/transcriptions`, {
      method: 'POST',
      headers: buildHeaders(params.apiKey),
      body: JSON.stringify(body),
    })
  } catch (err) {
    logger.error('STT', `전용 전사 API 네트워크 요청 실패 (${params.model})`, {
      model: params.model,
      approxKb,
      elapsedMs: Date.now() - startedAt,
      error: err,
    })
    throw new OpenRouterError(
      `OpenRouter 전사 서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요. (${
        err instanceof Error ? err.message : String(err)
      })`,
    )
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    // Some transcription providers may reject explicit language parameter — retry once without it
    if (res.status === 400 && params.language && text.toLowerCase().includes('language')) {
      logger.warn('STT', `HTTP 400(language) 발생으로 language 제외 후 재시도 (${params.model})`, {
        model: params.model,
        bodySnippet: text.slice(0, 400),
      })
      delete body.language
      let retry: Response
      try {
        retry = await fetch(`${OPENROUTER_BASE_URL}/audio/transcriptions`, {
          method: 'POST',
          headers: buildHeaders(params.apiKey),
          body: JSON.stringify(body),
        })
      } catch (err) {
        logger.error('STT', `전용 전사 API 재시도 네트워크 실패 (${params.model})`, {
          model: params.model,
          elapsedMs: Date.now() - startedAt,
          error: err,
        })
        throw new OpenRouterError(
          `OpenRouter 전사 재시도 연결 실패: ${err instanceof Error ? err.message : String(err)}`,
        )
      }
      if (retry.ok) {
        const retryData = (await retry.json()) as { text?: string }
        const retryCleaned = (typeof retryData?.text === 'string' ? retryData.text : '').trim()
        logger.info('STT', `OpenRouter 전용 전사 재시도 완료 (${retryCleaned.length}자)`, {
          sttModel: params.model,
          approxKb,
          elapsedMs: Date.now() - startedAt,
        })
        return retryCleaned
      }
      const retryText = await retry.text().catch(() => '')
      logger.error('STT', `전용 전사 API 재시도 HTTP ${retry.status} 오류 (${params.model})`, {
        model: params.model,
        status: retry.status,
        elapsedMs: Date.now() - startedAt,
        bodySnippet: retryText.slice(0, 500),
      })
      throw parseApiError(retry.status, retryText)
    }

    logger.error('STT', `전용 전사 API HTTP ${res.status} 오류 (${params.model})`, {
      model: params.model,
      approxKb,
      status: res.status,
      elapsedMs: Date.now() - startedAt,
      bodySnippet: text.slice(0, 500),
    })
    throw parseApiError(res.status, text)
  }

  const data = (await res.json()) as { text?: string }
  const cleaned = (typeof data?.text === 'string' ? data.text : '')
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim()

  logger.info('STT', `OpenRouter 전용 전사 완료 (${cleaned.length}자)`, {
    sttModel: params.model,
    approxKb,
    elapsedMs: Date.now() - startedAt,
  })
  return cleaned
}

async function transcribeViaChatEndpoint(params: {
  apiKey: string
  sttModel: string
  base64Wav: string
  contextHint?: string
}): Promise<string> {
  const prompt = [
    'You are a strict verbatim Speech-to-Text transcriber for an English OPIc speaking test.',
    'Transcribe the spoken English in the audio EXACTLY as spoken.',
    'CRITICAL RULES:',
    '1. DO NOT fix or silently correct ANY grammar mistakes! Keep exact verb tenses ("yesterday I go"), missing or wrong articles ("I went to gym", "a information"), wrong prepositions ("listen music"), plural/singular mistakes ("many friend", "three year"), and countable/uncountable mistakes ("many equipments", "an advice").',
    '2. Keep natural spoken fillers if clearly spoken (e.g., "um", "uh", "you know", "like") and self-corrections.',
    '3. If the audio is completely silent, unintelligible noise, or has no speech, respond with exactly: [NO_SPEECH]',
    '4. Output ONLY the plain English transcript text with standard punctuation. No commentary, no timestamps, no quotes, no markdown.',
    params.contextHint ? `Topic context (for recognizing proper nouns only, do not hallucinate words not spoken): ${params.contextHint}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  const approxKb = Math.round((params.base64Wav.length * 3) / 4 / 1024)
  logger.info('STT', `OpenRouter Chat Audio STT 요청 시작 (${params.sttModel}, ~${approxKb}KB)`)

  const result = await openRouterChat({
    apiKey: params.apiKey,
    model: params.sttModel,
    temperature: 0,
    maxTokens: 4096,
    reasoningEffort: 'low',
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          {
            type: 'input_audio',
            input_audio: {
              data: params.base64Wav,
              format: 'wav',
            },
          },
        ],
      },
    ],
  })

  const cleaned = result.replace(/^["'`]+|["'`]+$/g, '').trim()
  if (cleaned === '[NO_SPEECH]' || cleaned.toUpperCase().includes('[NO_SPEECH]')) {
    logger.warn('STT', `OpenRouter Chat Audio STT 무음 판정 ([NO_SPEECH], ${params.sttModel})`)
    return ''
  }
  logger.info('STT', `OpenRouter Chat Audio STT 완료 (${cleaned.length}자)`, {
    sttModel: params.sttModel,
    approxKb,
  })
  return cleaned
}

/**
 * Transcribe 16kHz Mono PCM WAV audio via OpenRouter.
 * Automatically routes dedicated transcription models (e.g. Whisper, Deepgram, Scribe, GPT-4o Transcribe)
 * to `POST /api/v1/audio/transcriptions` and multimodal audio chat models (e.g. Gemini, GPT Audio, Voxtral)
 * to `POST /api/v1/chat/completions`, with automatic one-shot fallback if an unseen model requires the other endpoint.
 */
export async function transcribeAudioViaOpenRouter(params: {
  apiKey: string
  sttModel: string
  base64Wav: string
  contextHint?: string
}): Promise<string> {
  const modelId = params.sttModel.trim()

  if (isTranscriptionOnlyModel(modelId)) {
    try {
      return await openRouterAudioTranscription({
        apiKey: params.apiKey,
        model: modelId,
        base64Wav: params.base64Wav,
        language: 'en',
      })
    } catch (err) {
      if (isUseChatEndpointError(err)) {
        logger.warn('STT', `전용 전사 API 미지원 모델 감지 — Chat Audio API로 자동 전환 (${modelId})`, {
          sttModel: modelId,
          reason: err instanceof Error ? err.message : String(err),
        })
        markModelAsChatAudio(modelId)
        return await transcribeViaChatEndpoint({ ...params, sttModel: modelId })
      }
      throw err
    }
  }

  try {
    return await transcribeViaChatEndpoint({ ...params, sttModel: modelId })
  } catch (err) {
    if (isUseTranscriptionsEndpointError(err)) {
      logger.warn('STT', `전용 전사 모델 감지 — /audio/transcriptions API로 자동 전환 (${modelId})`, {
        sttModel: modelId,
        reason: err instanceof Error ? err.message : String(err),
      })
      markModelAsTranscription(modelId)
      return await openRouterAudioTranscription({
        apiKey: params.apiKey,
        model: modelId,
        base64Wav: params.base64Wav,
        language: 'en',
      })
    }
    throw err
  }
}

export function formatModelPricePerM(pricing?: { prompt?: string; completion?: string }): string {
  const promptVal = Number(pricing?.prompt ?? NaN)
  const completionVal = Number(pricing?.completion ?? NaN)
  if (!Number.isFinite(promptVal) || promptVal < 0) return ''
  const p = (promptVal * 1_000_000).toFixed(2)
  if (!Number.isFinite(completionVal) || completionVal < 0) return `$${p}/M`
  const c = (completionVal * 1_000_000).toFixed(2)
  return `$${p}/$${c}`
}

export async function fetchOpenRouterModels(apiKey?: string): Promise<{
  allModels: OpenRouterModelInfo[]
  audioModels: OpenRouterModelInfo[]
  transcriptionModels: OpenRouterModelInfo[]
}> {
  const headers: HeadersInit = apiKey?.trim() ? buildHeaders(apiKey) : {}

  const [modelsResSettled, transcriptionResSettled] = await Promise.allSettled([
    fetch(`${OPENROUTER_BASE_URL}/models`, { headers }),
    fetch(`${OPENROUTER_BASE_URL}/audio/transcriptions/models`, { headers }),
  ])

  if (modelsResSettled.status === 'rejected') {
    const err = modelsResSettled.reason
    logger.error('OpenRouter', '모델 카탈로그 네트워크 조회 실패', err)
    throw new OpenRouterError(
      `OpenRouter 모델 목록에 연결하지 못했습니다. (${err instanceof Error ? err.message : String(err)})`,
    )
  }

  const res = modelsResSettled.value
  if (!res.ok) {
    logger.error('OpenRouter', `모델 카탈로그 HTTP ${res.status} 오류`)
    throw new OpenRouterError(`OpenRouter 모델 목록 조회 실패 (HTTP ${res.status})`, res.status)
  }
  const json = (await res.json()) as { data?: OpenRouterModelInfo[] }
  const rawList = Array.isArray(json.data) ? json.data : []

  // Exclude batch-only variants and sort newest first
  const list = rawList
    .filter((m) => !m.id.endsWith(':batch') && !m.id.startsWith('~'))
    .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))

  const allModels = list.filter((m) => {
    const outMods = m.architecture?.output_modalities ?? ['text']
    return outMods.includes('text')
  })

  const audioModels: OpenRouterModelInfo[] = allModels
    .filter((m) => {
      const mods = m.architecture?.input_modalities ?? []
      const inputModalityPart = (m.architecture?.modality ?? '').toLowerCase().split('->')[0]
      return (mods.includes('audio') || inputModalityPart.includes('audio')) && !m.id.includes('lyria')
    })
    .map((m) => ({ ...m, sttApi: 'chat' as const }))

  for (const m of audioModels) {
    markModelAsChatAudio(m.id)
  }

  let transcriptionModels: OpenRouterModelInfo[] = []
  if (transcriptionResSettled.status === 'fulfilled' && transcriptionResSettled.value.ok) {
    try {
      const tJson = (await transcriptionResSettled.value.json()) as {
        data?: Array<{ id?: string; name?: string; created?: number }>
      }
      const rawTrans = Array.isArray(tJson.data) ? tJson.data : []
      transcriptionModels = rawTrans
        .filter(
          (m): m is { id: string; name?: string; created?: number } =>
            typeof m?.id === 'string' && !m.id.endsWith(':batch') && !m.id.startsWith('~'),
        )
        .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))
        .map((m) => ({
          id: m.id,
          name: m.name || m.id,
          created: m.created,
          sttApi: 'transcription' as const,
        }))

      for (const m of transcriptionModels) {
        markModelAsTranscription(m.id)
      }
    } catch (err) {
      logger.warn('OpenRouter', '전용 STT 모델 목록 파싱 실패 — 기본 목록 유지', err)
    }
  } else {
    logger.warn('OpenRouter', '전용 STT 모델 카탈로그 조회 건너뜀 (네트워크 또는 HTTP 오류)')
  }

  logger.info(
    'OpenRouter',
    `모델 카탈로그 동기화 완료 (전체 ${allModels.length}, 멀티모달 오디오 ${audioModels.length}, 전용 STT ${transcriptionModels.length})`,
  )

  return {
    allModels,
    audioModels,
    transcriptionModels,
  }
}

export async function testOpenRouterKey(settings: Pick<AppSettings, 'openRouterApiKey' | 'llmModel'>): Promise<{
  ok: boolean
  message: string
}> {
  try {
    const reply = await openRouterChat({
      apiKey: settings.openRouterApiKey,
      model: settings.llmModel,
      temperature: 0,
      maxTokens: 256,
      reasoningEffort: 'low',
      messages: [{ role: 'user', content: 'Reply with exactly: OK' }],
    })
    return {
      ok: true,
      message: `연결 성공! (${settings.llmModel} 응답: "${reply.slice(0, 30)}")`,
    }
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : '연결 테스트에 실패했습니다.',
    }
  }
}
