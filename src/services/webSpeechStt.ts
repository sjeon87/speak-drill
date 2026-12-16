// Optional Browser Web Speech API STT wrapper (fallback or instant live captioning)

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: {
    length: number
    [index: number]: {
      isFinal: boolean
      0: { transcript: string }
    }
  }
}

interface SpeechRecognitionLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function isBrowserSttSupported(): boolean {
  return getSpeechRecognitionCtor() !== null
}

export class BrowserSpeechStt {
  private recognition: SpeechRecognitionLike | null = null
  private finalText = ''
  private interimText = ''
  private shouldKeepRunning = false
  private onUpdateCb: ((fullText: string, interim: string) => void) | null = null

  start(onUpdate?: (fullText: string, interim: string) => void, lang = 'en-US'): boolean {
    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) return false

    this.stop()
    this.finalText = ''
    this.interimText = ''
    this.shouldKeepRunning = true
    this.onUpdateCb = onUpdate ?? null

    const rec = new Ctor()
    rec.continuous = true
    rec.interimResults = true
    rec.lang = lang

    rec.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i]
        const text = res[0]?.transcript ?? ''
        if (res.isFinal) {
          this.finalText = (this.finalText + ' ' + text).trim()
        } else {
          interim += text
        }
      }
      this.interimText = interim.trim()
      const combined = [this.finalText, this.interimText].filter(Boolean).join(' ').trim()
      this.onUpdateCb?.(combined, this.interimText)
    }

    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        this.shouldKeepRunning = false
      }
    }

    rec.onend = () => {
      if (this.shouldKeepRunning) {
        try {
          rec.start()
        } catch {
          // ignore restart error
        }
      }
    }

    this.recognition = rec
    try {
      rec.start()
      return true
    } catch {
      this.shouldKeepRunning = false
      return false
    }
  }

  stop(): string {
    this.shouldKeepRunning = false
    if (this.recognition) {
      try {
        this.recognition.stop()
      } catch {
        // ignore
      }
      this.recognition = null
    }
    return [this.finalText, this.interimText].filter(Boolean).join(' ').trim()
  }

  getTranscript(): string {
    return [this.finalText, this.interimText].filter(Boolean).join(' ').trim()
  }
}
