import React from 'react'
import {
  BookOpen,
  Download,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Mic,
  Settings,
  SpellCheck,
  Terminal,
  WifiOff,
} from 'lucide-react'
import type { NavTab, TargetGrade } from '../../types'

interface SidebarProps {
  activeTab: NavTab
  onSelectTab: (tab: NavTab) => void
  hasApiKey: boolean
  targetGrade: TargetGrade
  examCount: number
  scriptCount: number
  showInstallButton: boolean
  isOffline: boolean
  errorLogCount: number
  onInstallClick: () => void
  onOpenLogs: () => void
}

const NAV_ITEMS: Array<{
  id: NavTab
  label: string
  mobileLabel: string
  subLabel: string
  icon: React.FC<{ className?: string }>
}> = [
  { id: 'dashboard', label: '대시보드', mobileLabel: '홈', subLabel: '학습 현황 & 리포트', icon: LayoutDashboard },
  { id: 'exam', label: '실전 모의시험', mobileLabel: '모의시험', subLabel: '실제 OPIc UI · 채점', icon: Mic },
  { id: 'scripts', label: '스크립트 스튜디오', mobileLabel: '스크립트', subLabel: '맞춤 생성 · 쉐도잉', icon: BookOpen },
  { id: 'grammar', label: '문법 집중 훈련', mobileLabel: '문법훈련', subLabel: '5대 취약 문법 드릴', icon: SpellCheck },
  { id: 'settings', label: '설정 (BYOK / TTS)', mobileLabel: '설정', subLabel: 'OpenRouter · 음성', icon: Settings },
]

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  hasApiKey,
  targetGrade,
  examCount,
  scriptCount,
  showInstallButton,
  isOffline,
  errorLogCount,
  onInstallClick,
  onOpenLogs,
}) => {
  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#F26522] to-orange-600 text-white shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-slate-900">SpeakDrill</h1>
            <p className="text-[11px] font-medium text-slate-500">OPIc 실전 훈련 코치</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                  active
                    ? 'bg-orange-50 text-orange-700 ring-1 ring-orange-200/80'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4.5 w-4.5 shrink-0 ${
                    active ? 'text-[#F26522]' : 'text-slate-400'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{item.label}</span>
                    {item.id === 'exam' && examCount > 0 && (
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                        {examCount}
                      </span>
                    )}
                    {item.id === 'scripts' && scriptCount > 0 && (
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                        {scriptCount}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-slate-400">{item.subLabel}</p>
                </div>
              </button>
            )
          })}
        </nav>

        {/* Bottom Status Card */}
        <div className="border-t border-slate-100 p-4 space-y-2.5">
          {showInstallButton && (
            <button
              type="button"
              onClick={onInstallClick}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-slate-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-orange-400" />
              <span>앱으로 설치 (PWA)</span>
            </button>
          )}

          {isOffline && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>오프라인 모드</span>
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
            <span className="text-slate-500">목표 등급</span>
            <span className="rounded-md bg-orange-100 px-2 py-0.5 font-extrabold text-orange-700">
              {targetGrade}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
              hasApiKey
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-50'
                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100/70'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {hasApiKey ? 'OpenRouter BYOK 연결됨' : 'OpenRouter 키 설정 필요'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenLogs}
            className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
              errorLogCount > 0
                ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100/70'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <Terminal className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">진단 로그 보기 · 복사</span>
            </span>
            {errorLogCount > 0 && (
              <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {errorLogCount}
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Top Nav */}
      <header className="sticky top-0 z-30 flex flex-col border-b border-slate-200 bg-white/95 backdrop-blur-xs pt-[env(safe-area-inset-top)] lg:hidden">
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#F26522] to-orange-600 text-white">
              <GraduationCap className="h-4.5 w-4.5" />
            </div>
            <span className="truncate text-base font-extrabold text-slate-900">SpeakDrill</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {showInstallButton && (
              <button
                type="button"
                onClick={onInstallClick}
                className="flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
              >
                <Download className="h-3 w-3 text-orange-400" />
                앱 설치
              </button>
            )}
            <button
              type="button"
              onClick={onOpenLogs}
              aria-label="진단 로그 보기 및 복사"
              className={`flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                errorLogCount > 0
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Terminal className="h-3 w-3 shrink-0" />
              <span>로그</span>
              {errorLogCount > 0 && (
                <span className="rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
                  {errorLogCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                hasApiKey
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              <KeyRound className="h-3 w-3 shrink-0" />
              <span>{hasApiKey ? 'BYOK OK' : '키 설정'}</span>
            </button>
          </div>
        </div>
        <nav
          aria-label="모바일 주 메뉴"
          className="grid grid-cols-5 border-t border-slate-100"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex min-w-0 flex-col items-center justify-center gap-0.5 border-b-2 px-1 py-2 text-[11px] font-semibold transition-colors cursor-pointer sm:flex-row sm:gap-1.5 sm:py-2.5 sm:text-xs ${
                  active
                    ? 'border-[#F26522] bg-orange-50/40 text-[#F26522]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                <span className="truncate">{item.mobileLabel}</span>
              </button>
            )
          })}
        </nav>
      </header>
    </>
  )
}
