// OS / Browser native Text-to-Speech service (Web Speech API)

import { logger } from './logger'

export interface TtsOptions {
  voiceName?: string
  rate?: number
  pitch?: number
  volume?: number
  lang?: string
  onStart?: () => void
  onEnd?: () => void
  onError?: (err: string) => void
  onBoundary?: (charIndex: number) => void
}

const PREFERRED_AVA_VOICES = [
  'Samantha',
  'Ava',
  'Allison',
  'Google US English',
  'Microsoft Aria Online',
  'Microsoft Jenny Online',
  'Microsoft Zira',
  'Karen',
  'Victoria',
  'Siri',
]

class TtsService {
  private currentRunId = 0
  private keepAliveTimer: number | null = null

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window
  }

  getVoices(): SpeechSynthesisVoice[] {
    if (!this.isSupported()) return []
    return window.speechSynthesis.getVoices()
  }

  getEnglishVoices(): SpeechSynthesisVoice[] {
    const voices = this.getVoices()
    return voices
      .filter((v) => v.lang.toLowerCase().startsWith('en'))
      .sort((a, b) => {
        const aScore = this.voicePriority(a)
        const bScore = this.voicePriority(b)
        if (aScore !== bScore) return bScore - aScore
        return a.name.localeCompare(b.name)
      })
  }

  private voicePriority(v: SpeechSynthesisVoice): number {
    let score = 0
    if (v.lang.toLowerCase() === 'en-us') score += 20
    else if (v.lang.toLowerCase().startsWith('en-us')) score += 15
    else if (v.lang.toLowerCase() === 'en-gb') score += 10
    for (let i = 0; i < PREFERRED_AVA_VOICES.length; i++) {
      if (v.name.toLowerCase().includes(PREFERRED_AVA_VOICES[i].toLowerCase())) {
        score += 100 - i * 5
        break
      }
    }
    if (v.name.toLowerCase().includes('natural') || v.name.toLowerCase().includes('enhanced')) {
      score += 30
    }
    if (v.localService) score += 5
    return score
  }

  pickBestVoice(preferredName?: string, lang = 'en-US'): SpeechSynthesisVoice | null {
    const voices = this.getVoices()
    if (!voices.length) return null
    if (preferredName) {
      const exact = voices.find((v) => v.name === preferredName)
      if (exact) return exact
    }
    if (lang.toLowerCase().startsWith('en')) {
      const eng = this.getEnglishVoices()
      return eng[0] ?? voices[0]
    }
    const langMatch = voices.find((v) =>
      v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()),
    )
    return langMatch ?? voices[0]
  }

  subscribeVoicesChanged(cb: (voices: SpeechSynthesisVoice[]) => void): () => void {
    if (!this.isSupported()) return () => {}
    const handler = () => cb(this.getEnglishVoices())
    window.speechSynthesis.addEventListener('voiceschanged', handler)
    // Trigger initial load
    handler()
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', handler)
    }
  }

  stop(): void {
    this.currentRunId++
    this.clearKeepAlive()
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel()
      } catch {
        // ignore cancel errors in Safari
      }
    }
  }

  private clearKeepAlive(): void {
    if (this.keepAliveTimer !== null) {
      window.clearInterval(this.keepAliveTimer)
      this.keepAliveTimer = null
    }
  }

  private splitIntoChunks(text: string): string[] {
    const cleaned = text.replace(/\s+/g, ' ').trim()
    if (!cleaned) return []
    // Split on sentence boundaries while keeping natural cadence
    const rawSentences = cleaned.match(/[^.!?]+[.!?]*\s*/g) ?? [cleaned]
    const chunks: string[] = []
    for (const s of rawSentences) {
      const trimmed = s.trim()
      if (!trimmed) continue
      if (trimmed.length <= 180) {
        chunks.push(trimmed)
      } else {
        // Further split long sentences on commas/semicolons
        const parts = trimmed.split(/(?<=[,;:])\s+/)
        let buf = ''
        for (const p of parts) {
          if ((buf + ' ' + p).trim().length > 170 && buf) {
            chunks.push(buf.trim())
            buf = p
          } else {
            buf = (buf + ' ' + p).trim()
          }
        }
        if (buf) chunks.push(buf)
      }
    }
    return chunks
  }

  speak(text: string, options: TtsOptions = {}): Promise<void> {
    return new Promise((resolve) => {
      if (!this.isSupported()) {
        logger.warn('TTS', 'Web Speech API(speechSynthesis) 미지원 브라우저')
        options.onError?.('이 브라우저는 OS/브라우저 기본 TTS(Web Speech API)를 지원하지 않습니다.')
        options.onEnd?.()
        resolve()
        return
      }

      this.stop()
      const runId = ++this.currentRunId
      const chunks = this.splitIntoChunks(text)
      if (chunks.length === 0) {
        options.onEnd?.()
        resolve()
        return
      }

      const voice = this.pickBestVoice(options.voiceName, options.lang ?? 'en-US')
      let index = 0
      let started = false

      // Workaround for Chrome bug where speechSynthesis pauses silently on long speech
      this.keepAliveTimer = window.setInterval(() => {
        if (runId !== this.currentRunId) {
          this.clearKeepAlive()
          return
        }
        if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
          window.speechSynthesis.pause()
          window.speechSynthesis.resume()
        }
      }, 10000)

      const speakNext = () => {
        if (runId !== this.currentRunId) {
          this.clearKeepAlive()
          resolve()
          return
        }
        if (index >= chunks.length) {
          this.clearKeepAlive()
          options.onEnd?.()
          resolve()
          return
        }

        const utter = new SpeechSynthesisUtterance(chunks[index])
        if (voice) {
          utter.voice = voice
          utter.lang = voice.lang
        } else {
          utter.lang = options.lang ?? 'en-US'
        }
        utter.rate = Math.min(2, Math.max(0.5, options.rate ?? 1.0))
        utter.pitch = Math.min(2, Math.max(0.5, options.pitch ?? 1.0))
        utter.volume = Math.min(1, Math.max(0, options.volume ?? 1.0))

        utter.onstart = () => {
          if (runId !== this.currentRunId) return
          if (!started) {
            started = true
            options.onStart?.()
          }
        }

        utter.onboundary = (e) => {
          if (runId !== this.currentRunId) return
          options.onBoundary?.(e.charIndex)
        }

        utter.onend = () => {
          if (runId !== this.currentRunId) return
          index++
          speakNext()
        }

        utter.onerror = (e) => {
          if (runId !== this.currentRunId) return
          if (e.error === 'interrupted' || e.error === 'canceled') {
            this.clearKeepAlive()
            resolve()
            return
          }
          this.clearKeepAlive()
          logger.error('TTS', `TTS 재생 오류: ${e.error}`, {
            error: e.error,
            voiceName: voice?.name ?? '(none)',
            voiceLang: voice?.lang ?? options.lang ?? 'en-US',
            chunkIndex: index,
            chunkTotal: chunks.length,
          })
          options.onError?.(`TTS 재생 오류: ${e.error}`)
          options.onEnd?.()
          resolve()
        }

        window.speechSynthesis.speak(utter)
      }

      // Slight delay after cancel() prevents Chrome dropping the first utterance
      window.setTimeout(speakNext, 40)
    })
  }
}

export const ttsService = new TtsService()
