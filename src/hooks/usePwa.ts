import { useCallback, useEffect, useRef, useState } from 'react'
import { logger } from '../services/logger'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export interface PwaState {
  isInstalled: boolean
  canInstall: boolean
  isIosSafari: boolean
  isOffline: boolean
  hasUpdate: boolean
  swRegistered: boolean
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
  applyUpdate: () => void
  checkForUpdates: () => Promise<void>
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    nav.standalone === true
  )
}

function detectIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua)
  return isIos && isSafari
}

export function usePwa(): PwaState {
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone())
  const [canInstall, setCanInstall] = useState(false)
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  )
  const [hasUpdate, setHasUpdate] = useState(false)
  const [swRegistered, setSwRegistered] = useState(false)

  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null)
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const isIosSafari = detectIosSafari()

  // Online / Offline & Install Prompt Listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false)
      logger.info('PWA', '네트워크 온라인 전환')
    }
    const onOffline = () => {
      setIsOffline(true)
      logger.warn('PWA', '네트워크 오프라인 전환')
    }
    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      deferredPromptRef.current = e as BeforeInstallPromptEvent
      setCanInstall(true)
    }
    const onAppInstalled = () => {
      deferredPromptRef.current = null
      setCanInstall(false)
      setIsInstalled(true)
      logger.info('PWA', 'PWA 앱 설치 완료')
    }

    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onAppInstalled)

    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }, [])

  // Register Service Worker in production builds
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

    let refreshing = false
    const onControllerChange = () => {
      if (refreshing) return
      refreshing = true
      window.location.reload()
    }
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' })
        registrationRef.current = reg
        setSwRegistered(true)
        logger.info('PWA', 'Service Worker 등록 성공', { scope: reg.scope })

        if (reg.waiting && navigator.serviceWorker.controller) {
          setHasUpdate(true)
          logger.info('PWA', '대기 중인 새 버전 Service Worker 감지')
        }

        reg.addEventListener('updatefound', () => {
          const installing = reg.installing
          if (!installing) return
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              setHasUpdate(true)
              logger.info('PWA', '새 버전 업데이트 준비 완료')
            }
          })
        })
      } catch (err) {
        logger.warn('PWA', 'Service Worker 등록 실패', err)
      }
    }

    register()

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
    }
  }, [])

  const promptInstall = useCallback(async () => {
    const evt = deferredPromptRef.current
    if (!evt) return 'unavailable'
    await evt.prompt()
    const choice = await evt.userChoice
    if (choice.outcome === 'accepted') {
      deferredPromptRef.current = null
      setCanInstall(false)
      setIsInstalled(true)
    }
    return choice.outcome
  }, [])

  const applyUpdate = useCallback(() => {
    const waiting = registrationRef.current?.waiting
    if (waiting) {
      waiting.postMessage({ type: 'SKIP_WAITING' })
    } else {
      window.location.reload()
    }
  }, [])

  const checkForUpdates = useCallback(async () => {
    await registrationRef.current?.update().catch(() => {})
  }, [])

  return {
    isInstalled,
    canInstall,
    isIosSafari,
    isOffline,
    hasUpdate,
    swRegistered,
    promptInstall,
    applyUpdate,
    checkForUpdates,
  }
}
