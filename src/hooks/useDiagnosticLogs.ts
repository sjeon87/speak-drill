import { useMemo, useSyncExternalStore } from 'react'
import { getLogs, subscribeLogs, type LogEntry } from '../services/logger'

export interface LogCounts {
  total: number
  error: number
  warn: number
  info: number
  debug: number
}

export function useDiagnosticLogs(): {
  logs: LogEntry[]
  counts: LogCounts
} {
  const logs = useSyncExternalStore(subscribeLogs, getLogs, getLogs)

  const counts = useMemo<LogCounts>(() => {
    const c: LogCounts = { total: logs.length, error: 0, warn: 0, info: 0, debug: 0 }
    for (const entry of logs) {
      c[entry.level] += 1
    }
    return c
  }, [logs])

  return { logs, counts }
}
