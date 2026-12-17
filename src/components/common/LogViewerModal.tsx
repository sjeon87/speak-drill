import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Info,
  Monitor,
  Search,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
} from 'lucide-react'
import { useDiagnosticLogs } from '../../hooks/useDiagnosticLogs'
import {
  clearLogs,
  collectDiagnosticEnvironment,
  copyTextToClipboard,
  formatDiagnosticReport,
  formatSingleLogEntry,
  type LogEntry,
  type LogLevel,
} from '../../services/logger'

interface LogViewerModalProps {
  open: boolean
  onClose: () => void
}

type LevelFilter = 'all' | 'error' | 'warn' | 'info'

function formatLocalTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  const ms = String(d.getMilliseconds()).padStart(3, '0')
  return `${hh}:${mm}:${ss}.${ms}`
}

function getLevelMeta(level: LogLevel): {
  label: string
  badgeClass: string
  rowBgClass: string
} {
  switch (level) {
    case 'error':
      return {
        label: 'ERROR',
        badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
        rowBgClass: 'bg-rose-50/40',
      }
    case 'warn':
      return {
        label: 'WARN',
        badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
        rowBgClass: 'bg-amber-50/30',
      }
    case 'info':
      return {
        label: 'INFO',
        badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
        rowBgClass: 'bg-white',
      }
    default:
      return {
        label: 'DEBUG',
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
        rowBgClass: 'bg-white',
      }
  }
}

export const LogViewerModal: React.FC<LogViewerModalProps> = ({ open, onClose }) => {
  const { logs, counts } = useDiagnosticLogs()
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [newestFirst, setNewestFirst] = useState(true)
  const [showEnv, setShowEnv] = useState(false)
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [copiedEntryId, setCopiedEntryId] = useState<string | null>(null)
  const [manualCopyText, setManualCopyText] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  const env = useMemo(() => (open ? collectDiagnosticEnvironment() : null), [open])

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matched = logs.filter((entry) => {
      if (levelFilter === 'error' && entry.level !== 'error') return false
      if (levelFilter === 'warn' && entry.level !== 'warn' && entry.level !== 'error') {
        return false
      }
      if (levelFilter === 'info' && entry.level !== 'info' && entry.level !== 'debug') {
        return false
      }
      if (!q) return true
      return (
        entry.message.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        (entry.detail?.toLowerCase().includes(q) ?? false)
      )
    })
    return newestFirst ? [...matched].reverse() : matched
  }, [logs, levelFilter, searchQuery, newestFirst])

  if (!open) return null

  const isFiltered = levelFilter !== 'all' || searchQuery.trim().length > 0

  const handleCopyReport = async (targetEntries: LogEntry[], label?: string) => {
    const report = formatDiagnosticReport(targetEntries, label)
    const ok = await copyTextToClipboard(report)
    if (ok) {
      setManualCopyText(null)
      setCopyState('copied')
      window.setTimeout(() => setCopyState('idle'), 2200)
    } else {
      setCopyState('failed')
      setManualCopyText(report)
    }
  }

  const handleCopySingle = async (entry: LogEntry) => {
    const text = formatSingleLogEntry(entry)
    const ok = await copyTextToClipboard(text)
    if (ok) {
      setCopiedEntryId(entry.id)
      window.setTimeout(() => {
        setCopiedEntryId((prev) => (prev === entry.id ? null : prev))
      }, 1800)
    } else {
      setManualCopyText(text)
    }
  }

  const handleDownloadTxt = () => {
    const report = formatDiagnosticReport(
      logs,
      isFiltered ? `화면 필터: level=${levelFilter}, query="${searchQuery}"` : undefined,
    )
    const blob = new Blob([report], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    a.href = url
    a.download = `speakdrill-logs-${stamp}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const toggleExpand = (entry: LogEntry) => {
    setExpandedIds((prev) => {
      const current = prev[entry.id] ?? entry.level === 'error'
      return { ...prev, [entry.id]: !current }
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="진단 로그 뷰어"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 p-2.5 backdrop-blur-[1px] sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-4 py-3.5 text-white sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-orange-400">
              <Terminal className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold sm:text-base">진단 로그 (문제 해결 · 복사)</h2>
                {counts.error > 0 && (
                  <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-200 ring-1 ring-rose-400/40">
                    오류 {counts.error}
                  </span>
                )}
                {counts.warn > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-200 ring-1 ring-amber-400/40">
                    경고 {counts.warn}
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-slate-300">
                API·마이크·TTS·저장소·런타임 오류를 기록하며, 복사 시 API 키는 자동 마스킹됩니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="진단 로그 닫기"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopyReport(logs)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition-colors cursor-pointer ${
                copyState === 'copied'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-[#F26522] hover:bg-orange-600'
              }`}
            >
              {copyState === 'copied' ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  전체 로그 복사됨!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  전체 로그 복사 ({logs.length})
                </>
              )}
            </button>

            {isFiltered && filteredLogs.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  handleCopyReport(
                    [...filteredLogs].sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
                    `필터 적용: level=${levelFilter}, query="${searchQuery}"`,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                필터 결과 복사 ({filteredLogs.length})
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadTxt}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              TXT 저장
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowEnv((s) => !s)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                showEnv
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              환경 정보
            </button>

            <button
              type="button"
              onClick={() => setNewestFirst((v) => !v)}
              title="정렬 순서 변경"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              {newestFirst ? '최신순' : '시간순'}
            </button>

            <button
              type="button"
              disabled={logs.length === 0}
              onClick={() => {
                clearLogs()
                setManualCopyText(null)
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              비우기
            </button>
          </div>
        </div>

        {/* Manual Copy Fallback Box (shown only if clipboard API and execCommand both failed) */}
        {manualCopyText !== null && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 sm:px-5">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold text-amber-900">
              <span>자동 복사가 제한된 브라우저입니다. 아래 상자를 길게 눌러 직접 복사해 주세요.</span>
              <button
                type="button"
                onClick={() => setManualCopyText(null)}
                className="text-amber-700 hover:underline cursor-pointer"
              >
                닫기
              </button>
            </div>
            <textarea
              readOnly
              rows={5}
              value={manualCopyText}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-lg border border-amber-300 bg-white p-2 font-mono text-[11px] text-slate-800 focus:outline-none"
            />
          </div>
        )}

        {/* Environment Snapshot */}
        {showEnv && env && (
          <div className="border-b border-slate-200 bg-indigo-50/40 px-4 py-3 text-[11px] text-slate-700 sm:px-5">
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <span className="font-bold text-slate-900">상태: </span>
                {env.online ? '온라인' : '오프라인'} ·{' '}
                {env.isStandalonePwa ? 'PWA 앱 모드' : '웹 브라우저'} · SW{' '}
                {env.hasServiceWorkerController ? '활성' : '비활성'}
              </div>
              <div>
                <span className="font-bold text-slate-900">화면: </span>
                {env.viewport} · {env.language}
              </div>
              {env.settingsSummary && (
                <div className="sm:col-span-2">
                  <span className="font-bold text-slate-900">설정 요약: </span>
                  API 키 {env.settingsSummary.hasApiKey ? '설정됨' : '미설정'} · STT{' '}
                  <code className="rounded bg-white px-1 py-0.5 font-mono">
                    {env.settingsSummary.sttEngine}
                  </code>{' '}
                  ({env.settingsSummary.sttModel}) · LLM{' '}
                  <code className="rounded bg-white px-1 py-0.5 font-mono">
                    {env.settingsSummary.llmModel}
                  </code>
                </div>
              )}
              <div className="sm:col-span-2">
                <span className="font-bold text-slate-900">브라우저 기능: </span>
                마이크 {env.capabilities.mediaDevices ? '✓' : '✗'} · MediaRecorder{' '}
                {env.capabilities.mediaRecorder ? '✓' : '✗'} · TTS{' '}
                {env.capabilities.speechSynthesis
                  ? `✓ (음성 ${env.capabilities.speechVoicesCount}개)`
                  : '✗'}{' '}
                · Web STT {env.capabilities.speechRecognition ? '✓' : '✗'} · IndexedDB{' '}
                {env.capabilities.indexedDB ? '✓' : '✗'}
              </div>
              <div className="break-all text-slate-500 sm:col-span-2">
                <span className="font-bold text-slate-700">UA: </span>
                {env.userAgent}
              </div>
            </div>
          </div>
        )}

        {/* Filters & Search */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-white px-4 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: '전체', count: counts.total },
                { id: 'error', label: '오류', count: counts.error },
                { id: 'warn', label: '경고 이상', count: counts.error + counts.warn },
                { id: 'info', label: '정보', count: counts.info + counts.debug },
              ] as Array<{ id: LevelFilter; label: string; count: number }>
            ).map((tab) => {
              const active = levelFilter === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLevelFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label} <span className="opacity-75">({tab.count})</span>
                </button>
              )
            })}
          </div>

          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="메시지, 카테고리, 오류 코드 검색..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs focus:border-[#F26522] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Log Entries List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white">
          {filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <Terminal className="h-8 w-8 text-slate-300" />
              <p className="mt-2.5 text-sm font-bold text-slate-600">
                {logs.length === 0
                  ? '기록된 로그가 없습니다.'
                  : '선택한 필터/검색어에 해당하는 로그가 없습니다.'}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                앱을 사용하는 동안 발생하는 주요 이벤트와 오류가 자동으로 이곳에 저장됩니다.
              </p>
            </div>
          ) : (
            filteredLogs.map((entry) => {
              const meta = getLevelMeta(entry.level)
              const hasDetail = Boolean(entry.detail)
              const isExpanded = expandedIds[entry.id] ?? entry.level === 'error'
              return (
                <div key={entry.id} className={`px-4 py-2.5 sm:px-5 ${meta.rowBgClass}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      {hasDetail ? (
                        <button
                          type="button"
                          onClick={() => toggleExpand(entry)}
                          aria-label="상세 정보 펼치기/접기"
                          className="mt-0.5 rounded p-0.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                      ) : (
                        <span className="mt-0.5 inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center text-slate-300">
                          {entry.level === 'error' ? (
                            <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
                          ) : entry.level === 'warn' ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                          ) : (
                            <Info className="h-3.5 w-3.5 text-sky-500" />
                          )}
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] text-slate-400">
                            {formatLocalTime(entry.timestamp)}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.25 font-mono text-[10px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.25 text-[10px] font-bold text-slate-600">
                            {entry.category}
                          </span>
                        </div>

                        <p
                          className={`mt-1 break-words text-xs leading-relaxed ${
                            entry.level === 'error'
                              ? 'font-semibold text-rose-950'
                              : 'text-slate-800'
                          }`}
                        >
                          {entry.message}
                        </p>

                        {hasDetail && isExpanded && (
                          <pre className="mt-2 max-h-60 overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-2.5 font-mono text-[11px] leading-relaxed text-slate-100 whitespace-pre-wrap break-all">
                            {entry.detail}
                          </pre>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopySingle(entry)}
                      title="이 로그만 복사"
                      className="shrink-0 rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                    >
                      {copiedEntryId === entry.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500 sm:px-5">
          <span className="flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            최근 최대 300건의 로그가 브라우저에 보관되며, API 키는 절대 포함되지 않습니다.
          </span>
          <span className="font-mono text-slate-400">
            표시 {filteredLogs.length} / 전체 {logs.length}
          </span>
        </div>
      </div>
    </div>
  )
}
