/**
 * @file engine/interpolator.ts
 * @description Moteur de substitution de variables pour les templates NoticeMaker.
 *
 * Résout les expressions {{ path.to.variable }} avec support de la notation pointée
 * et des filtres de valeur par défaut (ex: {{ client.name | default: 'Client standard' }}).
 */
import type { VarsMap } from './types'

const VAR_REGEX = /\{\{\s*([^}]+)\s*\}\}/g

/**
 * Récupère une valeur dans un objet à partir d'un chemin séparé par des points (ex: "user.profile.name").
 */
function getDeepValue(obj: VarsMap, path: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined

  const parts = path.trim().split('.')
  let current: unknown = obj

  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined
    }
    current = (current as Record<string, unknown>)[part]
  }

  return current
}

/**
 * Évalue une expression d'interpolation unique (avec support du pipe default: '...').
 */
function evaluateExpression(rawExpression: string, vars: VarsMap): unknown {
  const [keyPart, ...filterParts] = rawExpression.split('|').map((s) => s.trim())
  let value = getDeepValue(vars, keyPart)

  // Traiter les filtres si la valeur est absente ou vide
  for (const filter of filterParts) {
    if (filter.startsWith('default:')) {
      if (value === undefined || value === null || value === '') {
        const defaultRaw = filter.slice(8).trim()
        // Retirer les guillemets éventuels
        if (
          (defaultRaw.startsWith('"') && defaultRaw.endsWith('"')) ||
          (defaultRaw.startsWith("'") && defaultRaw.endsWith("'"))
        ) {
          value = defaultRaw.slice(1, -1)
        } else if (!isNaN(Number(defaultRaw)) && defaultRaw !== '') {
          value = Number(defaultRaw)
        } else if (/^[a-zA-Z_][\w.]*$/.test(defaultRaw)) {
          // Ex: {{ titleFontSize | default: typography.hero }}
          const fromVars = getDeepValue(vars, defaultRaw)
          value = fromVars !== undefined ? fromVars : defaultRaw
        } else {
          value = defaultRaw
        }
      }
    } else if (filter === 'upper' && typeof value === 'string') {
      value = value.toUpperCase()
    } else if (filter === 'lower' && typeof value === 'string') {
      value = value.toLowerCase()
    }
  }

  return value
}

/**
 * Interpole une chaîne de caractères avec un dictionnaire de variables.
 * Si la chaîne est exactement "{{ key }}" et que la valeur est non-chaîne (nombre, objet),
 * la valeur brute typée est retournée.
 */
export function interpolateString(template: string, vars: VarsMap): unknown {
  if (typeof template !== 'string' || !template.includes('{{')) {
    return template
  }

  // Cas spécial : la chaîne entière est un unique tag {{ ... }}
  const trimmed = template.trim()
  const singleMatch = trimmed.match(/^\{\{\s*([^}]+)\s*\}\}$/)
  if (singleMatch) {
    const evaluated = evaluateExpression(singleMatch[1], vars)
    return evaluated !== undefined ? evaluated : ''
  }

  // Remplacement de tous les tags dans la chaîne
  return template.replace(VAR_REGEX, (_match, expr: string) => {
    const val = evaluateExpression(expr, vars)
    return val !== undefined && val !== null ? String(val) : ''
  })
}

/**
 * Interpole récursivement toute structure de données (objet, tableau, chaîne).
 */
export function interpolateDeep<T>(target: T, vars: VarsMap): T {
  if (target === null || target === undefined) return target

  if (typeof target === 'string') {
    return interpolateString(target, vars) as unknown as T
  }

  if (Array.isArray(target)) {
    return target.map((item) => interpolateDeep(item, vars)) as unknown as T
  }

  if (typeof target === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(target)) {
      result[key] = interpolateDeep(value, vars)
    }
    return result as T
  }

  return target
}

