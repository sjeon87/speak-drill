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

export async function openRouterChat(params: {
  apiKey: string
  model: string
  messages: ChatMessage[]
  temperature?: number
  maxTokens?: number
  jsonMode?: boolean
}): Promise<string> {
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
    // Some models don't support response_format: json_object — retry once without jsonMode if 400
    if (res.status === 400 && params.jsonMode) {
      logger.warn('OpenRouter', `HTTP 400 발생으로 json_object 모드 제외 후 재시도 (${params.model})`, {
        model: params.model,
        status: res.status,
        bodySnippet: text.slice(0, 400),
      })
      delete body.response_format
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
        const data = await retry.json()
        const output = extractAssistantText(data)
        logger.info('OpenRouter', `재시도 응답 성공 (${params.model})`, {
          model: params.model,
          elapsedMs: Date.now() - startedAt,
          outputChars: output.length,
        })
        return output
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

  const data = await res.json()
  const output = extractAssistantText(data)
  if (!output) {
    logger.warn('OpenRouter', `응답 본문이 비어 있습니다 (${params.model})`, {
      model: params.model,
      hasAudio,
      elapsedMs: Date.now() - startedAt,
    })
  } else {
    logger.info('OpenRouter', `응답 성공 (${params.model})`, {
      model: params.model,
      hasAudio,
      jsonMode: Boolean(params.jsonMode),
      elapsedMs: Date.now() - startedAt,
      outputChars: output.length,
    })
  }
  return output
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

export function extractJsonFromText<T>(raw: string): T {
  const trimmed = raw.trim()
  // 1. Direct parse
  try {
    return JSON.parse(trimmed) as T
  } catch {
    // continue
  }

  // 2. Markdown code fence ```json ... ```
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1].trim()) as T
    } catch {
      // continue
    }
  }

  // 3. First outermost { ... } or [ ... ]
  const firstObj = trimmed.indexOf('{')
  const lastObj = trimmed.lastIndexOf('}')
  if (firstObj !== -1 && lastObj > firstObj) {
    try {
      return JSON.parse(trimmed.slice(firstObj, lastObj + 1)) as T
    } catch {
      // continue
    }
  }

  const firstArr = trimmed.indexOf('[')
  const lastArr = trimmed.lastIndexOf(']')
  if (firstArr !== -1 && lastArr > firstArr) {
    try {
      return JSON.parse(trimmed.slice(firstArr, lastArr + 1)) as T
    } catch {
      // continue
    }
  }

  logger.error('OpenRouter', 'AI 응답 JSON 파싱 실패', {
    rawLength: trimmed.length,
    rawPreview: trimmed.slice(0, 500),
  })
  throw new Error('AI 응답을 JSON으로 파싱하지 못했습니다. 다시 시도해 주세요.')
}

export async function openRouterChatJson<T>(params: {
  apiKey: string
  model: string
  messages: ChatMessage[]
  temperature?: number
  maxTokens?: number
}): Promise<T> {
  const text = await openRouterChat({
    ...params,
    jsonMode: true,
  })
  return extractJsonFromText<T>(text)
}

/**
 * Transcribe 16kHz Mono PCM WAV audio via OpenRouter multimodal input_audio.
 * Strictly instructs the model to preserve exact spoken grammar errors and fillers
 * (critical for accurate OPIc grading and grammar error detection!).
 */
export async function transcribeAudioViaOpenRouter(params: {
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
  logger.info('STT', `OpenRouter Audio STT 요청 시작 (${params.sttModel}, ~${approxKb}KB)`)

  const result = await openRouterChat({
    apiKey: params.apiKey,
    model: params.sttModel,
    temperature: 0,
    maxTokens: 1500,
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
    logger.warn('STT', `OpenRouter Audio STT 무음 판정 ([NO_SPEECH], ${params.sttModel})`)
    return ''
  }
  logger.info('STT', `OpenRouter Audio STT 완료 (${cleaned.length}자)`, {
    sttModel: params.sttModel,
    approxKb,
  })
  return cleaned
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
}> {
  const headers: HeadersInit = apiKey?.trim() ? buildHeaders(apiKey) : {}
  let res: Response
  try {
    res = await fetch(`${OPENROUTER_BASE_URL}/models`, { headers })
  } catch (err) {
    logger.error('OpenRouter', '모델 카탈로그 네트워크 조회 실패', err)
    throw new OpenRouterError(
      `OpenRouter 모델 목록에 연결하지 못했습니다. (${err instanceof Error ? err.message : String(err)})`,
    )
  }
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

  const audioModels = allModels.filter((m) => {
    const mods = m.architecture?.input_modalities ?? []
    const modalityStr = (m.architecture?.modality ?? '').toLowerCase()
    return (mods.includes('audio') || modalityStr.includes('audio')) && !m.id.includes('lyria')
  })

  logger.info('OpenRouter', `모델 카탈로그 동기화 완료 (전체 ${allModels.length}, 오디오 ${audioModels.length})`)

  return {
    allModels,
    audioModels,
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
      maxTokens: 32,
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
