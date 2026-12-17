// Client-side diagnostic logger with secret redaction, localStorage persistence,
// global error/rejection/console capture, and formatted report export.

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export type LogCategory =
  | 'App'
  | 'Runtime'
  | 'OpenRouter'
  | 'STT'
  | 'Audio'
  | 'TTS'
  | 'Storage'
  | 'Exam'
  | 'Script'
  | 'Grammar'
  | 'PWA'
  | 'Console'

export interface LogEntry {
  id: string
  timestamp: string
  level: LogLevel
  category: LogCategory
  message: string
  detail?: string
}

export interface DiagnosticEnvironment {
  generatedAt: string
  url: string
  userAgent: string
  language: string
  viewport: string
  online: boolean
  isStandalonePwa: boolean
  hasServiceWorkerController: boolean
  capabilities: {
    mediaDevices: boolean
    mediaRecorder: boolean
    audioContext: boolean
    speechSynthesis: boolean
    speechVoicesCount: number
    speechRecognition: boolean
    indexedDB: boolean
    clipboardApi: boolean
  }
  settingsSummary: {
    hasApiKey: boolean
    llmModel: string
    sttModel: string
    sttEngine: string
    ttsVoiceName: string
    targetGrade: string
  } | null
}

const LOG_STORAGE_KEY = 'speakdrill_diagnostic_logs_v1'
const SETTINGS_STORAGE_KEY = 'speakdrill_settings_v1'
const MAX_LOG_ENTRIES = 300
const MAX_DETAIL_CHARS = 4000
const MAX_STRING_FIELD_CHARS = 600

const SENSITIVE_KEY_PATTERN = /api[-_]?key|authorization|bearer|secret|password|token|base64wav/i

let entriesSnapshot: LogEntry[] = []
let initialized = false
let inConsoleHook = false
let sequence = 0

const logListeners = new Set<() => void>()
const openViewerListeners = new Set<() => void>()

export function sanitizeText(input: string): string {
  return input
    .replace(/sk-or-v1-[A-Za-z0-9_-]+/g, '[REDACTED_OPENROUTER_KEY]')
    .replace(/\bsk-[A-Za-z0-9_-]{20,}\b/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  return `${text.slice(0, max)}\n... [truncated ${text.length - max} chars]`
}

function formatErrorObject(err: Error): Record<string, unknown> {
  const out: Record<string, unknown> = {
    name: err.name,
    message: sanitizeText(err.message),
  }
  const extra = err as Error & { status?: unknown; code?: unknown; cause?: unknown }
  if (extra.status !== undefined) out.status = extra.status
  if (extra.code !== undefined) out.code = extra.code
  if (err.stack) out.stack = sanitizeText(err.stack)
  if (extra.cause !== undefined) {
    out.cause =
      extra.cause instanceof Error
        ? formatErrorObject(extra.cause)
        : sanitizeText(String(extra.cause))
  }
  return out
}

export function serializeDetail(detail: unknown): string | undefined {
  if (detail === undefined || detail === null) return undefined
  if (typeof detail === 'string') {
    const cleaned = sanitizeText(detail.trim())
    return cleaned ? truncate(cleaned, MAX_DETAIL_CHARS) : undefined
  }
  if (detail instanceof Error) {
    return truncate(JSON.stringify(formatErrorObject(detail), null, 2), MAX_DETAIL_CHARS)
  }

  try {
    const seen = new WeakSet<object>()
    const json = JSON.stringify(
      detail,
      (key, value: unknown) => {
        if (key && SENSITIVE_KEY_PATTERN.test(key)) {
          if (typeof value === 'string' && key.toLowerCase().includes('base64')) {
            return `[base64 omitted: ${value.length} chars]`
          }
          return '[REDACTED]'
        }
        if (value instanceof Error) {
          return formatErrorObject(value)
        }
        if (typeof value === 'string') {
          const clean = sanitizeText(value)
          return clean.length > MAX_STRING_FIELD_CHARS
            ? `${clean.slice(0, MAX_STRING_FIELD_CHARS)}... [${clean.length} chars]`
            : clean
        }
        if (typeof value === 'object' && value !== null) {
          if (seen.has(value)) return '[Circular]'
          seen.add(value)
        }
        return value
      },
      2,
    )
    if (!json || json === '{}') return undefined
    return truncate(sanitizeText(json), MAX_DETAIL_CHARS)
  } catch {
    return truncate(sanitizeText(String(detail)), MAX_DETAIL_CHARS)
  }
}

function loadPersistedLogs(): LogEntry[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(LOG_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (item): item is LogEntry =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.timestamp === 'string' &&
          typeof item.level === 'string' &&
          typeof item.category === 'string' &&
          typeof item.message === 'string',
      )
      .slice(-MAX_LOG_ENTRIES)
  } catch {
    return []
  }
}

function persistLogs(entries: LogEntry[]): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // If localStorage is full, retry with a smaller tail so logging never throws
    try {
      localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(entries.slice(-60)))
    } catch {
      // ignore storage quota exhaustion
    }
  }
}

function emitChange(): void {
  for (const listener of logListeners) {
    try {
      listener()
    } catch {
      // isolate subscriber errors
    }
  }
}

function addEntry(
  level: LogLevel,
  category: LogCategory,
  message: string,
  detail?: unknown,
): LogEntry {
  const entry: LogEntry = {
    id: `log_${Date.now()}_${++sequence}`,
    timestamp: new Date().toISOString(),
    level,
    category,
    message: sanitizeText(message),
    detail: serializeDetail(detail),
  }

  const next = [...entriesSnapshot, entry]
  entriesSnapshot =
    next.length > MAX_LOG_ENTRIES ? next.slice(next.length - MAX_LOG_ENTRIES) : next
  persistLogs(entriesSnapshot)
  emitChange()
  return entry
}

export const logger = {
  debug(category: LogCategory, message: string, detail?: unknown): LogEntry {
    return addEntry('debug', category, message, detail)
  },
  info(category: LogCategory, message: string, detail?: unknown): LogEntry {
    return addEntry('info', category, message, detail)
  },
  warn(category: LogCategory, message: string, detail?: unknown): LogEntry {
    return addEntry('warn', category, message, detail)
  },
  error(category: LogCategory, message: string, detail?: unknown): LogEntry {
    return addEntry('error', category, message, detail)
  },
}

export function getLogs(): LogEntry[] {
  return entriesSnapshot
}

export function subscribeLogs(listener: () => void): () => void {
  logListeners.add(listener)
  return () => {
    logListeners.delete(listener)
  }
}

export function clearLogs(): void {
  entriesSnapshot = []
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(LOG_STORAGE_KEY)
    } catch {
      // ignore
    }
  }
  emitChange()
}

export function subscribeOpenLogViewer(listener: () => void): () => void {
  openViewerListeners.add(listener)
  return () => {
    openViewerListeners.delete(listener)
  }
}

export function requestOpenLogViewer(): void {
  for (const listener of openViewerListeners) {
    try {
      listener()
    } catch {
      // ignore
    }
  }
}

export function collectDiagnosticEnvironment(): DiagnosticEnvironment {
  if (typeof window === 'undefined') {
    return {
      generatedAt: new Date().toISOString(),
      url: '',
      userAgent: 'non-browser',
      language: '',
      viewport: '',
      online: true,
      isStandalonePwa: false,
      hasServiceWorkerController: false,
      capabilities: {
        mediaDevices: false,
        mediaRecorder: false,
        audioContext: false,
        speechSynthesis: false,
        speechVoicesCount: 0,
        speechRecognition: false,
        indexedDB: false,
        clipboardApi: false,
      },
      settingsSummary: null,
    }
  }

  const w = window as unknown as {
    AudioContext?: unknown
    webkitAudioContext?: unknown
    SpeechRecognition?: unknown
    webkitSpeechRecognition?: unknown
  }
  const nav = navigator as Navigator & { standalone?: boolean }
  const isStandalonePwa =
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
    Boolean(window.matchMedia?.('(display-mode: window-controls-overlay)').matches) ||
    nav.standalone === true

  let speechVoicesCount = 0
  try {
    if ('speechSynthesis' in window) {
      speechVoicesCount = window.speechSynthesis.getVoices().length
    }
  } catch {
    speechVoicesCount = 0
  }

  let settingsSummary: DiagnosticEnvironment['settingsSummary'] = null
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      settingsSummary = {
        hasApiKey:
          typeof parsed.openRouterApiKey === 'string' && parsed.openRouterApiKey.trim().length > 0,
        llmModel: typeof parsed.llmModel === 'string' ? parsed.llmModel : '(default)',
        sttModel: typeof parsed.sttModel === 'string' ? parsed.sttModel : '(default)',
        sttEngine: typeof parsed.sttEngine === 'string' ? parsed.sttEngine : '(default)',
        ttsVoiceName:
          typeof parsed.ttsVoiceName === 'string' && parsed.ttsVoiceName
            ? parsed.ttsVoiceName
            : '(auto)',
        targetGrade: typeof parsed.targetGrade === 'string' ? parsed.targetGrade : '(default)',
      }
    }
  } catch {
    settingsSummary = null
  }

  return {
    generatedAt: new Date().toISOString(),
    url: `${window.location.origin}${window.location.pathname}`,
    userAgent: navigator.userAgent,
    language: navigator.language,
    viewport: `${window.innerWidth}x${window.innerHeight} (dpr=${window.devicePixelRatio ?? 1})`,
    online: navigator.onLine,
    isStandalonePwa,
    hasServiceWorkerController: Boolean(navigator.serviceWorker?.controller),
    capabilities: {
      mediaDevices: Boolean(navigator.mediaDevices?.getUserMedia),
      mediaRecorder: typeof MediaRecorder !== 'undefined',
      audioContext: Boolean(w.AudioContext || w.webkitAudioContext),
      speechSynthesis: 'speechSynthesis' in window,
      speechVoicesCount,
      speechRecognition: Boolean(w.SpeechRecognition || w.webkitSpeechRecognition),
      indexedDB: typeof indexedDB !== 'undefined',
      clipboardApi: Boolean(navigator.clipboard?.writeText),
    },
    settingsSummary,
  }
}

export function formatSingleLogEntry(entry: LogEntry): string {
  const header = `[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.category}] ${entry.message}`
  if (!entry.detail) return header
  const indented = entry.detail
    .split('\n')
    .map((line) => `  ${line}`)
    .join('\n')
  return `${header}\n${indented}`
}

export function formatDiagnosticReport(
  entries: LogEntry[] = entriesSnapshot,
  note?: string,
): string {
  const env = collectDiagnosticEnvironment()
  const counts = { error: 0, warn: 0, info: 0, debug: 0 }
  for (const e of entries) {
    counts[e.level] += 1
  }

  const lines: string[] = [
    '=== SpeakDrill Diagnostic Log Report ===',
    `Generated: ${env.generatedAt} (${new Date().toLocaleString('ko-KR')})`,
    `URL: ${env.url}`,
    `Online: ${env.online} | PWA Standalone: ${env.isStandalonePwa} | SW Active: ${env.hasServiceWorkerController}`,
    `Viewport: ${env.viewport} | Lang: ${env.language}`,
    `User-Agent: ${env.userAgent}`,
    `Capabilities: mic=${env.capabilities.mediaDevices}, mediaRecorder=${env.capabilities.mediaRecorder}, audioCtx=${env.capabilities.audioContext}, tts=${env.capabilities.speechSynthesis}(voices=${env.capabilities.speechVoicesCount}), webStt=${env.capabilities.speechRecognition}, idb=${env.capabilities.indexedDB}`,
  ]

  if (env.settingsSummary) {
    const s = env.settingsSummary
    lines.push(
      `Settings: apiKey=${s.hasApiKey ? 'SET' : 'EMPTY'} | sttEngine=${s.sttEngine} | sttModel=${s.sttModel} | llmModel=${s.llmModel} | ttsVoice=${s.ttsVoiceName} | target=${s.targetGrade}`,
    )
  }

  if (note) {
    lines.push(`Note: ${sanitizeText(note)}`)
  }

  lines.push(
    `Logs: total=${entries.length} (error=${counts.error}, warn=${counts.warn}, info=${counts.info}, debug=${counts.debug})`,
    '----------------------------------------',
  )

  if (entries.length === 0) {
    lines.push('(기록된 로그가 없습니다)')
  } else {
    for (const entry of entries) {
      lines.push(formatSingleLogEntry(entry))
    }
  }

  lines.push('=== End of Diagnostic Log ===')
  return lines.join('\n')
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof window === 'undefined') return false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fallback to textarea copy below (e.g., iOS Safari / unfocused document / non-HTTPS)
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-9999px'
    textarea.style.left = '-9999px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    textarea.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

function stringifyConsoleArgs(args: unknown[]): { message: string; detail?: unknown } {
  if (args.length === 0) return { message: '(empty console call)' }
  const first = args[0]
  const message =
    first instanceof Error
      ? `${first.name}: ${first.message}`
      : typeof first === 'string'
        ? first
        : serializeDetail(first) ?? String(first)

  if (args.length === 1) {
    return {
      message: truncate(sanitizeText(message), 240),
      detail: first instanceof Error ? first : message.length > 240 ? message : undefined,
    }
  }

  return {
    message: truncate(sanitizeText(message), 240),
    detail: args.map((arg) => (arg instanceof Error ? formatErrorObject(arg) : arg)),
  }
}

export function initGlobalLogger(): void {
  if (initialized) return
  initialized = true

  entriesSnapshot = loadPersistedLogs()

  if (typeof window === 'undefined') return

  const env = collectDiagnosticEnvironment()
  logger.info('App', 'SpeakDrill 세션 시작', {
    online: env.online,
    pwa: env.isStandalonePwa,
    viewport: env.viewport,
    capabilities: env.capabilities,
    settings: env.settingsSummary,
  })

  window.addEventListener('error', (event) => {
    const err = event.error
    const msg = event.message || (err instanceof Error ? err.message : '처리되지 않은 런타임 오류')
    logger.error('Runtime', `Uncaught Error: ${msg}`, {
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
      error: err instanceof Error ? formatErrorObject(err) : err,
    })
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason
    const msg =
      reason instanceof Error
        ? `${reason.name}: ${reason.message}`
        : typeof reason === 'string'
          ? reason
          : '처리되지 않은 Promise 거부'
    logger.error('Runtime', `Unhandled Rejection: ${msg}`, reason)
  })

  const origError = console.error.bind(console)
  const origWarn = console.warn.bind(console)

  console.error = (...args: unknown[]) => {
    origError(...args)
    if (inConsoleHook) return
    inConsoleHook = true
    try {
      const { message, detail } = stringifyConsoleArgs(args)
      logger.error('Console', message, detail)
    } finally {
      inConsoleHook = false
    }
  }

  console.warn = (...args: unknown[]) => {
    origWarn(...args)
    if (inConsoleHook) return
    inConsoleHook = true
    try {
      const { message, detail } = stringifyConsoleArgs(args)
      logger.warn('Console', message, detail)
    } finally {
      inConsoleHook = false
    }
  }
}
