import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Share, WifiOff, X } from 'lucide-react'
import { LogViewerModal } from './components/common/LogViewerModal'
import { Sidebar } from './components/common/Sidebar'
import { Dashboard } from './components/dashboard/Dashboard'
import { MockExamFlow } from './components/exam/MockExamFlow'
import { GrammarTrainer } from './components/grammar/GrammarTrainer'
import { ScriptStudio } from './components/scripts/ScriptStudio'
import { SettingsView } from './components/settings/SettingsView'
import { useDiagnosticLogs } from './hooks/useDiagnosticLogs'
import { usePwa } from './hooks/usePwa'
import { subscribeOpenLogViewer } from './services/logger'
import {
  loadExamSessions,
  loadGrammarProgress,
  loadScripts,
  loadSettings,
  recordGrammarAttempt,
  saveScripts,
  saveSettings,
} from './services/storage'
import type {
  AppSettings,
  GrammarCategory,
  GrammarProgressMap,
  MockExamSession,
  NavTab,
  OpicScript,
} from './types'

function resolveInitialTabFromUrl(): NavTab {
  if (typeof window === 'undefined') return 'dashboard'
  const tab = new URLSearchParams(window.location.search).get('tab')
  if (tab === 'exam' || tab === 'scripts' || tab === 'grammar' || tab === 'settings') {
    return tab
  }
  return 'dashboard'
}

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>(() => resolveInitialTabFromUrl())
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  const [scripts, setScripts] = useState<OpicScript[]>(() => loadScripts())
  const [grammarProgress, setGrammarProgress] = useState<GrammarProgressMap>(() =>
    loadGrammarProgress(),
  )
  const [examHistory, setExamHistory] = useState<MockExamSession[]>([])
  const [showIosInstallGuide, setShowIosInstallGuide] = useState(false)
  const [showLogViewer, setShowLogViewer] = useState(false)

  const pwa = usePwa()
  const { counts: logCounts } = useDiagnosticLogs()

  // Cross-feature deep-link states (e.g., Report Weakness -> Grammar Category or Script Topic)
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null)
  const [focusedGrammarCat, setFocusedGrammarCat] = useState<GrammarCategory | undefined>(undefined)
  const [scriptTopicHint, setScriptTopicHint] = useState<string | undefined>(undefined)
  const [scriptPromptHint, setScriptPromptHint] = useState<string | undefined>(undefined)

  const refreshExams = useCallback(async () => {
    const list = await loadExamSessions()
    setExamHistory(list)
  }, [])

  useEffect(() => {
    let active = true
    loadExamSessions().then((list) => {
      if (active) setExamHistory(list)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    return subscribeOpenLogViewer(() => {
      setShowLogViewer(true)
    })
  }, [])

  const handleChangeSettings = (next: AppSettings) => {
    setSettings(next)
    saveSettings(next)
  }

  const handleUpdateVolume = (vol: number) => {
    handleChangeSettings({ ...settings, ttsVolume: vol })
  }

  const handleSaveScript = (script: OpicScript) => {
    setScripts((prev) => {
      const next = [script, ...prev]
      saveScripts(next)
      return next
    })
  }

  const handleUpdateScript = (script: OpicScript) => {
    setScripts((prev) => {
      const next = prev.map((s) => (s.id === script.id ? script : s))
      saveScripts(next)
      return next
    })
  }

  const handleDeleteScript = (id: string) => {
    setScripts((prev) => {
      const next = prev.filter((s) => s.id !== id)
      saveScripts(next)
      return next
    })
  }

  const handleRecordGrammar = (category: GrammarCategory, isCorrect: boolean) => {
    const updated = recordGrammarAttempt(category, isCorrect)
    setGrammarProgress(updated)
  }

  const handleGoToGrammar = (category?: GrammarCategory) => {
    setFocusedGrammarCat(category)
    setActiveTab('grammar')
  }

  const handleGoToScript = (topicLabelKo?: string, prompt?: string) => {
    setScriptTopicHint(topicLabelKo)
    setScriptPromptHint(prompt)
    setActiveTab('scripts')
  }

  const handleOpenReport = (examId: string) => {
    setSelectedReportId(examId)
    setActiveTab('exam')
  }

  const handleDataCleared = async () => {
    setScripts([])
    setGrammarProgress(loadGrammarProgress())
    setSelectedReportId(null)
    await refreshExams()
  }

  const handleInstallClick = async () => {
    if (pwa.canInstall) {
      await pwa.promptInstall()
      return
    }
    if (pwa.isIosSafari) {
      setShowIosInstallGuide(true)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8FA] lg:flex-row">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab !== 'exam') setSelectedReportId(null)
          setActiveTab(tab)
        }}
        hasApiKey={Boolean(settings.openRouterApiKey.trim())}
        targetGrade={settings.targetGrade}
        examCount={examHistory.length}
        scriptCount={scripts.length}
        showInstallButton={!pwa.isInstalled && (pwa.canInstall || pwa.isIosSafari)}
        isOffline={pwa.isOffline}
        errorLogCount={logCounts.error}
        onInstallClick={handleInstallClick}
        onOpenLogs={() => setShowLogViewer(true)}
      />

      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 lg:py-8">
        {pwa.isOffline && (
          <div className="mx-auto mb-5 flex max-w-6xl items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>오프라인 모드</strong> — 저장된 스크립트·모의시험 리포트·녹음 재생·문법 치트시트·반사 퀴즈와 OS TTS를 계속 사용할 수 있습니다. (AI 채점/생성은 온라인 연결 시 이용 가능)
            </span>
          </div>
        )}

        {pwa.hasUpdate && (
          <div className="mx-auto mb-5 flex max-w-6xl flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-900">
            <span>SpeakDrill의 새 버전이 준비되었습니다.</span>
            <button
              type="button"
              onClick={pwa.applyUpdate}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              지금 업데이트
            </button>
          </div>
        )}
        {activeTab === 'dashboard' && (
          <Dashboard
            settings={settings}
            examHistory={examHistory}
            scripts={scripts}
            grammarProgress={grammarProgress}
            onGoToExam={() => {
              setSelectedReportId(null)
              setActiveTab('exam')
            }}
            onOpenReport={handleOpenReport}
            onGoToScripts={() => {
              setScriptTopicHint(undefined)
              setScriptPromptHint(undefined)
              setActiveTab('scripts')
            }}
            onGoToGrammar={handleGoToGrammar}
            onGoToSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'exam' && (
          <MockExamFlow
            settings={settings}
            examHistory={examHistory}
            selectedReportId={selectedReportId}
            onSelectReportId={setSelectedReportId}
            onExamsChanged={refreshExams}
            onUpdateVolume={handleUpdateVolume}
            onGoToSettings={() => setActiveTab('settings')}
            onGoToGrammar={handleGoToGrammar}
            onGoToScript={handleGoToScript}
            onSaveScript={handleSaveScript}
          />
        )}

        {activeTab === 'scripts' && (
          <ScriptStudio
            key={`${scriptTopicHint ?? 'default'}_${scriptPromptHint ?? ''}`}
            settings={settings}
            scripts={scripts}
            initialTopicHint={scriptTopicHint}
            initialPromptHint={scriptPromptHint}
            onSaveScript={handleSaveScript}
            onUpdateScript={handleUpdateScript}
            onDeleteScript={handleDeleteScript}
            onGoToSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'grammar' && (
          <GrammarTrainer
            key={focusedGrammarCat ?? 'default'}
            settings={settings}
            progress={grammarProgress}
            examHistory={examHistory}
            initialCategory={focusedGrammarCat}
            onRecordAttempt={handleRecordGrammar}
            onGoToSettings={() => setActiveTab('settings')}
            onGoToExam={() => {
              setSelectedReportId(null)
              setActiveTab('exam')
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            pwa={pwa}
            onChangeSettings={handleChangeSettings}
            onDataCleared={handleDataCleared}
            onOpenInstall={handleInstallClick}
          />
        )}
      </main>

      {/* iOS Safari Home-Screen Install Guide Modal */}
      {showIosInstallGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">iOS 홈 화면에 앱 추가</h3>
              <button
                type="button"
                onClick={() => setShowIosInstallGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-700">
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-100 font-bold text-orange-700">
                  1
                </span>
                <span>
                  Safari 하단(또는 상단)의 <Share className="mx-0.5 inline h-3.5 w-3.5" />{' '}
                  <strong>공유</strong> 버튼을 탭하세요.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-100 font-bold text-orange-700">
                  2
                </span>
                <span>
                  메뉴에서 <strong>&ldquo;홈 화면에 추가&rdquo;</strong>를 선택하세요.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-100 font-bold text-orange-700">
                  3
                </span>
                <span>
                  오른쪽 상단 <strong>추가</strong>를 누르면 SpeakDrill이 독립 앱으로 설치됩니다.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosInstallGuide(false)}
              className="mt-5 w-full rounded-xl bg-[#F26522] py-2.5 text-xs font-extrabold text-white hover:bg-orange-600 cursor-pointer"
            >
              확인
            </button>
          </div>
        </div>
      )}
      {/* Diagnostic Log Viewer Modal */}
      <LogViewerModal open={showLogViewer} onClose={() => setShowLogViewer(false)} />
    </div>
  )
}

export default App
