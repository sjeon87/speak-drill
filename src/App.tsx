import { useCallback, useEffect, useState } from 'react'
import { Sidebar } from './components/common/Sidebar'
import { Dashboard } from './components/dashboard/Dashboard'
import { MockExamFlow } from './components/exam/MockExamFlow'
import { GrammarTrainer } from './components/grammar/GrammarTrainer'
import { ScriptStudio } from './components/scripts/ScriptStudio'
import { SettingsView } from './components/settings/SettingsView'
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

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard')
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  const [scripts, setScripts] = useState<OpicScript[]>(() => loadScripts())
  const [grammarProgress, setGrammarProgress] = useState<GrammarProgressMap>(() =>
    loadGrammarProgress(),
  )
  const [examHistory, setExamHistory] = useState<MockExamSession[]>([])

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
      />

      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 lg:py-8">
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
            onChangeSettings={handleChangeSettings}
            onDataCleared={handleDataCleared}
          />
        )}
      </main>
    </div>
  )
}

export default App
