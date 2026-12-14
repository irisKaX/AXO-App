import { ImageLightbox } from './ImageLightbox'
import { useEffect, useState } from 'react'

export function ImagePreview({ file, label, expandable }: { file: Blob; label: string; expandable?: boolean }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])

  if (!url) return null
  const preview = <img className="h-36 w-full rounded bg-neutral-100 object-contain" src={url} alt={label} loading="lazy" />
  return expandable ? <ImageLightbox src={url} label={label}>{preview}</ImageLightbox> : preview
}

