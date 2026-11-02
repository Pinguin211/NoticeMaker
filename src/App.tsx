/**
 * @file App.tsx
 * @description Application shell de NoticeMaker : gestion du projet sélectionné, du rendu live et de l'éditeur.
 */
import { useCallback, useEffect, useState } from 'react'
import { pdf } from './shims/react-pdf'
import {
  fetchProjectsList,
  loadProjectBundle,
  resolveAssetUrl,
  type ProjectInfo,
} from './services/projectService'
import type { LoadedProjectBundle } from './engine/types'
import { JsonPdfDocument } from './engine/JsonPdfDocument'
import { PdfPreview } from './components/preview/PdfPreview'
import { Header } from './components/header/Header'
import { ProjectEditor } from './components/editor/ProjectEditor'
import { clearSavedScrollRatio } from './utils/pdfScrollStorage'
import type { PdfRenderFn } from './hooks/useGeneratedPdf'
import './App.css'

const LAST_PROJECT_KEY = 'noticemaker-last-project'
const VIEW_MODE_KEY = 'noticemaker-view-mode'

export function App() {
  const [projects, setProjects] = useState<ProjectInfo[]>([])
  const [currentProjectId, setCurrentProjectId] = useState<string>(() => {
    return localStorage.getItem(LAST_PROJECT_KEY) || ''
  })
  const [bundle, setBundle] = useState<LoadedProjectBundle | null>(null)
  const [revision, setRevision] = useState(0)
  const [loadingProjects, setLoadingProjects] = useState(true)
  const [loadingBundle, setLoadingBundle] = useState(false)
  const [bundleError, setBundleError] = useState<string | null>(null)
  const [isDownloading, setIsDownloading] = useState(false)
  const [resetScroll, setResetScroll] = useState(true)
  const [viewMode, setViewMode] = useState<'preview' | 'split'>(() => {
    return (localStorage.getItem(VIEW_MODE_KEY) as 'preview' | 'split') || 'preview'
  })

  // 1. Découverte initiale des projets
  useEffect(() => {
    let active = true

    fetchProjectsList()
      .then((list) => {
        if (!active) return
        setProjects(list)
        setLoadingProjects(false)

        if (list.length > 0) {
          const stored = localStorage.getItem(LAST_PROJECT_KEY)
          const matched = list.find((p) => p.id === stored)
          const targetId = matched ? matched.id : list[0].id
          setCurrentProjectId(targetId)
        }
      })
      .catch((err) => {
        if (!active) return
        setLoadingProjects(false)
        setBundleError(err instanceof Error ? err.message : String(err))
      })

    return () => {
      active = false
    }
  }, [])

  // 2. Chargement asynchrone du bundle
  const reloadBundle = useCallback(async (projId: string, rev: number) => {
    if (!projId) return

    setBundleError(null)
    setLoadingBundle(true)
    try {
      const currentProj = projects.find((p) => p.id === projId)
      const loaded = await loadProjectBundle(projId, rev, currentProj?.components)
      setBundle(loaded)
      // Incrémentation pour déclencher la régénération immédiate avec le nouveau bundle
      setRevision((prev) => prev + 1)
    } catch (err) {
      setBundleError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingBundle(false)
    }
  }, [projects])

  // Déclenché à chaque changement de projet sélectionné
  useEffect(() => {
    if (!currentProjectId) return
    localStorage.setItem(LAST_PROJECT_KEY, currentProjectId)
    reloadBundle(currentProjectId, 0)
  }, [currentProjectId, reloadBundle])

  const handleSelectProject = (newId: string) => {
    if (newId === currentProjectId) return
    // Effacer le scroll pour le nouveau projet et forcer le curseur tout en haut
    clearSavedScrollRatio(`noticemaker-scroll-${newId}`)
    setResetScroll(true)
    // Réinitialiser le bundle pour ne pas afficher le PDF du projet précédent
    setBundle(null)
    setCurrentProjectId(newId)
  }

  const handleRefresh = () => {
    setResetScroll(false)
    setRevision((prev) => prev + 1)
    reloadBundle(currentProjectId, revision + 1)
  }

  const handleUpdateBundle = (newBundle: LoadedProjectBundle) => {
    setResetScroll(false)
    setBundle(newBundle)
    setRevision((prev) => prev + 1)
  }

  const handleChangeViewMode = (mode: 'preview' | 'split') => {
    setViewMode(mode)
    localStorage.setItem(VIEW_MODE_KEY, mode)
  }

  // 3. Fonction de rendu liée directement au bundle actif
  const renderPdfBlob: PdfRenderFn = useCallback(
    async (rev: number) => {
      if (!bundle) {
        throw new Error('Aucun projet PDF chargé')
      }

      return pdf(
        <JsonPdfDocument
          key={`${bundle.id}-${rev}`}
          bundle={bundle}
          resolveAssetUrl={resolveAssetUrl}
        />,
      ).toBlob()
    },
    [bundle],
  )

  // 4. Téléchargement direct du PDF
  const handleDownload = async () => {
    if (!bundle) return

    setIsDownloading(true)
    try {
      const blob = await pdf(
        <JsonPdfDocument
          bundle={bundle}
          resolveAssetUrl={resolveAssetUrl}
        />,
      ).toBlob()

      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${bundle.id}.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => {
        URL.revokeObjectURL(url)
      }, 10000)
    } catch (err) {
      alert(`Erreur lors du téléchargement : ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <div className="app">
      <Header
        projects={projects}
        currentProjectId={currentProjectId}
        onSelectProject={handleSelectProject}
        onRefresh={handleRefresh}
        onDownload={handleDownload}
        isDownloading={isDownloading}
        viewMode={viewMode}
        onChangeViewMode={handleChangeViewMode}
      />

      {(loadingProjects || loadingBundle) && (
        <div className="app-loading-screen">
          <div className="app-loading-spinner" />
          <p className="app-loading-text">
            {loadingProjects
              ? 'Recherche des projets PDF dans public/pdf/…'
              : `Chargement du projet "${currentProjectId}"…`}
          </p>
        </div>
      )}

      {!loadingProjects && !loadingBundle && bundleError && (
        <div className="app-error-screen">
          <div className="app-error-box">
            <h2 className="app-error-title">Erreur de chargement</h2>
            <p className="app-error-desc">{bundleError}</p>
            <button
              type="button"
              className="app-btn app-btn--refresh"
              onClick={handleRefresh}
            >
              ↺ Réessayer
            </button>
          </div>
        </div>
      )}

      {!loadingProjects && !loadingBundle && !bundleError && bundle && bundle.id === currentProjectId && (
        <main className={`app-main app-main--${viewMode}`}>
          {viewMode === 'split' && (
            <section className="app-pane app-pane--editor">
              <ProjectEditor
                bundle={bundle}
                onUpdateBundle={handleUpdateBundle}
                onReset={() => reloadBundle(currentProjectId, revision + 1)}
              />
            </section>
          )}

          <section className="app-pane app-pane--preview">
            <PdfPreview
              key={`preview-${currentProjectId}`}
              revision={revision}
              renderFn={renderPdfBlob}
              storageKey={`noticemaker-scroll-${currentProjectId}`}
              resetScroll={resetScroll}
              onScrollResetHandled={() => setResetScroll(false)}
            />
          </section>
        </main>
      )}
    </div>
  )
}

export default App
