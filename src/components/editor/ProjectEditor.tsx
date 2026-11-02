/**
 * @file components/editor/ProjectEditor.tsx
 * @description Éditeur de code intégré avec sélection arborescente par menu dropdown (public/pdf) et validation syntaxique live.
 */
import { useEffect, useState, useRef, useMemo } from 'react'
import type { LoadedProjectBundle, PdfElement } from '../../engine/types'
import './ProjectEditor.css'

interface ProjectEditorProps {
  bundle: LoadedProjectBundle
  onUpdateBundle: (updatedBundle: LoadedProjectBundle) => void
  onReset: () => void
}

export type TabType = 'index' | 'vars' | { type: 'component'; key: string }

interface FileItem {
  id: string
  tab: TabType
  name: string
  folder: string
  publicPath: string
  icon: string
  typeLabel: string
}

export function ProjectEditor({ bundle, onUpdateBundle, onReset }: ProjectEditorProps) {
  const [activeTab, setActiveTab] = useState<TabType>('index')
  const [editorText, setEditorText] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Gestion du dropdown arborescent
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [searchFilter, setSearchFilter] = useState('')
  // Dossiers ouverts : par défaut tous fermés ({})
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({})

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  // 1. Construction de la liste complète des fichiers dans l'arborescence public/pdf/[projet]
  const allFiles: FileItem[] = useMemo(() => {
    const list: FileItem[] = [
      {
        id: 'index',
        tab: 'index',
        name: 'index.json',
        folder: `public/pdf/${bundle.id}/`,
        publicPath: `public/pdf/${bundle.id}/index.json`,
        icon: '📄',
        typeLabel: 'Structure & Pages',
      },
      {
        id: 'vars',
        tab: 'vars',
        name: 'vars.json',
        folder: `public/pdf/${bundle.id}/`,
        publicPath: `public/pdf/${bundle.id}/vars.json`,
        icon: '🎛️',
        typeLabel: 'Variables & Données',
      },
    ]

    const compKeys = Object.keys(bundle.components || {}).sort((a, b) => a.localeCompare(b))
    for (const key of compKeys) {
      const parts = key.split('/')
      const fileName = parts[parts.length - 1]
      const subFolder = parts.length > 1 ? parts.slice(0, -1).join('/') + '/' : ''
      list.push({
        id: `comp:${key}`,
        tab: { type: 'component', key },
        name: fileName,
        folder: `public/pdf/${bundle.id}/components/${subFolder}`,
        publicPath: `public/pdf/${bundle.id}/components/${key}`,
        icon: '🧩',
        typeLabel: subFolder ? `Composant (${subFolder.replace(/\/$/, '')})` : 'Composant',
      })
    }

    return list
  }, [bundle.id, bundle.components])

  // Détection de l'onglet actif
  const isTabActive = (item: FileItem): boolean => {
    if (item.tab === 'index') return activeTab === 'index'
    if (item.tab === 'vars') return activeTab === 'vars'
    if (typeof activeTab === 'object' && activeTab.type === 'component') {
      return typeof item.tab === 'object' && item.tab.type === 'component' && item.tab.key === activeTab.key
    }
    return false
  }

  const currentActiveFile = allFiles.find(isTabActive) || allFiles[0]

  // Groupement par dossier pour affichage arborescent
  const folderGroups = useMemo(() => {
    const groups: { folder: string; files: FileItem[] }[] = []
    const groupMap = new Map<string, FileItem[]>()

    for (const file of allFiles) {
      if (!groupMap.has(file.folder)) {
        groupMap.set(file.folder, [])
      }
      groupMap.get(file.folder)!.push(file)
    }

    for (const [folder, files] of groupMap.entries()) {
      groups.push({ folder, files })
    }

    return groups
  }, [allFiles])

  // Filtrage de l'arborescence selon la saisie utilisateur
  const filteredGroups = useMemo(() => {
    const query = searchFilter.trim().toLowerCase()
    if (!query) return folderGroups

    const result: { folder: string; files: FileItem[] }[] = []
    for (const group of folderGroups) {
      const matchedFiles = group.files.filter(
        (f) =>
          f.name.toLowerCase().includes(query) ||
          f.publicPath.toLowerCase().includes(query) ||
          f.typeLabel.toLowerCase().includes(query),
      )
      if (matchedFiles.length > 0) {
        result.push({ folder: group.folder, files: matchedFiles })
      }
    }
    return result
  }, [folderGroups, searchFilter])

  // Met à jour le texte de l'éditeur dès que l'onglet change ou qu'un nouveau bundle est chargé
  useEffect(() => {
    try {
      if (activeTab === 'index') {
        setEditorText(JSON.stringify(bundle.index, null, 2))
      } else if (activeTab === 'vars') {
        setEditorText(JSON.stringify(bundle.vars, null, 2))
      } else if (typeof activeTab === 'object' && activeTab.type === 'component') {
        const comp = bundle.components[activeTab.key] || {}
        setEditorText(JSON.stringify(comp, null, 2))
      }
      setErrorMsg(null)
    } catch {
      // Ignorer
    }
  }, [activeTab, bundle])

  // Fermeture du dropdown au clic extérieur ou touche Échap
  useEffect(() => {
    if (!isDropdownOpen) return

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false)
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDropdownOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isDropdownOpen])

  // Focus automatique du champ de recherche à l'ouverture du popover
  useEffect(() => {
    if (isDropdownOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus()
      }, 60)
    } else {
      setSearchFilter('')
    }
  }, [isDropdownOpen])

  // Validation et application immédiate des modifications en attente avant changement d'onglet
  const flushPendingChanges = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
      try {
        const parsed = JSON.parse(editorText)
        setErrorMsg(null)
        if (activeTab === 'index') {
          onUpdateBundle({ ...bundle, index: parsed })
        } else if (activeTab === 'vars') {
          onUpdateBundle({ ...bundle, vars: parsed })
        } else if (typeof activeTab === 'object' && activeTab.type === 'component') {
          onUpdateBundle({
            ...bundle,
            components: {
              ...bundle.components,
              [activeTab.key]: parsed as PdfElement,
            },
          })
        }
      } catch {
        // Ignorer l'erreur au flush
      }
    }
  }

  const handleSelectFile = (newTab: TabType) => {
    flushPendingChanges()
    setActiveTab(newTab)
    setIsDropdownOpen(false)
  }

  const toggleFolder = (folder: string) => {
    setOpenFolders((prev) => ({
      ...prev,
      [folder]: !prev[folder],
    }))
  }

  const handleExpandAll = () => {
    const allOpen: Record<string, boolean> = {}
    for (const g of folderGroups) {
      allOpen[g.folder] = true
    }
    setOpenFolders(allOpen)
  }

  const handleCollapseAll = () => {
    setOpenFolders({})
  }

  const handleTextChange = (newText: string) => {
    setEditorText(newText)

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }

    debounceTimerRef.current = setTimeout(() => {
      try {
        const parsed = JSON.parse(newText)
        setErrorMsg(null)

        // Répercuter la modification dans le bundle
        if (activeTab === 'index') {
          onUpdateBundle({ ...bundle, index: parsed })
        } else if (activeTab === 'vars') {
          onUpdateBundle({ ...bundle, vars: parsed })
        } else if (typeof activeTab === 'object' && activeTab.type === 'component') {
          onUpdateBundle({
            ...bundle,
            components: {
              ...bundle.components,
              [activeTab.key]: parsed as PdfElement,
            },
          })
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err))
      }
    }, 350)
  }

  // Formatage automatique JSON
  const handleFormat = () => {
    try {
      const parsed = JSON.parse(editorText)
      const formatted = JSON.stringify(parsed, null, 2)
      setEditorText(formatted)
      setErrorMsg(null)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err))
    }
  }

  // Support de la touche Tabulation dans le textarea
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault()
      const target = e.currentTarget
      const start = target.selectionStart
      const end = target.selectionEnd
      const updated = editorText.substring(0, start) + '  ' + editorText.substring(end)
      setEditorText(updated)
      handleTextChange(updated)
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2
      })
    }
  }

  return (
    <div className="project-editor">
      {/* Barre de navigation avec Dropdown arborescent et raccourcis rapides */}
      <div className="project-editor__nav-bar">
        {/* Conteneur du menu déroulant arborescent */}
        <div className="project-editor__dropdown-wrapper" ref={dropdownRef}>
          <button
            type="button"
            className={`project-editor__dropdown-btn ${
              isDropdownOpen ? 'project-editor__dropdown-btn--open' : ''
            }`}
            onClick={() => setIsDropdownOpen((prev) => !prev)}
            title="Cliquer pour afficher l'arborescence des fichiers public/pdf"
          >
            <span className="project-editor__dropdown-icon">{currentActiveFile.icon}</span>
            <div className="project-editor__dropdown-label-group">
              <span className="project-editor__dropdown-path">{currentActiveFile.folder}</span>
              <span className="project-editor__dropdown-filename">{currentActiveFile.name}</span>
            </div>
            <span className="project-editor__dropdown-badge">{allFiles.length} fichiers</span>
            <span className="project-editor__dropdown-arrow">{isDropdownOpen ? '▴' : '▾'}</span>
          </button>

          {/* Fenêtre popover dropdown de l'arborescence */}
          {isDropdownOpen && (
            <div className="project-editor__dropdown-popover">
              <div className="project-editor__popover-header">
                <div className="project-editor__popover-title-row">
                  <span className="project-editor__popover-title">
                    <span className="project-editor__popover-folder-icon">📁</span>
                    public/pdf/{bundle.id}/
                  </span>
                  <div className="project-editor__popover-header-actions">
                    <button
                      type="button"
                      className="project-editor__popover-action-btn"
                      onClick={handleExpandAll}
                      title="Déplier tous les dossiers"
                    >
                      Tout déplier
                    </button>
                    <button
                      type="button"
                      className="project-editor__popover-action-btn"
                      onClick={handleCollapseAll}
                      title="Fermer tous les dossiers"
                    >
                      Tout fermer
                    </button>
                    <span className="project-editor__popover-count">
                      {allFiles.length} fichiers
                    </span>
                  </div>
                </div>
                <div className="project-editor__popover-search-row">
                  <span className="project-editor__search-icon">🔍</span>
                  <input
                    ref={searchInputRef}
                    type="text"
                    className="project-editor__popover-search"
                    placeholder="Filtrer un fichier... (ex: step, ui, sommaire)"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                  />
                  {searchFilter && (
                    <button
                      type="button"
                      className="project-editor__search-clear"
                      onClick={() => setSearchFilter('')}
                      title="Effacer le filtre"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              <div className="project-editor__popover-tree">
                {filteredGroups.length === 0 ? (
                  <div className="project-editor__popover-empty">
                    Aucun fichier ne correspond à « {searchFilter} »
                  </div>
                ) : (
                  filteredGroups.map((group) => {
                    const isSearchActive = searchFilter.trim().length > 0
                    const isOpen = isSearchActive || !!openFolders[group.folder]
                    return (
                      <div key={group.folder} className="project-editor__tree-group">
                        <div
                          className="project-editor__tree-folder"
                          onClick={() => toggleFolder(group.folder)}
                          title="Cliquer pour plier / déplier le dossier"
                        >
                          <span className="project-editor__folder-arrow">
                            {isOpen ? '▾' : '▸'}
                          </span>
                          <span className="project-editor__folder-icon">
                            {isOpen ? '📂' : '📁'}
                          </span>
                          <span className="project-editor__folder-path">
                            {group.folder}
                          </span>
                          <span className="project-editor__folder-count">
                            {group.files.length}
                          </span>
                        </div>

                        {isOpen && (
                          <div className="project-editor__tree-files">
                            {group.files.map((file) => {
                              const active = isTabActive(file)
                              return (
                                <button
                                  key={file.id}
                                  type="button"
                                  className={`project-editor__tree-item ${
                                    active ? 'project-editor__tree-item--active' : ''
                                  }`}
                                  onClick={() => handleSelectFile(file.tab)}
                                >
                                  <span className="project-editor__item-icon">{file.icon}</span>
                                  <div className="project-editor__item-info">
                                    <span className="project-editor__item-name">{file.name}</span>
                                    <span className="project-editor__item-desc">{file.typeLabel}</span>
                                  </div>
                                  {active && (
                                    <span className="project-editor__item-badge">✓ Actif</span>
                                  )}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>

              <div className="project-editor__popover-footer">
                <span>Arborescence de <code>public/pdf/{bundle.id}/</code></span>
                <span className="project-editor__footer-hint">Échap pour fermer</span>
              </div>
            </div>
          )}
        </div>

        {/* Accès rapide aux 2 fichiers racines majeurs */}
        <div className="project-editor__quick-tabs">
          <button
            type="button"
            className={`project-editor__quick-tab ${
              activeTab === 'index' ? 'project-editor__quick-tab--active' : ''
            }`}
            onClick={() => handleSelectFile('index')}
            title="public/pdf/[projet]/index.json"
          >
            <span className="project-editor__quick-tab-icon">📄</span>
            index.json
          </button>
          <button
            type="button"
            className={`project-editor__quick-tab ${
              activeTab === 'vars' ? 'project-editor__quick-tab--active' : ''
            }`}
            onClick={() => handleSelectFile('vars')}
            title="public/pdf/[projet]/vars.json"
          >
            <span className="project-editor__quick-tab-icon">🎛️</span>
            vars.json
          </button>
        </div>
      </div>

      {/* Barre d'outils de l'éditeur */}
      <div className="project-editor__toolbar">
        <div
          className={`project-editor__status ${
            errorMsg ? 'project-editor__status--error' : 'project-editor__status--valid'
          }`}
        >
          {errorMsg ? '⚠ Erreur de syntaxe JSON' : '✓ JSON Valide — Rendu live synchronisé'}
        </div>

        <div className="project-editor__tools">
          <button
            type="button"
            className="project-editor__tool-btn"
            onClick={handleFormat}
            title="Formater le JSON avec 2 espaces"
          >
            Formater
          </button>
          <button
            type="button"
            className="project-editor__tool-btn"
            onClick={onReset}
            title="Réinitialiser depuis le disque"
          >
            Réinitialiser
          </button>
        </div>
      </div>

      {/* Zone de saisie */}
      <div className="project-editor__content-area">
        <textarea
          className="project-editor__textarea"
          value={editorText}
          onChange={(e) => handleTextChange(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
        />

        {errorMsg && (
          <div className="project-editor__error-banner">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  )
}
