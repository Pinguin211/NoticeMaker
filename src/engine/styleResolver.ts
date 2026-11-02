/**
 * @file engine/styleResolver.ts
 * @description Résolution des variables de thèmes et des styles déclaratifs pour @react-pdf/renderer.
 *
 * Supporte :
 * - Les tokens de thème : $theme.primary, $theme.secondary, etc.
 * - Les dimensions dynamiques (ex: "14px" -> 14, "12" -> 12).
 * - Les objets de styles complets injectés via des variables.
 * - Les tableaux de styles combinés [baseStyle, { color: '...' }].
 */
import type { StyleObject, ThemeDefinition } from './types'

const THEME_TOKEN_REGEX = /^\$theme\.([a-zA-Z0-9_.]+)$/

// Propriétés devant être converties en nombre si reçues sous forme de chaîne ("14px", "14")
const NUMERIC_PROPERTIES = new Set([
  'fontSize',
  'lineHeight',
  'letterSpacing',
  'padding',
  'paddingTop',
  'paddingBottom',
  'paddingLeft',
  'paddingRight',
  'paddingHorizontal',
  'paddingVertical',
  'margin',
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'marginHorizontal',
  'marginVertical',
  'width',
  'height',
  'minWidth',
  'maxWidth',
  'minHeight',
  'maxHeight',
  'borderWidth',
  'borderTopWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderRightWidth',
  'borderRadius',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
  'flex',
  'flexGrow',
  'flexShrink',
  'flexBasis',
  'top',
  'bottom',
  'left',
  'right',
  'gap',
  'rowGap',
  'columnGap',
  'opacity',
])

/**
 * Résout une valeur qui fait référence à un token de thème (ex: "$theme.primary", "$theme.colors.border").
 */
export function resolveThemeToken(value: unknown, theme?: ThemeDefinition): unknown {
  if (typeof value !== 'string') return value

  const match = value.match(THEME_TOKEN_REGEX)
  if (!match || !theme) return value

  const tokenPath = match[1]
  const parts = tokenPath.split('.')

  // Cas abrégé : $theme.primary -> regarde dans theme.colors.primary en priorité
  if (parts.length === 1 && theme.colors && parts[0] in theme.colors) {
    return theme.colors[parts[0]]
  }

  // Résolution générique
  let current: unknown = theme
  for (const part of parts) {
    if (!current || typeof current !== 'object') return value
    current = (current as Record<string, unknown>)[part]
  }

  return current !== undefined ? current : value
}

/**
 * Normalise une valeur de style (conversion des chaînes "14px", "16" en nombres pour les propriétés numériques).
 */
function normalizeStyleValue(key: string, value: unknown, theme?: ThemeDefinition): unknown {
  const val = resolveThemeToken(value, theme)

  if (typeof val === 'string' && NUMERIC_PROPERTIES.has(key)) {
    const trimmed = val.trim()
    // Si c'est un pourcentage (ex: "50%"), conserver comme chaîne pour React-PDF
    if (trimmed.endsWith('%')) {
      return trimmed
    }
    // Si c'est un format avec suffixe "px" (ex: "14px")
    if (trimmed.endsWith('px')) {
      const parsed = Number.parseFloat(trimmed.slice(0, -2))
      if (!Number.isNaN(parsed)) return parsed
    }
    // Si c'est un nombre sous forme de chaîne (ex: "14")
    const parsed = Number(trimmed)
    if (!Number.isNaN(parsed)) {
      return parsed
    }
  }

  if (key === 'fontWeight') {
    if (val === 'bold' || val === 700 || val === '700') return 'bold'
    if (val === 'normal' || val === 400 || val === '400') return 'normal'
    return val
  }

  if (key === 'fontStyle') {
    return val === 'italic' ? 'italic' : 'normal'
  }

  return val
}

/**
 * Transforme un objet (ou tableau) de styles déclaratif en un objet StyleSheet compatible @react-pdf/renderer.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function resolveStyles(style?: StyleObject | StyleObject[] | any, theme?: ThemeDefinition): any {
  if (!style) return {}

  // Support des tableaux de styles [baseStyle, overrideStyle]
  if (Array.isArray(style)) {
    return style.reduce((acc, s) => ({ ...acc, ...resolveStyles(s, theme) }), {})
  }

  if (typeof style !== 'object') return {}

  const resolved: Record<string, unknown> = {}

  for (const [key, rawValue] of Object.entries(style)) {
    if (rawValue === undefined || rawValue === null || rawValue === '') continue
    const normalized = normalizeStyleValue(key, rawValue, theme)
    if (normalized !== undefined) {
      resolved[key] = normalized
    }
  }

  return resolved
}
