import React from 'react'
import { AlertTriangle, Check, Copy, RefreshCw, RotateCcw, Terminal } from 'lucide-react'
import {
  copyTextToClipboard,
  formatDiagnosticReport,
  getLogs,
  logger,
} from '../../services/logger'

interface ErrorBoundaryProps {
  children: React.ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  errorMessage: string
  copied: boolean
  showPreview: boolean
  manualCopyText: string | null
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = {
      hasError: false,
      errorMessage: '',
      copied: false,
      showPreview: false,
      manualCopyText: null,
    }
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || '예기치 않은 화면 오류가 발생했습니다.',
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    logger.error('Runtime', `React 렌더링 오류: ${error.message}`, {
      error,
      componentStack: info.componentStack,
    })
  }

  private handleCopyLogs = async () => {
    const report = formatDiagnosticReport(getLogs(), 'React ErrorBoundary 크래시 리포트')
    const ok = await copyTextToClipboard(report)
    if (ok) {
      this.setState({ copied: true, manualCopyText: null })
      window.setTimeout(() => {
        this.setState({ copied: false })
      }, 2200)
    } else {
      this.setState({ manualCopyText: report })
    }
  }

  private handleRetry = () => {
    this.setState({
      hasError: false,
      errorMessage: '',
      copied: false,
      showPreview: false,
      manualCopyText: null,
    })
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children
    }

    const reportText =
      this.state.manualCopyText ??
      (this.state.showPreview
        ? formatDiagnosticReport(getLogs(), 'React ErrorBoundary 크래시 리포트')
        : '')

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] p-4">
        <div className="w-full max-w-2xl rounded-2xl border border-rose-200 bg-white p-6 shadow-lg sm:p-8">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-extrabold text-slate-900">
                화면 표시 중 문제가 발생했습니다
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                아래 버튼으로 진단 로그를 복사해 전달해 주시면 원인을 빠르게 확인할 수 있습니다.
                (API 키 등 민감 정보는 자동으로 제외됩니다.)
              </p>
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 font-mono text-xs text-rose-900 break-words">
                {this.state.errorMessage}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={this.handleCopyLogs}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold text-white cursor-pointer ${
                this.state.copied
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-[#F26522] hover:bg-orange-600'
              }`}
            >
              {this.state.copied ? (
                <>
                  <Check className="h-4 w-4" />
                  진단 로그 복사됨!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  진단 로그 전체 복사
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => this.setState((s) => ({ showPreview: !s.showPreview }))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Terminal className="h-4 w-4" />
              {this.state.showPreview ? '로그 숨기기' : '로그 미리보기'}
            </button>

            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              복구 시도
            </button>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              새로고침
            </button>
          </div>

          {(this.state.showPreview || this.state.manualCopyText !== null) && (
            <div className="mt-4">
              {this.state.manualCopyText !== null && (
                <p className="mb-1.5 text-xs font-bold text-amber-800">
                  자동 복사가 제한되었습니다. 아래 로그를 선택해 복사해 주세요.
                </p>
              )}
              <textarea
                readOnly
                rows={10}
                value={reportText}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded-xl border border-slate-300 bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100 focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>
    )
  }
}
