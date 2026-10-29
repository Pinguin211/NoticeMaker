/**
 * @file components/header/Header.tsx
 * @description Barre de navigation principale avec sélecteur de projet, bascule de mode et actions.
 */
import type { ProjectInfo } from '../../services/projectService'
import './Header.css'

interface HeaderProps {
  projects: ProjectInfo[]
  currentProjectId: string
  onSelectProject: (id: string) => void
  onRefresh: () => void
  onDownload: () => void
  isDownloading: boolean
  viewMode: 'preview' | 'split'
  onChangeViewMode: (mode: 'preview' | 'split') => void
}

export function Header({
  projects,
  currentProjectId,
  onSelectProject,
  onRefresh,
  onDownload,
  isDownloading,
  viewMode,
  onChangeViewMode,
}: HeaderProps) {
  return (
    <header className="app-header">
      <div className="app-header__brand">
        <div className="app-header__logo">N</div>
        <span className="app-header__title">NoticeMaker</span>
      </div>

      <div className="app-header__project-select-container">
        <span className="app-header__project-label">Projet PDF :</span>
        <select
          className="app-header__project-select"
          value={currentProjectId}
          onChange={(e) => onSelectProject(e.target.value)}
        >
          {projects.map((proj) => (
            <option key={proj.id} value={proj.id}>
              {proj.title ? `${proj.title} (${proj.id})` : proj.id}
            </option>
          ))}
          {projects.length === 0 && <option value="">Aucun projet trouvé</option>}
        </select>
      </div>

      <div className="app-header__spacer" />

      <div className="app-header__actions">
        {/* Bascule du mode d'affichage */}
        <div className="app-header__mode-toggle">
          <button
            type="button"
            className={`app-header__mode-btn ${viewMode === 'preview' ? 'app-header__mode-btn--active' : ''}`}
            onClick={() => onChangeViewMode('preview')}
          >
            Aperçu seul
          </button>
          <button
            type="button"
            className={`app-header__mode-btn ${viewMode === 'split' ? 'app-header__mode-btn--active' : ''}`}
            onClick={() => onChangeViewMode('split')}
          >
            Éditeur Live
          </button>
        </div>

        {/* Bouton Actualiser */}
        <button
          type="button"
          className="app-btn app-btn--refresh"
          onClick={onRefresh}
          title="Recharger les fichiers et régénérer le PDF"
        >
          ↺ Actualiser
        </button>

        {/* Bouton Télécharger */}
        <button
          type="button"
          className="app-btn app-btn--download"
          onClick={onDownload}
          disabled={isDownloading}
          title="Télécharger le fichier PDF compilé"
        >
          {isDownloading ? 'Génération…' : '↓ Télécharger PDF'}
        </button>
      </div>
    </header>
  )
}

