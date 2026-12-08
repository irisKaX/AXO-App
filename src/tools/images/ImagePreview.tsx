import { useEffect, useState } from 'react'

export function ImagePreview({ file, label }: { file: Blob; label: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])

  return url && <img className="h-36 w-full rounded bg-neutral-100 object-contain" src={url} alt={label} loading="lazy" />
}

