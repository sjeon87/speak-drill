// Browser microphone recorder with real-time VU metering & 16kHz Mono PCM WAV encoding
// Encoding to 16kHz 16-bit mono WAV ensures universal compatibility with OpenRouter input_audio models.

import { logger } from './logger'

export interface RecordingResult {
  wavBlob: Blob
  base64Wav: string
  durationSec: number
  mimeType: string
}

/**
 * Play a short clean beep tone using Web Audio API (no external sound files needed).
 */
export function playCueBeep(type: 'start' | 'next' | 'finish' = 'start'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)

    const now = ctx.currentTime
    if (type === 'start') {
      // Classic crisp OPIc recording start beep
      osc.type = 'sine'
      osc.frequency.setValueAtTime(880, now)
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)
      osc.start(now)
      osc.stop(now + 0.24)
    } else if (type === 'next') {
      osc.type = 'sine'
      osc.frequency.setValueAtTime(587.33, now)
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.exponentialRampToValueAtTime(0.1, now + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14)
      osc.start(now)
      osc.stop(now + 0.16)
    } else {
      // Gentle two-tone completion chime
      osc.type = 'sine'
      osc.frequency.setValueAtTime(659.25, now)
      osc.frequency.setValueAtTime(880, now + 0.14)
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36)
      osc.start(now)
      osc.stop(now + 0.38)
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {})
    }, 500)
  } catch {
    // Ignore audio context autoplay errors
  }
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i))
  }
}

function encodeMonoPcmToWav(samples: Float32Array, sampleRate: number): Blob {
  const numChannels = 1
  const bitsPerSample = 16
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8
  const blockAlign = (numChannels * bitsPerSample) / 8
  const dataSize = samples.length * 2
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeString(view, 8, 'WAVE')
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // AudioFormat = PCM
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, bitsPerSample, true)
  writeString(view, 36, 'data')
  view.setUint32(40, dataSize, true)

  let offset = 44
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
    offset += 2
  }

  return new Blob([buffer], { type: 'audio/wav' })
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = reader.result as string
      const idx = result.indexOf(',')
      resolve(idx >= 0 ? result.slice(idx + 1) : result)
    }
    reader.onerror = () => reject(new Error('오디오 Base64 변환에 실패했습니다.'))
    reader.readAsDataURL(blob)
  })
}

async function convertBlobTo16kWav(rawBlob: Blob): Promise<{ wavBlob: Blob; durationSec: number }> {
  const arrayBuffer = await rawBlob.arrayBuffer()
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const decodeCtx = new AudioCtx()
  try {
    const decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0))
    const targetRate = 16000
    const durationSec = decoded.duration
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate))

    const offlineCtx = new OfflineAudioContext(1, frameCount, targetRate)
    const source = offlineCtx.createBufferSource()
    source.buffer = decoded
    source.connect(offlineCtx.destination)
    source.start(0)
    const rendered = await offlineCtx.startRendering()
    const monoSamples = rendered.getChannelData(0)
    const wavBlob = encodeMonoPcmToWav(monoSamples, targetRate)
    return { wavBlob, durationSec }
  } finally {
    await decodeCtx.close().catch(() => {})
  }
}

export class VoiceRecorder {
  private stream: MediaStream | null = null
  private mediaRecorder: MediaRecorder | null = null
  private chunks: Blob[] = []
  private audioCtx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private rafId: number | null = null
  private startTime = 0
  private onLevelCb: ((level: number) => void) | null = null
  private active = false

  isRecording(): boolean {
    return this.active
  }

  async start(onLevel?: (level: number) => void): Promise<void> {
    if (this.active) {
      await this.cancel()
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      logger.error('Audio', '브라우저가 mediaDevices.getUserMedia를 지원하지 않음')
      throw new Error('이 브라우저는 마이크 녹음 API를 지원하지 않습니다.')
    }

    this.onLevelCb = onLevel ?? null
    this.chunks = []
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
    } catch (err) {
      logger.error('Audio', '마이크 접근(getUserMedia) 실패', err)
      throw err
    }

    // Setup Web Audio Analyser for live VU meter
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (AudioCtx) {
      this.audioCtx = new AudioCtx()
      const src = this.audioCtx.createMediaStreamSource(this.stream)
      this.analyser = this.audioCtx.createAnalyser()
      this.analyser.fftSize = 256
      this.analyser.smoothingTimeConstant = 0.75
      src.connect(this.analyser)
      this.pumpLevel()
    }

    const preferredMimes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ]
    const supportedMime = preferredMimes.find(
      (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m),
    )

    this.mediaRecorder = supportedMime
      ? new MediaRecorder(this.stream, { mimeType: supportedMime })
      : new MediaRecorder(this.stream)

    const audioTrack = this.stream.getAudioTracks()[0]
    logger.info('Audio', '마이크 녹음 시작', {
      mimeType: this.mediaRecorder.mimeType || supportedMime || '(browser default)',
      trackLabel: audioTrack?.label || '(hidden)',
      audioCtxState: this.audioCtx?.state,
    })

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data)
      }
    }

    this.startTime = Date.now()
    this.active = true
    this.mediaRecorder.start(250)
  }

  private pumpLevel(): void {
    if (!this.analyser) return
    const data = new Uint8Array(this.analyser.frequencyBinCount)
    const tick = () => {
      if (!this.analyser || !this.active) return
      this.analyser.getByteTimeDomainData(data)
      let sumSq = 0
      for (let i = 0; i < data.length; i++) {
        const norm = (data[i] - 128) / 128
        sumSq += norm * norm
      }
      const rms = Math.sqrt(sumSq / data.length)
      // Scale RMS cleanly into 0..100 visual meter range
      const level = Math.min(100, Math.round(rms * 360))
      this.onLevelCb?.(level)
      this.rafId = window.requestAnimationFrame(tick)
    }
    this.rafId = window.requestAnimationFrame(tick)
  }

  async stop(): Promise<RecordingResult> {
    if (!this.active || !this.mediaRecorder) {
      throw new Error('현재 녹음 중이 아닙니다.')
    }

    const elapsedSec = Math.max(0.5, (Date.now() - this.startTime) / 1000)
    const recorder = this.mediaRecorder

    const chunkCount = this.chunks.length
    const rawBlob = await new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm'
        resolve(new Blob(this.chunks, { type: mime }))
      }
      recorder.onerror = (ev) => {
        logger.error('Audio', 'MediaRecorder onerror 발생', ev)
        reject(new Error('녹음 종료 중 오류가 발생했습니다.'))
      }
      try {
        recorder.stop()
      } catch (err) {
        logger.error('Audio', 'MediaRecorder.stop() 예외 발생', err)
        reject(err)
      }
    })

    this.cleanupResources()

    try {
      const { wavBlob, durationSec } = await convertBlobTo16kWav(rawBlob)
      const base64Wav = await blobToBase64(wavBlob)
      logger.info('Audio', '녹음 16kHz WAV 변환 완료', {
        rawBytes: rawBlob.size,
        rawType: rawBlob.type,
        chunkCount,
        wavBytes: wavBlob.size,
        durationSec: Math.round((durationSec || elapsedSec) * 10) / 10,
      })
      return {
        wavBlob,
        base64Wav,
        durationSec: Math.round((durationSec || elapsedSec) * 10) / 10,
        mimeType: 'audio/wav',
      }
    } catch (err) {
      logger.warn('Audio', 'WAV 디코딩 실패로 무음 WAV 대체 생성', {
        rawBytes: rawBlob.size,
        rawType: rawBlob.type,
        chunkCount,
        elapsedSec: Math.round(elapsedSec * 10) / 10,
        error: err,
      })
      // Fallback: if decoding fails (e.g., very short empty recording), return empty silent wav
      const silentSamples = new Float32Array(1600)
      const wavBlob = encodeMonoPcmToWav(silentSamples, 16000)
      const base64Wav = await blobToBase64(wavBlob)
      return {
        wavBlob,
        base64Wav,
        durationSec: Math.round(elapsedSec * 10) / 10,
        mimeType: 'audio/wav',
      }
    }
  }

  async cancel(): Promise<void> {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop()
      } catch {
        // ignore
      }
    }
    this.cleanupResources()
  }

  private cleanupResources(): void {
    this.active = false
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    this.onLevelCb?.(0)
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {})
      this.audioCtx = null
    }
    this.analyser = null
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop())
      this.stream = null
    }
    this.mediaRecorder = null
    this.chunks = []
  }
}
