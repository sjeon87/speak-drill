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

const POLL_INTERVAL_MS = 250
const CANCEL_SETTLE_DELAY_MS = 120
const INTER_CHUNK_DELAY_MS = 60
const QUIET_FINISH_POLLS = 3 // 3 * 250ms = 750ms continuous idle after start

export class TtsService {
  private currentRunId = 0
  private activeUtterance: SpeechSynthesisUtterance | null = null
  private keptUtterances = new Set<SpeechSynthesisUtterance>()
  private pendingTimer: number | null = null
  private pollTimer: number | null = null
  private resolveActiveRun: (() => void) | null = null

  constructor() {
    // Pre-warm voice list so Chrome/Safari trigger async voice loading early
    if (this.isSupported()) {
      try {
        window.speechSynthesis.getVoices()
      } catch {
        // ignore
      }
    }
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window
  }

  getVoices(): SpeechSynthesisVoice[] {
    if (!this.isSupported()) return []
    try {
      return window.speechSynthesis.getVoices()
    } catch {
      return []
    }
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

  private pickLocalFallbackVoice(lang = 'en-US'): SpeechSynthesisVoice | null {
    const localVoices = this.getVoices().filter((v) => v.localService)
    if (!localVoices.length) return null
    if (lang.toLowerCase().startsWith('en')) {
      const eng = localVoices
        .filter((v) => v.lang.toLowerCase().startsWith('en'))
        .sort((a, b) => {
          const diff = this.voicePriority(b) - this.voicePriority(a)
          return diff !== 0 ? diff : a.name.localeCompare(b.name)
        })
      return eng[0] ?? null
    }
    return (
      localVoices.find((v) =>
        v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()),
      ) ?? null
    )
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
    this.clearTimers()

    const resolvePending = this.resolveActiveRun
    this.resolveActiveRun = null

    if (this.activeUtterance) {
      this.detachUtteranceHandlers(this.activeUtterance)
      this.activeUtterance = null
    }
    for (const u of this.keptUtterances) {
      this.detachUtteranceHandlers(u)
    }
    this.keptUtterances.clear()

    if (this.isSupported()) {
      try {
        const synth = window.speechSynthesis
        if (synth.speaking || synth.pending || synth.paused) {
          synth.cancel()
        }
        // Some browsers (Chrome/Safari) keep paused=true even after cancel()
        if (synth.paused) {
          synth.resume()
        }
      } catch {
        // ignore cancel errors in Safari
      }
    }

    // Resolve any previous speak() promise cleanly without invoking its onEnd
    resolvePending?.()
  }

  private detachUtteranceHandlers(utter: SpeechSynthesisUtterance): void {
    utter.onstart = null
    utter.onboundary = null
    utter.onend = null
    utter.onerror = null
  }

  private clearPendingTimer(): void {
    if (this.pendingTimer !== null) {
      window.clearTimeout(this.pendingTimer)
      this.pendingTimer = null
    }
  }

  private clearPollTimer(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer)
      this.pollTimer = null
    }
  }

  private clearTimers(): void {
    this.clearPendingTimer()
    this.clearPollTimer()
  }

  /**
   * Split text into natural, short chunks scaled by speech rate so each utterance
   * stays well under Chrome's ~15-second silent cutoff without needing pause()/resume().
   */
  splitIntoChunks(text: string, rate = 1.0): string[] {
    const cleaned = text.replace(/\s+/g, ' ').trim()
    if (!cleaned) return []

    const safeRate = Math.min(2, Math.max(0.5, rate))
    const maxChars = Math.max(70, Math.min(130, Math.round(115 * safeRate)))

    // Split on sentence punctuation followed by whitespace or end-of-string (keeps decimals like 3.5 intact)
    const rawSentences = cleaned.match(/(?:[^.!?]|[.!?](?=\S))+[.!?]*\s*/g) ?? [cleaned]
    const chunks: string[] = []

    const pushByWords = (segment: string) => {
      const words = segment.trim().split(/\s+/).filter(Boolean)
      let buf = ''
      for (const word of words) {
        const candidate = buf ? `${buf} ${word}` : word
        if (candidate.length > maxChars && buf) {
          chunks.push(buf)
          buf = word
        } else {
          buf = candidate
        }
      }
      if (buf) chunks.push(buf)
    }

    for (const rawSentence of rawSentences) {
      const sentence = rawSentence.trim()
      if (!sentence) continue
      if (sentence.length <= maxChars) {
        chunks.push(sentence)
        continue
      }

      // Split long sentences along clause punctuation (commas, semicolons, colons, em-dashes)
      const clauses = sentence.match(/[^,;:\u2014]+[,;:\u2014]*\s*/g) ?? [sentence]
      let buf = ''
      for (const rawClause of clauses) {
        const clause = rawClause.trim()
        if (!clause) continue
        if (clause.length > maxChars) {
          if (buf) {
            chunks.push(buf)
            buf = ''
          }
          pushByWords(clause)
          continue
        }
        const candidate = buf ? `${buf} ${clause}` : clause
        if (candidate.length > maxChars && buf) {
          chunks.push(buf)
          buf = clause
        } else {
          buf = candidate
        }
      }
      if (buf) chunks.push(buf)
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

      const synth = window.speechSynthesis
      const hadActiveSynth = Boolean(synth.speaking || synth.pending || synth.paused)

      this.stop()
      const runId = ++this.currentRunId

      const rate = Math.min(2, Math.max(0.5, options.rate ?? 1.0))
      const pitch = Math.min(2, Math.max(0.5, options.pitch ?? 1.0))
      const volume = Math.min(1, Math.max(0, options.volume ?? 1.0))
      const lang = options.lang ?? 'en-US'
      const chunks = this.splitIntoChunks(text, rate)

      if (chunks.length === 0) {
        options.onEnd?.()
        resolve()
        return
      }

      let runFinished = false
      const cancelRun = () => {
        finishRun(false)
      }

      const finishRun = (notifyEnd: boolean) => {
        if (runFinished) return
        runFinished = true
        if (runId === this.currentRunId) {
          this.clearTimers()
          if (this.activeUtterance) {
            this.detachUtteranceHandlers(this.activeUtterance)
            this.activeUtterance = null
          }
          for (const u of this.keptUtterances) {
            this.detachUtteranceHandlers(u)
          }
          this.keptUtterances.clear()
          if (this.resolveActiveRun === cancelRun) {
            this.resolveActiveRun = null
          }
        }
        if (notifyEnd) {
          options.onEnd?.()
        }
        resolve()
      }

      this.resolveActiveRun = cancelRun

      let activeVoice = this.pickBestVoice(options.voiceName, lang)
      let usedLocalFallback = false
      let index = 0
      let startedAny = false
      let consecutiveHardStalls = 0

      logger.debug('TTS', 'TTS 재생 시작', {
        voiceName: activeVoice?.name ?? '(os-default)',
        voiceLang: activeVoice?.lang ?? lang,
        localService: activeVoice?.localService ?? null,
        rate,
        chunkCount: chunks.length,
        textLength: text.length,
        hadActiveSynth,
      })

      const scheduleChunk = (delayMs: number) => {
        this.clearPendingTimer()
        this.pendingTimer = window.setTimeout(() => {
          this.pendingTimer = null
          speakChunk()
        }, delayMs)
      }

      const speakChunk = () => {
        if (runFinished || runId !== this.currentRunId) {
          finishRun(false)
          return
        }
        if (index >= chunks.length) {
          finishRun(true)
          return
        }

        this.clearTimers()

        // Unstick a paused queue if the OS/browser paused synthesis; never invoke pause()
        try {
          if (synth.paused) {
            synth.resume()
          }
        } catch {
          // ignore
        }

        // Re-check voice list in case voices finished loading asynchronously
        if (!activeVoice && !usedLocalFallback) {
          activeVoice = this.pickBestVoice(options.voiceName, lang)
        }

        const chunkText = chunks[index]
        const utter = new SpeechSynthesisUtterance(chunkText)
        if (activeVoice) {
          utter.voice = activeVoice
          utter.lang = activeVoice.lang
        } else {
          utter.lang = lang
        }
        utter.rate = rate
        utter.pitch = pitch
        utter.volume = volume

        // Hold strong references until completion so JS GC never drops onend/onerror
        this.activeUtterance = utter
        this.keptUtterances.add(utter)

        let chunkDone = false
        const queuedAt = Date.now()
        let startedAt: number | null = null
        let lastBoundaryAt: number | null = null
        let lastBoundaryChar = 0
        const distinctBoundaryChars = new Set<number>()
        let quietPolls = 0
        let resumeAttempted = false

        const isRemoteVoice = Boolean(activeVoice && !activeVoice.localService)
        const startTimeoutMs = isRemoteVoice ? 5500 : 3500
        const boundaryStallMs = Math.max(4500, Math.round(4500 / rate))
        const maxChunkMs = Math.max(
          9000,
          Math.ceil((chunkText.length / 6.5 / rate) * 1000) + 5500,
        )

        const releaseUtterance = () => {
          this.clearPollTimer()
          this.detachUtteranceHandlers(utter)
          if (this.activeUtterance === utter) {
            this.activeUtterance = null
          }
          this.keptUtterances.delete(utter)
        }

        const markStarted = () => {
          if (startedAt === null) {
            startedAt = Date.now()
          }
          if (!startedAny) {
            startedAny = true
            options.onStart?.()
          }
        }

        const trySwitchToLocalFallback = (reason: string, retryCurrentChunk: boolean): boolean => {
          if (!isRemoteVoice || usedLocalFallback) return false
          usedLocalFallback = true
          const localFallback = this.pickLocalFallbackVoice(lang)
          logger.warn('TTS', `온라인 TTS 불안정(${reason}) — OS 기본 음성으로 자동 전환`, {
            previousVoice: activeVoice?.name ?? '(none)',
            fallbackVoice: localFallback?.name ?? '(os-default)',
            chunkIndex: index,
            chunkTotal: chunks.length,
            retryCurrentChunk,
          })
          activeVoice = localFallback
          if (retryCurrentChunk) {
            scheduleChunk(CANCEL_SETTLE_DELAY_MS)
            return true
          }
          return false
        }

        const recoverFromStall = (
          reason: string,
          retryWithLocalFallback: boolean,
          countAsHardStall: boolean,
        ) => {
          if (chunkDone || runFinished || runId !== this.currentRunId) return
          chunkDone = true
          releaseUtterance()

          const elapsedMs = Date.now() - (startedAt ?? queuedAt)
          logger.warn('TTS', `TTS 무음 정지/지연 감지 (${reason}) — 자동 복구`, {
            reason,
            voiceName: activeVoice?.name ?? '(os-default)',
            voiceLang: activeVoice?.lang ?? lang,
            localService: activeVoice?.localService ?? null,
            chunkIndex: index,
            chunkTotal: chunks.length,
            chunkLength: chunkText.length,
            elapsedMs,
            boundaryCount: distinctBoundaryChars.size,
            lastBoundaryChar,
            speaking: synth.speaking,
            pending: synth.pending,
            paused: synth.paused,
          })

          try {
            if (synth.speaking || synth.pending || synth.paused) {
              synth.cancel()
            }
            if (synth.paused) {
              synth.resume()
            }
          } catch {
            // ignore
          }

          if (retryWithLocalFallback && trySwitchToLocalFallback(reason, true)) {
            return
          }

          // For mid/post-speech stalls on a remote voice, switch future chunks to a local voice without re-reading
          if (!retryWithLocalFallback && countAsHardStall) {
            trySwitchToLocalFallback(reason, false)
          }

          if (countAsHardStall) {
            consecutiveHardStalls++
          } else {
            consecutiveHardStalls = 0
          }

          index++
          if (index >= chunks.length || consecutiveHardStalls >= 2) {
            finishRun(true)
            return
          }
          scheduleChunk(CANCEL_SETTLE_DELAY_MS)
        }

        utter.onstart = () => {
          if (chunkDone || runFinished || runId !== this.currentRunId) return
          quietPolls = 0
          markStarted()
        }

        utter.onboundary = (e) => {
          if (chunkDone || runFinished || runId !== this.currentRunId) return
          markStarted()
          lastBoundaryAt = Date.now()
          if (typeof e.charIndex === 'number') {
            lastBoundaryChar = Math.max(lastBoundaryChar, e.charIndex)
            distinctBoundaryChars.add(e.charIndex)
          }
          options.onBoundary?.(e.charIndex)
        }

        utter.onend = () => {
          if (chunkDone || runFinished || runId !== this.currentRunId) return
          chunkDone = true
          consecutiveHardStalls = 0
          releaseUtterance()
          index++
          if (index >= chunks.length) {
            finishRun(true)
            return
          }
          // Brief delay avoids macOS Chrome/Safari queue lockups on synchronous onend->speak()
          scheduleChunk(INTER_CHUNK_DELAY_MS)
        }

        utter.onerror = (e) => {
          if (chunkDone || runFinished || runId !== this.currentRunId) return
          chunkDone = true
          releaseUtterance()

          if (e.error === 'interrupted' || e.error === 'canceled') {
            // Only reached when NOT canceled by our stop() (which increments currentRunId)
            logger.warn('TTS', `TTS 재생이 브라우저/OS에 의해 중단됨 (${e.error})`, {
              error: e.error,
              voiceName: activeVoice?.name ?? '(os-default)',
              chunkIndex: index,
              chunkTotal: chunks.length,
            })
            finishRun(true)
            return
          }

          try {
            if (synth.speaking || synth.pending) synth.cancel()
          } catch {
            // ignore
          }

          if (trySwitchToLocalFallback(`error:${e.error}`, true)) {
            return
          }

          logger.error('TTS', `TTS 재생 오류: ${e.error}`, {
            error: e.error,
            voiceName: activeVoice?.name ?? '(os-default)',
            voiceLang: activeVoice?.lang ?? lang,
            localService: activeVoice?.localService ?? null,
            chunkIndex: index,
            chunkTotal: chunks.length,
          })
          options.onError?.(`TTS 재생 오류: ${e.error}`)
          finishRun(true)
        }

        // Per-chunk watchdog to detect dropped onend events and silent wedged playback
        this.pollTimer = window.setInterval(() => {
          if (chunkDone || runFinished || runId !== this.currentRunId) {
            this.clearPollTimer()
            return
          }

          const now = Date.now()
          const isSpeaking = synth.speaking
          const isPending = synth.pending
          const isPaused = synth.paused

          // Recover if OS/browser paused synthesis unexpectedly (never call pause())
          if (isPaused && !resumeAttempted) {
            resumeAttempted = true
            try {
              synth.resume()
            } catch {
              // ignore
            }
            return
          }

          // Some engines don't fire onstart even while speaking=true
          if (startedAt === null && isSpeaking) {
            markStarted()
          }

          if (startedAt === null) {
            const waitMs = now - queuedAt
            if (!isSpeaking && !isPending && waitMs >= startTimeoutMs) {
              recoverFromStall('start-timeout-idle', true, true)
              return
            }
            if (waitMs >= startTimeoutMs + 3000) {
              recoverFromStall('start-timeout-stuck', true, true)
              return
            }
            return
          }

          // Engine finished speaking (both speaking & pending false) but dropped onend
          if (!isSpeaking && !isPending) {
            quietPolls++
            if (quietPolls >= QUIET_FINISH_POLLS) {
              chunkDone = true
              consecutiveHardStalls = 0
              releaseUtterance()
              logger.warn('TTS', 'TTS onend 이벤트 누락 감지 — 다음 단계로 자동 진행', {
                voiceName: activeVoice?.name ?? '(os-default)',
                localService: activeVoice?.localService ?? null,
                chunkIndex: index,
                chunkTotal: chunks.length,
                elapsedMs: now - startedAt,
              })
              index++
              if (index >= chunks.length) {
                finishRun(true)
              } else {
                scheduleChunk(INTER_CHUNK_DELAY_MS)
              }
            }
            return
          }

          quietPolls = 0

          // Voice emitted continuous word boundaries and then stopped advancing silently
          if (
            distinctBoundaryChars.size >= 2 &&
            lastBoundaryAt !== null &&
            now - lastBoundaryAt >= boundaryStallMs
          ) {
            const nearChunkEnd = lastBoundaryChar >= Math.max(0, chunkText.length - 20)
            recoverFromStall('boundary-stall', false, !nearChunkEnd)
            return
          }

          // Hard duration ceiling for voices without onboundary that stay wedged in speaking=true
          if (now - startedAt >= maxChunkMs) {
            recoverFromStall('max-duration-timeout', false, true)
          }
        }, POLL_INTERVAL_MS)

        try {
          synth.speak(utter)
        } catch (err) {
          chunkDone = true
          releaseUtterance()
          logger.error('TTS', 'speechSynthesis.speak() 호출 예외', err)
          if (trySwitchToLocalFallback('speak-exception', true)) {
            return
          }
          options.onError?.('음성 합성을 시작하지 못했습니다.')
          finishRun(true)
        }
      }

      // Only delay when canceling an active utterance so Chrome/Safari settle cleanly;
      // when idle, speak synchronously to preserve user-gesture activation on mobile Safari.
      if (hadActiveSynth) {
        scheduleChunk(CANCEL_SETTLE_DELAY_MS)
      } else {
        speakChunk()
      }
    })
  }
}

export const ttsService = new TtsService()
