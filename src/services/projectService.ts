/**
 * @file services/projectService.ts
 * @description Service de découverte des projets PDF, de chargement des bundles (index + vars + components)
 * et de résolution des URLs d'assets.
 */
import type {
  LoadedProjectBundle,
  DocumentDefinition,
  VarsMap,
  PdfElement,
} from '../engine/types'
import { normalizeComponentKey } from '../engine/componentResolver'

export interface ProjectInfo {
  id: string
  title: string
  description?: string
  author?: string
  version?: string
  hasVars: boolean
  components: string[]
}

/**
 * Récupère la liste des projets PDF disponibles dans public/pdf/
 */
export async function fetchProjectsList(): Promise<ProjectInfo[]> {
  try {
    // 1. Essai via l'API dev Vite
    const res = await fetch(`/api/projects?t=${Date.now()}`)
    if (res.ok) {
      return await res.json()
    }
  } catch {
    // Mode statique ou échec dev server
  }

  try {
    // 2. Repli sur le manifest statique généré
    const res = await fetch(`/pdf/projects.json?t=${Date.now()}`)
    if (res.ok) {
      return await res.json()
    }
  } catch (err) {
    console.error('[projectService] Impossible de récupérer la liste des projets:', err)
  }

  return []
}

/**
 * Recherche récursivement tous les composants référencés dans une liste d'éléments.
 */
function extractComponentSources(elements: unknown[]): string[] {
  const sources: string[] = []

  function traverse(item: unknown) {
    if (!item || typeof item !== 'object') return

    if (Array.isArray(item)) {
      item.forEach(traverse)
      return
    }

    const obj = item as Record<string, unknown>
    if (obj.type === 'component' && typeof obj.src === 'string') {
      sources.push(obj.src)
    }

    for (const val of Object.values(obj)) {
      traverse(val)
    }
  }

  traverse(elements)
  return Array.from(new Set(sources))
}

/**
 * Charge l'ensemble des fichiers d'un projet : index.json, vars.json et les sous-composants.
 */
export async function loadProjectBundle(
  projectId: string,
  revision = 0,
  knownComponents: string[] = [],
): Promise<LoadedProjectBundle> {
  const revQuery = `?rev=${revision}&_t=${Date.now()}`

  // 1. Charger index.json
  const indexUrl = `/pdf/${projectId}/index.json${revQuery}`
  const indexRes = await fetch(indexUrl)
  if (!indexRes.ok) {
    throw new Error(`Impossible de charger le fichier index.json du projet "${projectId}" (${indexRes.status} ${indexRes.statusText})`)
  }
  const index: DocumentDefinition = await indexRes.json()

  // 2. Charger vars.json
  let vars: VarsMap = {}
  try {
    const varsUrl = `/pdf/${projectId}/vars.json${revQuery}`
    const varsRes = await fetch(varsUrl)
    if (varsRes.ok) {
      vars = await varsRes.json()
    }
  } catch {
    // vars.json est facultatif
  }

  // 3. Détecter tous les composants nécessaires
  const referencedSources = extractComponentSources(index.pages || [])
  const allComponentKeys = new Set<string>()

  for (const c of knownComponents) {
    allComponentKeys.add(normalizeComponentKey(c))
  }
  for (const s of referencedSources) {
    allComponentKeys.add(normalizeComponentKey(s))
  }

  // 4. Charger récursivement tous les composants nécessaires (pages + sous-composants à toute profondeur)
  const components: Record<string, PdfElement> = {}
  const loadedKeys = new Set<string>()
  let pendingKeys = Array.from(allComponentKeys)

  while (pendingKeys.length > 0) {
    const nextKeys = new Set<string>()
    await Promise.all(
      pendingKeys.map(async (key) => {
        if (loadedKeys.has(key)) return
        loadedKeys.add(key)
        try {
          const compUrl = `/pdf/${projectId}/components/${key}${revQuery}`
          const compRes = await fetch(compUrl)
          if (compRes.ok) {
            const compJson = await compRes.json()
            components[key] = compJson

            // Trouver les sous-composants référencés
            const subSources = extractComponentSources([compJson])
            for (const subSrc of subSources) {
              const subKey = normalizeComponentKey(subSrc)
              if (!loadedKeys.has(subKey) && !components[subKey]) {
                nextKeys.add(subKey)
              }
            }
          }
        } catch (err) {
          console.warn(`[projectService] Erreur lors du chargement du composant ${key}:`, err)
        }
      }),
    )
    pendingKeys = Array.from(nextKeys)
  }

  return {
    id: projectId,
    index,
    vars,
    components,
  }
}

/**
 * Résout une URL d'asset relative au projet courant ou absolue.
 */
export function resolveAssetUrl(projectId: string, src: string): string {
  if (!src) return ''
  if (
    src.startsWith('http://') ||
    src.startsWith('https://') ||
    src.startsWith('data:') ||
    src.startsWith('blob:')
  ) {
    return src
  }
  if (src.startsWith('/')) {
    return src
  }
  return `/pdf/${projectId}/${src}`
}

