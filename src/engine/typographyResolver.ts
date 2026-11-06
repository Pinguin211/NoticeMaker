/**
 * @file engine/typographyResolver.ts
 * @description Calcule une échelle typographique à partir d'une taille de base et de facteurs.
 *
 * Exemple de config (vars.json) :
 * {
 *   "typography": {
 *     "base": 8,
 *     "scale": { "caption": 0.8, "small": 0.95, "body": 1, "subtitle": 1.3, "title": 1.5, "hero": 2 }
 *   }
 * }
 *
 * Résultat exposé :
 * - typography.body / typography.title / … (nombres)
 * - typography.sizes (Record pour theme.fontSize / $theme.fontSize.body)
 */
import type { VarsMap } from './types'

export interface TypographyScaleConfig {
  /** Taille de référence (pt React-PDF). */
  base?: number
  /** Facteurs relatifs à `base` (title = base * 2, etc.). */
  scale?: Record<string, number>
  /** Tailles absolues optionnelles (écrasent le calcul pour une clé). */
  sizes?: Record<string, number>
}

export interface ResolvedTypography extends Record<string, unknown> {
  base: number
  scale: Record<string, number>
  sizes: Record<string, number>
}

const DEFAULT_BASE = 8

const DEFAULT_SCALE: Record<string, number> = {
  caption: 0.8,
  small: 0.95,
  body: 1,
  subtitle: 1.3,
  title: 1.5,
  hero: 2,
}

function roundSize(n: number): number {
  return Math.round(n * 10) / 10
}

/**
 * Dérive les tailles nommées à partir de `base` × facteurs de `scale`.
 */
export function resolveTypography(config?: TypographyScaleConfig | null): ResolvedTypography {
  const baseRaw = config?.base
  const base =
    typeof baseRaw === 'number' && !Number.isNaN(baseRaw) && baseRaw > 0
      ? baseRaw
      : DEFAULT_BASE

  const scale: Record<string, number> = {
    ...DEFAULT_SCALE,
    ...(config?.scale && typeof config.scale === 'object' ? config.scale : {}),
  }

  const sizes: Record<string, number> = {}
  for (const [name, factor] of Object.entries(scale)) {
    const f = Number(factor)
    if (!Number.isNaN(f) && f > 0) {
      sizes[name] = roundSize(base * f)
    }
  }

  // Tailles absolues explicites (prioritaires)
  if (config?.sizes && typeof config.sizes === 'object') {
    for (const [name, absolute] of Object.entries(config.sizes)) {
      const n = Number(absolute)
      if (!Number.isNaN(n) && n > 0) {
        sizes[name] = roundSize(n)
      }
    }
  }

  // Garantir au moins body = base
  if (sizes.body === undefined) {
    sizes.body = roundSize(base)
  }

  return {
    base: roundSize(base),
    scale,
    sizes,
    // Accès plat : {{ typography.body }}, {{ typography.title }}
    ...sizes,
  }
}

/**
 * Fusionne la typo résolue dans les vars + theme.fontSize.
 */
export function applyTypographyToVarsAndTheme(
  vars: VarsMap,
  theme: Record<string, unknown>,
): { vars: VarsMap; theme: Record<string, unknown> } {
  const fromVars =
    vars.typography && typeof vars.typography === 'object'
      ? (vars.typography as TypographyScaleConfig)
      : undefined
  const fromTheme =
    theme.typography && typeof theme.typography === 'object'
      ? (theme.typography as TypographyScaleConfig)
      : undefined

  const resolved = resolveTypography({
    base: fromVars?.base ?? fromTheme?.base,
    scale: { ...(fromTheme?.scale || {}), ...(fromVars?.scale || {}) },
    sizes: { ...(fromTheme?.sizes || {}), ...(fromVars?.sizes || {}) },
  })

  return {
    vars: {
      ...vars,
      typography: resolved,
    },
    theme: {
      ...theme,
      fontSize: {
        ...resolved.sizes,
      },
      typography: resolved,
    },
  }
}
