// LocalStorage (settings, scripts, grammar progress, survey) + IndexedDB (audio recordings & mock exam sessions)

import { logger } from './logger'
import { DEPRECATED_MODEL_MIGRATIONS } from './openrouter'
import type {
  AppSettings,
  BackgroundSurveyData,
  GrammarCategory,
  GrammarProgressMap,
  MockExamSession,
  OpicScript,
} from '../types'

const KEYS = {
  SETTINGS: 'speakdrill_settings_v1',
  SCRIPTS: 'speakdrill_scripts_v1',
  GRAMMAR_PROGRESS: 'speakdrill_grammar_progress_v1',
  LAST_SURVEY: 'speakdrill_last_survey_v1',
  EXAMS_FALLBACK: 'speakdrill_exams_v1',
}

export const DEFAULT_SETTINGS: AppSettings = {
  openRouterApiKey: '',
  llmModel: 'google/gemini-3.8-flash',
  sttModel: 'google/gemini-3.8-flash',
  sttEngine: 'openrouter',
  ttsVoiceName: '',
  ttsRate: 0.96,
  ttsPitch: 1.0,
  ttsVolume: 1.0,
  targetGrade: 'IH',
  candidateName: 'Candidate',
}

export const DEFAULT_GRAMMAR_PROGRESS: GrammarProgressMap = {
  tense: { attempts: 0, correct: 0, streak: 0, bestStreak: 0 },
  articles: { attempts: 0, correct: 0, streak: 0, bestStreak: 0 },
  prepositions: { attempts: 0, correct: 0, streak: 0, bestStreak: 0 },
  countable: { attempts: 0, correct: 0, streak: 0, bestStreak: 0 },
  singular_plural: { attempts: 0, correct: 0, streak: 0, bestStreak: 0 },
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEYS.SETTINGS)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
    // Auto-migrate deprecated OpenRouter model IDs to current live equivalents
    let migrated = false
    if (DEPRECATED_MODEL_MIGRATIONS[merged.llmModel]) {
      merged.llmModel = DEPRECATED_MODEL_MIGRATIONS[merged.llmModel]
      migrated = true
    }
    if (DEPRECATED_MODEL_MIGRATIONS[merged.sttModel]) {
      merged.sttModel = DEPRECATED_MODEL_MIGRATIONS[merged.sttModel]
      migrated = true
    }
    if (migrated) {
      logger.info('Storage', '구버전 모델 ID를 최신 모델로 자동 마이그레이션했습니다.', {
        llmModel: merged.llmModel,
        sttModel: merged.sttModel,
      })
      localStorage.setItem(KEYS.SETTINGS, JSON.stringify(merged))
    }
    return merged
  } catch (err) {
    logger.warn('Storage', '설정 로드 실패 — 기본값 사용', err)
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings))
}

export function loadScripts(): OpicScript[] {
  try {
    const raw = localStorage.getItem(KEYS.SCRIPTS)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveScripts(scripts: OpicScript[]): void {
  localStorage.setItem(KEYS.SCRIPTS, JSON.stringify(scripts))
}

export function loadGrammarProgress(): GrammarProgressMap {
  try {
    const raw = localStorage.getItem(KEYS.GRAMMAR_PROGRESS)
    if (!raw) return structuredClone(DEFAULT_GRAMMAR_PROGRESS)
    const parsed = JSON.parse(raw) as Partial<GrammarProgressMap>
    return {
      tense: { ...DEFAULT_GRAMMAR_PROGRESS.tense, ...parsed.tense },
      articles: { ...DEFAULT_GRAMMAR_PROGRESS.articles, ...parsed.articles },
      prepositions: { ...DEFAULT_GRAMMAR_PROGRESS.prepositions, ...parsed.prepositions },
      countable: { ...DEFAULT_GRAMMAR_PROGRESS.countable, ...parsed.countable },
      singular_plural: { ...DEFAULT_GRAMMAR_PROGRESS.singular_plural, ...parsed.singular_plural },
    }
  } catch {
    return structuredClone(DEFAULT_GRAMMAR_PROGRESS)
  }
}

export function recordGrammarAttempt(category: GrammarCategory, isCorrect: boolean): GrammarProgressMap {
  const progress = loadGrammarProgress()
  const cur = progress[category]
  cur.attempts += 1
  if (isCorrect) {
    cur.correct += 1
    cur.streak += 1
    cur.bestStreak = Math.max(cur.bestStreak, cur.streak)
  } else {
    cur.streak = 0
  }
  cur.lastPracticedAt = new Date().toISOString()
  localStorage.setItem(KEYS.GRAMMAR_PROGRESS, JSON.stringify(progress))
  return progress
}

export function loadLastSurvey(): BackgroundSurveyData | null {
  try {
    const raw = localStorage.getItem(KEYS.LAST_SURVEY)
    if (!raw) return null
    return JSON.parse(raw) as BackgroundSurveyData
  } catch (err) {
    logger.warn('Storage', '이전 설문 데이터 로드 실패', err)
    return null
  }
}

export function saveLastSurvey(survey: BackgroundSurveyData): void {
  localStorage.setItem(KEYS.LAST_SURVEY, JSON.stringify(survey))
}

// ===== IndexedDB for Audio Blobs & Mock Exam Sessions =====

const DB_NAME = 'speakdrill_db'
const DB_VERSION = 1
const STORE_AUDIO = 'audio_blobs'
const STORE_EXAMS = 'exam_sessions'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO)
      }
      if (!db.objectStoreNames.contains(STORE_EXAMS)) {
        db.createObjectStore(STORE_EXAMS, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'))
  })
}

export async function saveAudioBlob(id: string, blob: Blob): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, 'readwrite')
      tx.objectStore(STORE_AUDIO).put(blob, id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch (err) {
    logger.warn('Storage', `IndexedDB 오디오 저장 실패 (${id})`, err)
  }
}

export async function loadAudioBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDb()
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, 'readonly')
      const req = tx.objectStore(STORE_AUDIO).get(id)
      req.onsuccess = () => resolve((req.result as Blob) ?? null)
      req.onerror = () => reject(req.error)
    })
    db.close()
    return blob
  } catch (err) {
    logger.warn('Storage', `IndexedDB 오디오 로드 실패 (${id})`, err)
    return null
  }
}

export async function deleteAudioBlob(id: string): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, 'readwrite')
      tx.objectStore(STORE_AUDIO).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch (err) {
    logger.warn('Storage', `IndexedDB 오디오 삭제 실패 (${id})`, err)
  }
}

export async function saveExamSession(session: MockExamSession): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_EXAMS, 'readwrite')
      tx.objectStore(STORE_EXAMS).put(session)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch (err) {
    logger.warn('Storage', `IndexedDB 모의시험 저장 실패 — localStorage 대체 저장 (${session.id})`, err)
    // Fallback to localStorage if IDB blocked
    const existing = loadExamsFallback().filter((e) => e.id !== session.id)
    existing.unshift(session)
    localStorage.setItem(KEYS.EXAMS_FALLBACK, JSON.stringify(existing.slice(0, 30)))
  }
}

function loadExamsFallback(): MockExamSession[] {
  try {
    const raw = localStorage.getItem(KEYS.EXAMS_FALLBACK)
    return raw ? (JSON.parse(raw) as MockExamSession[]) : []
  } catch {
    return []
  }
}

export async function loadExamSessions(): Promise<MockExamSession[]> {
  try {
    const db = await openDb()
    const sessions = await new Promise<MockExamSession[]>((resolve, reject) => {
      const tx = db.transaction(STORE_EXAMS, 'readonly')
      const req = tx.objectStore(STORE_EXAMS).getAll()
      req.onsuccess = () => resolve((req.result as MockExamSession[]) ?? [])
      req.onerror = () => reject(req.error)
    })
    db.close()
    return sessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  } catch (err) {
    logger.warn('Storage', 'IndexedDB 모의시험 목록 조회 실패 — localStorage 대체 로드', err)
    return loadExamsFallback().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }
}

export async function deleteExamSession(session: MockExamSession): Promise<void> {
  for (const ans of session.answers) {
    if (ans.audioBlobId) {
      await deleteAudioBlob(ans.audioBlobId)
    }
  }
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_EXAMS, 'readwrite')
      tx.objectStore(STORE_EXAMS).delete(session.id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    const remaining = loadExamsFallback().filter((e) => e.id !== session.id)
    localStorage.setItem(KEYS.EXAMS_FALLBACK, JSON.stringify(remaining))
  }
}

export async function clearAllUserData(): Promise<void> {
  localStorage.removeItem(KEYS.SCRIPTS)
  localStorage.removeItem(KEYS.GRAMMAR_PROGRESS)
  localStorage.removeItem(KEYS.LAST_SURVEY)
  localStorage.removeItem(KEYS.EXAMS_FALLBACK)
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_AUDIO, STORE_EXAMS], 'readwrite')
      tx.objectStore(STORE_AUDIO).clear()
      tx.objectStore(STORE_EXAMS).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
    logger.info('Storage', '학습 데이터 전체 초기화 완료')
  } catch (err) {
    logger.warn('Storage', '학습 데이터 초기화 중 IndexedDB 정리 실패', err)
  }
}
