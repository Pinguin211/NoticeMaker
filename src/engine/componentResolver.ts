/**
 * @file engine/componentResolver.ts
 * @description Résolution récursive des imports de composants et des slots dans l'AST.
 */
import type { PdfElement, VarsMap } from './types'
import { interpolateDeep } from './interpolator'

const MAX_RECURSION_DEPTH = 25

export interface ComponentResolutionContext {
  components: Record<string, PdfElement>
  vars: VarsMap
  depth?: number
  callerChildren?: PdfElement[]
}

/**
 * Normalise le chemin d'un composant pour la recherche dans le dictionnaire
 * (ex: "components/alert.json", "components/alert", "alert.json", "alert" -> "alert.json").
 */
export function normalizeComponentKey(src: string): string {
  let cleaned = src.replace(/\\/g, '/').trim()
  if (cleaned.startsWith('components/')) {
    cleaned = cleaned.slice('components/'.length)
  }
  if (!cleaned.endsWith('.json')) {
    cleaned += '.json'
  }
  return cleaned
}

/**
 * Résout récursivement un élément et ses enfants en injectant les composants et en traitant les slots.
 */
export function resolveElementTree(
  element: PdfElement,
  context: ComponentResolutionContext,
): PdfElement[] {
  const currentDepth = context.depth || 0
  if (currentDepth > MAX_RECURSION_DEPTH) {
    console.warn(`[componentResolver] Profondeur de récursion maximale atteinte pour l'élément`, element)
    return []
  }

  // 1. Cas du SLOT : remplacer par les enfants transmis par l'appelant
  if (element.type === 'slot') {
    if (context.callerChildren && context.callerChildren.length > 0) {
      return context.callerChildren.flatMap((child) =>
        resolveElementTree(child, {
          ...context,
          depth: currentDepth + 1,
        }),
      )
    }
    // Utiliser le contenu de repli s'il existe
    if (element.fallback && element.fallback.length > 0) {
      return element.fallback.flatMap((child) =>
        resolveElementTree(child, {
          ...context,
          depth: currentDepth + 1,
        }),
      )
    }
    return []
  }

  // 2. Cas du COMPONENT : charger le template, fusionner les variables, résoudre récursivement
  if (element.type === 'component') {
    const compKey = normalizeComponentKey(element.src)
    let componentDef = context.components[compKey]

    // Fallback tolérant si le composant est dans un sous-dossier ou référencé par son nom court
    if (!componentDef) {
      const baseKey = compKey.split('/').pop() || compKey
      const matchEntry = Object.entries(context.components).find(
        ([k]) => k === baseKey || k.endsWith('/' + baseKey),
      )
      if (matchEntry) {
        componentDef = matchEntry[1]
      }
    }

    if (!componentDef) {
      console.warn(`[componentResolver] Composant introuvable : ${element.src} (clé normalisée : ${compKey})`)
      return []
    }

    // Fusion des variables : globales < composant appelant
    const mergedVars: VarsMap = {
      ...context.vars,
      ...(element.vars || {}),
    }

    // Cloner et interpoler les variables dans la définition du composant
    const interpolatedDef = interpolateDeep(JSON.parse(JSON.stringify(componentDef)), mergedVars) as PdfElement

    if (element.break !== undefined) interpolatedDef.break = element.break
    if (element.wrap !== undefined) interpolatedDef.wrap = element.wrap
    if (element.minPresenceAhead !== undefined) interpolatedDef.minPresenceAhead = element.minPresenceAhead

    // Par défaut, empêcher qu'un conteneur de composant soit coupé par un saut de page (insécabilité par défaut)
    // Sauf si wrap: true est explicitement spécifié par l'appelant ou dans le template du composant.
    // Ne jamais appliquer wrap: false par défaut sur du Text (pour préserver le retour à la ligne multi-ligne)
    if (interpolatedDef.type !== 'text' && interpolatedDef.wrap === undefined) {
      interpolatedDef.wrap = false
    }

    // Résoudre le composant en lui passant les enfants comme callerChildren
    return resolveElementTree(interpolatedDef, {
      ...context,
      vars: mergedVars,
      depth: currentDepth + 1,
      callerChildren: element.children || [],
    })
  }

  // 3. Cas des éléments atomiques avec enfants (view, row, column, etc.)
  const resolvedElement = { ...element }

  if ('children' in resolvedElement && Array.isArray(resolvedElement.children)) {
    resolvedElement.children = (resolvedElement.children as PdfElement[]).flatMap((child) =>
      resolveElementTree(child, {
        ...context,
        depth: currentDepth + 1,
      }),
    )
  }

  return [resolvedElement]
}

/**
 * Déploie tous les composants et slots pour une liste d'éléments d'une page.
 */
export function resolvePageElements(
  elements: PdfElement[],
  components: Record<string, PdfElement>,
  vars: VarsMap,
): PdfElement[] {
  const context: ComponentResolutionContext = {
    components,
    vars,
    depth: 0,
  }

  return elements.flatMap((el) => resolveElementTree(el, context))
}

