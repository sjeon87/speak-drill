import React, { useEffect, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { loadAudioBlob } from '../../services/storage'

interface AudioPlayerProps {
  audioBlobId?: string
  blob?: Blob | null
  label?: string
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({ audioBlobId, blob, label }) => {
  const [url, setUrl] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let active = true
    let objectUrl: string | null = null

    async function load() {
      if (blob) {
        objectUrl = URL.createObjectURL(blob)
        if (active) {
          setUrl(objectUrl)
          setMissing(false)
        }
        return
      }
      if (!audioBlobId) {
        if (active) setMissing(true)
        return
      }
      const loaded = await loadAudioBlob(audioBlobId)
      if (!active) return
      if (!loaded) {
        setMissing(true)
        return
      }
      objectUrl = URL.createObjectURL(loaded)
      setUrl(objectUrl)
      setMissing(false)
    }

    load()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [audioBlobId, blob])

  if (missing || !url) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-400">
        <Volume2 className="h-3.5 w-3.5" />
        <span>저장된 녹음 파일이 없습니다.</span>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
      {label && <span className="text-[11px] font-medium text-slate-500">{label}</span>}
      <audio controls src={url} className="h-8 w-full" preload="metadata" />
    </div>
  )
}
