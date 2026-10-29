/**
 * @file components/preview/PdfPreview.tsx
 * @description Viewer PDF dans le navigateur (react-pdf / PDF.js) avec zoom, responsive et gestion du scroll.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/Page/AnnotationLayer.css'
import 'react-pdf/dist/Page/TextLayer.css'
import { useGeneratedPdf, type PdfRenderFn } from '../../hooks/useGeneratedPdf'
import {
  createDebouncedScrollSaver,
  getSavedScrollRatio,
  clearSavedScrollRatio,
  DEFAULT_SCROLL_STORAGE_KEY,
} from '../../utils/pdfScrollStorage'
import './PdfPreview.css'

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString()

const ZOOM_MIN = 0.35
const ZOOM_MAX = 2.5
const ZOOM_STEP = 0.15
const ZOOM_DEFAULT = 0.65
const SCROLL_RESTORE_MAX_ATTEMPTS = 8

interface PdfPreviewProps {
  revision?: number
  renderFn: PdfRenderFn
  storageKey?: string
  resetScroll?: boolean
  onScrollResetHandled?: () => void
}

function restoreScrollPosition(
  area: HTMLDivElement,
  ratio: number,
  attempt = 0,
) {
  const maxScroll = area.scrollHeight - area.clientHeight
  area.scrollTop = ratio * maxScroll

  if (attempt >= SCROLL_RESTORE_MAX_ATTEMPTS) return

  const heightBefore = area.scrollHeight
  requestAnimationFrame(() => {
    if (area.scrollHeight !== heightBefore) {
      restoreScrollPosition(area, ratio, attempt + 1)
    }
  })
}

export function PdfPreview({
  revision = 0,
  renderFn,
  storageKey = DEFAULT_SCROLL_STORAGE_KEY,
  resetScroll = false,
  onScrollResetHandled,
}: PdfPreviewProps) {
  const { blob, loading, error, blobRevision } = useGeneratedPdf(revision, renderFn)
  const canvasAreaRef = useRef<HTMLDivElement>(null)

  const [numPages, setNumPages] = useState(0)
  const [pageWidth, setPageWidth] = useState(0)
  const [zoom, setZoom] = useState(ZOOM_DEFAULT)
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [renderedPageCount, setRenderedPageCount] = useState(0)

  const shouldRestoreScrollRef = useRef(
    !resetScroll && getSavedScrollRatio(storageKey) > 0,
  )
  const prevBlobUrlRef = useRef<string | null>(null)
  const isRestoringScrollRef = useRef(false)
  const allowScrollSaveRef = useRef(false)
  const scrollSaverRef = useRef(createDebouncedScrollSaver(undefined, storageKey))
  const renderedPagesRef = useRef(new Set<number>())
  const numPagesRef = useRef(0)
  const renderedPageCountRef = useRef(0)

  const isBlobReady = blobRevision === revision && blob !== null

  allowScrollSaveRef.current = !loading && !!blobUrl && !isRestoringScrollRef.current

  // Restauration ou réinitialisation du scroll
  const tryRestoreScroll = useCallback(() => {
    if (resetScroll) {
      const area = canvasAreaRef.current
      if (area) {
        area.scrollTop = 0
        area.scrollLeft = 0
      }
      shouldRestoreScrollRef.current = false
      return
    }

    if (!shouldRestoreScrollRef.current) return
    if (!isBlobReady || !blobUrl || loading || blobRevision !== revision) return
    if (numPagesRef.current === 0 || renderedPageCountRef.current < numPagesRef.current) return

    const ratio = getSavedScrollRatio(storageKey)
    if (ratio <= 0) {
      shouldRestoreScrollRef.current = false
      return
    }

    shouldRestoreScrollRef.current = false
    isRestoringScrollRef.current = true

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const area = canvasAreaRef.current
        if (!area) {
          isRestoringScrollRef.current = false
          return
        }
        restoreScrollPosition(area, ratio)
        requestAnimationFrame(() => {
          isRestoringScrollRef.current = false
        })
      })
    })
  }, [blobRevision, blobUrl, isBlobReady, loading, resetScroll, revision, storageKey])

  // Si resetScroll est actif, effacer la clé et forcer le scroll en haut immédiatement
  useLayoutEffect(() => {
    if (resetScroll) {
      clearSavedScrollRatio(storageKey)
      shouldRestoreScrollRef.current = false
      const area = canvasAreaRef.current
      if (area) {
        area.scrollTop = 0
        area.scrollLeft = 0
      }
    }
  }, [resetScroll, storageKey, blobUrl])

  useLayoutEffect(() => {
    if (!blobUrl || blobUrl === prevBlobUrlRef.current) return
    shouldRestoreScrollRef.current = !resetScroll && getSavedScrollRatio(storageKey) > 0
    prevBlobUrlRef.current = blobUrl
    renderedPagesRef.current = new Set()
    numPagesRef.current = 0
    renderedPageCountRef.current = 0
    setRenderedPageCount(0)
    setNumPages(0)

    if (resetScroll && canvasAreaRef.current) {
      canvasAreaRef.current.scrollTop = 0
      canvasAreaRef.current.scrollLeft = 0
    }
  }, [blobUrl, resetScroll, storageKey])

  useLayoutEffect(() => {
    if (!isBlobReady || !blob) {
      setBlobUrl(null)
      return
    }

    const url = URL.createObjectURL(blob)
    setBlobUrl(url)

    return () => URL.revokeObjectURL(url)
  }, [blob, blobRevision, revision, isBlobReady])

  useLayoutEffect(() => {
    if (!allowScrollSaveRef.current) {
      scrollSaverRef.current.cancel()
    }
  }, [loading, blobUrl])

  useEffect(() => {
    const area = canvasAreaRef.current
    if (!area) return

    const scrollSaver = createDebouncedScrollSaver(undefined, storageKey)
    scrollSaverRef.current = scrollSaver

    const onScroll = () => {
      if (!allowScrollSaveRef.current || isRestoringScrollRef.current || resetScroll) return
      scrollSaver.touch(area)
    }

    area.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      area.removeEventListener('scroll', onScroll)
      scrollSaver.cancel()
    }
  }, [resetScroll, storageKey])

  useEffect(() => {
    tryRestoreScroll()
  }, [tryRestoreScroll, renderedPageCount, numPages])

  // Notification de fin de reset de scroll après rendu
  useEffect(() => {
    if (resetScroll && renderedPageCount > 0 && canvasAreaRef.current) {
      canvasAreaRef.current.scrollTop = 0
      canvasAreaRef.current.scrollLeft = 0
      if (onScrollResetHandled) {
        onScrollResetHandled()
      }
    }
  }, [resetScroll, renderedPageCount, onScrollResetHandled])

  useEffect(() => {
    const area = canvasAreaRef.current
    if (!area) return

    const updateWidth = () => setPageWidth(area.clientWidth)
    updateWidth()

    const observer = new ResizeObserver(updateWidth)
    observer.observe(area)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const area = canvasAreaRef.current
    if (!area) return

    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const delta = event.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP
      setZoom((current) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number((current + delta).toFixed(2)))))
    }

    area.addEventListener('wheel', onWheel, { passive: false })
    return () => area.removeEventListener('wheel', onWheel)
  }, [])

  const onDocumentLoadSuccess = useCallback(
    ({ numPages: total }: { numPages: number }) => {
      renderedPagesRef.current = new Set()
      renderedPageCountRef.current = 0
      numPagesRef.current = total
      setRenderedPageCount(0)
      setNumPages(total)

      if (resetScroll && canvasAreaRef.current) {
        canvasAreaRef.current.scrollTop = 0
        canvasAreaRef.current.scrollLeft = 0
      }
    },
    [resetScroll],
  )

  const markPageReady = useCallback((pageNumber: number) => {
    if (renderedPagesRef.current.has(pageNumber)) return
    renderedPagesRef.current.add(pageNumber)
    renderedPageCountRef.current = renderedPagesRef.current.size
    setRenderedPageCount(renderedPageCountRef.current)
  }, [])

  const zoomOut = () => setZoom((z) => Math.max(ZOOM_MIN, Number((z - ZOOM_STEP).toFixed(2))))
  const zoomIn = () => setZoom((z) => Math.min(ZOOM_MAX, Number((z + ZOOM_STEP).toFixed(2))))
  const resetZoom = () => setZoom(ZOOM_DEFAULT)

  const renderedWidth = pageWidth > 0 ? Math.max(300, (pageWidth - 64) * zoom) : undefined
  const isGenerating = loading || !isBlobReady || !blobUrl

  return (
    <div className="pdf-viewer">
      <div className="pdf-toolbar">
        <span className="pdf-toolbar__page">
          {numPages > 0 ? `${numPages} page${numPages > 1 ? 's' : ''}` : '—'}
        </span>

        <span className="pdf-toolbar__separator" aria-hidden />

        <div className="pdf-toolbar__group">
          <button
            type="button"
            className="pdf-toolbar__icon-btn"
            onClick={zoomOut}
            disabled={isGenerating || zoom <= ZOOM_MIN}
            title="Dézoomer (Ctrl + Molette bas)"
            aria-label="Dézoomer"
          >
            −
          </button>
          <button
            type="button"
            className="pdf-toolbar__zoom-label"
            onClick={resetZoom}
            disabled={isGenerating}
            title="Réinitialiser le zoom"
          >
            {Math.round(zoom * 100)} %
          </button>
          <button
            type="button"
            className="pdf-toolbar__icon-btn"
            onClick={zoomIn}
            disabled={isGenerating || zoom >= ZOOM_MAX}
            title="Zoomer (Ctrl + Molette haut)"
            aria-label="Zoomer"
          >
            +
          </button>
        </div>
      </div>

      <div ref={canvasAreaRef} className="pdf-canvas-area">
        {isGenerating && (
          <p className="pdf-viewer__status">Génération live du PDF en cours…</p>
        )}

        {error && (
          <div className="pdf-viewer__error">
            <strong>Erreur de rendu du PDF :</strong>
            <p style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{error.message}</p>
          </div>
        )}

        {blobUrl && !error && !loading && (
          <Document
            key={blobUrl}
            file={blobUrl}
            onLoadSuccess={onDocumentLoadSuccess}
            loading={<p className="pdf-viewer__status">Chargement du document PDF…</p>}
            error={<p className="pdf-viewer__error">Impossible d'afficher le document PDF.</p>}
          >
            {Array.from({ length: numPages }, (_, index) => (
              <Page
                key={`page-${index + 1}`}
                pageNumber={index + 1}
                width={renderedWidth}
                onLoadSuccess={() => markPageReady(index + 1)}
                loading={<p className="pdf-viewer__status">Rendu de la page {index + 1}…</p>}
              />
            ))}
          </Document>
        )}
      </div>
    </div>
  )
}
