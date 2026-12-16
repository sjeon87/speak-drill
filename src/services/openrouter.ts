// OpenRouter BYOK client for both Chat LLM and Multimodal Audio STT

import type { AppSettings, OpenRouterModelInfo } from '../types'

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1'

export const RECOMMENDED_LLM_MODELS = [
  { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash (추천 · 빠르고 가성비 최고)' },
  { id: 'google/gemini-2.5-pro', label: 'Gemini 2.5 Pro (정밀 채점·심층 피드백)' },
  { id: 'openai/gpt-4o-mini', label: 'GPT-4o mini (안정적 · 빠름)' },
  { id: 'openai/gpt-4o', label: 'GPT-4o (고품질 영어 피드백)' },
  { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4 (자연스러운 스크립트·첨삭)' },
]

export const RECOMMENDED_STT_MODELS = [
  { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash Audio (추천 · 원음 그대로 전사)' },
  { id: 'google/gemini-2.0-flash-001', label: 'Gemini 2.0 Flash Audio (초저가·빠름)' },
  { id: 'openai/gpt-4o-audio-preview', label: 'GPT-4o Audio Preview (고정확도 영어 STT)' },
  { id: 'openai/gpt-4o-mini-audio-preview', label: 'GPT-4o mini Audio Preview (경량 STT)' },
]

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
    throw new OpenRouterError('OpenRouter API 키가 설정되지 않았습니다. [설정] 메뉴에서 BYOK 키를 입력해 주세요.')
  }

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

  const res = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(params.apiKey),
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    // Some models don't support response_format: json_object — retry once without jsonMode if 400
    if (res.status === 400 && params.jsonMode) {
      delete body.response_format
      const retry = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: buildHeaders(params.apiKey),
        body: JSON.stringify(body),
      })
      if (retry.ok) {
        const data = await retry.json()
        return extractAssistantText(data)
      }
      const retryText = await retry.text().catch(() => '')
      throw parseApiError(retry.status, retryText)
    }
    throw parseApiError(res.status, text)
  }

  const data = await res.json()
  return extractAssistantText(data)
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
    return ''
  }
  return cleaned
}

export async function fetchOpenRouterModels(apiKey?: string): Promise<{
  allModels: OpenRouterModelInfo[]
  audioModels: OpenRouterModelInfo[]
}> {
  const headers: HeadersInit = apiKey?.trim() ? buildHeaders(apiKey) : {}
  const res = await fetch(`${OPENROUTER_BASE_URL}/models`, { headers })
  if (!res.ok) {
    throw new OpenRouterError(`OpenRouter 모델 목록 조회 실패 (HTTP ${res.status})`, res.status)
  }
  const json = (await res.json()) as { data?: OpenRouterModelInfo[] }
  const list = Array.isArray(json.data) ? json.data : []

  const audioModels = list.filter((m) => {
    const mods = m.architecture?.input_modalities ?? []
    const modalityStr = (m.architecture?.modality ?? '').toLowerCase()
    return mods.includes('audio') || modalityStr.includes('audio')
  })

  return {
    allModels: list,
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
