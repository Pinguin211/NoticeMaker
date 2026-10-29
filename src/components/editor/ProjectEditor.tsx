/**
 * @file components/editor/ProjectEditor.tsx
 * @description Éditeur de code intégré par onglets (index.json, vars.json, components) avec validation syntaxique.
 */
import { useEffect, useState, useRef } from 'react'
import type { LoadedProjectBundle, PdfElement } from '../../engine/types'
import './ProjectEditor.css'

interface ProjectEditorProps {
  bundle: LoadedProjectBundle
  onUpdateBundle: (updatedBundle: LoadedProjectBundle) => void
  onReset: () => void
}

type TabType = 'index' | 'vars' | { type: 'component'; key: string }

export function ProjectEditor({ bundle, onUpdateBundle, onReset }: ProjectEditorProps) {
  const [activeTab, setActiveTab] = useState<TabType>('index')
  const [editorText, setEditorText] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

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
  };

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

  const componentKeys = Object.keys(bundle.components || {})

  return (
    <div className="project-editor">
      {/* Barre d'onglets de fichiers */}
      <div className="project-editor__tabs-bar">
        <button
          type="button"
          className={`project-editor__tab ${activeTab === 'index' ? 'project-editor__tab--active' : ''}`}
          onClick={() => setActiveTab('index')}
        >
          <span className="project-editor__tab-icon">📄</span>
          index.json
        </button>

        <button
          type="button"
          className={`project-editor__tab ${activeTab === 'vars' ? 'project-editor__tab--active' : ''}`}
          onClick={() => setActiveTab('vars')}
        >
          <span className="project-editor__tab-icon">🎛️</span>
          vars.json
        </button>

        {componentKeys.map((key) => {
          const isActive =
            typeof activeTab === 'object' && activeTab.type === 'component' && activeTab.key === key
          return (
            <button
              key={key}
              type="button"
              className={`project-editor__tab ${isActive ? 'project-editor__tab--active' : ''}`}
              onClick={() => setActiveTab({ type: 'component', key })}
            >
              <span className="project-editor__tab-icon">🧩</span>
              {key}
            </button>
          )
        })}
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

