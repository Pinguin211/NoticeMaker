/**
 * @file hooks/useGeneratedPdf.tsx
 * @description Hook de génération asynchrone du blob PDF avec annulation et contrôle de révision.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export interface GeneratedPdfState {
  blob: Blob | null
  loading: boolean
  error: Error | null
  blobRevision: number | null
}

export type PdfRenderFn = (revision: number) => Promise<Blob>

export function useGeneratedPdf(
  revision: number,
  renderFn: PdfRenderFn,
): GeneratedPdfState {
  const [blob, setBlob] = useState<Blob | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [blobRevision, setBlobRevision] = useState<number | null>(null)

  const generationRef = useRef(0)

  useLayoutEffect(() => {
    setBlob(null)
    setBlobRevision(null)
    setLoading(true)
    setError(null)
  }, [revision, renderFn])

  useEffect(() => {
    const generationId = ++generationRef.current

    renderFn(revision)
      .then((generated) => {
        if (generationId !== generationRef.current) return
        setBlob(generated)
        setBlobRevision(revision)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (generationId !== generationRef.current) return
        setError(err instanceof Error ? err : new Error(String(err)))
        setLoading(false)
      })
  }, [revision, renderFn])

  return { blob, loading, error, blobRevision }
}
