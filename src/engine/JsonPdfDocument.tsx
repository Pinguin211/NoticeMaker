/**
 * @file engine/JsonPdfDocument.tsx
 * @description Composant React-PDF maître convertissant le bundle de projet en arbre @react-pdf/renderer.
 */
import { useMemo } from 'react'
import {
  Document,
  Page,
  View,
  Text,
} from '../shims/react-pdf'
import type {
  LoadedProjectBundle,
  HeaderFooterDefinition,
  PageDefinition,
  ThemeDefinition,
} from './types'
import { interpolateDeep } from './interpolator'
import { resolveStyles, resolveThemeToken } from './styleResolver'
import { resolvePageElements } from './componentResolver'
import { renderPrimitiveElement, type RenderContext } from './primitivesRenderer'
import {
  PageRefContext,
  createPageRefRegistry,
  getPageBookmarkTitle,
} from './pageRefRegistry'
import { applyTypographyToVarsAndTheme } from './typographyResolver'

interface JsonPdfDocumentProps {
  bundle: LoadedProjectBundle
  resolveAssetUrl: (projectId: string, src: string) => string
}

/**
 * Rendu d'un Header ou Footer paginé (avec support de {pageNumber} et {totalPages}).
 */
function renderHeaderFooter(
  hf: HeaderFooterDefinition | undefined,
  type: 'header' | 'footer',
  ctx: RenderContext,
) {
  if (!hf || hf.show === false) return null

  const customStyle = resolveStyles(hf.style, ctx.theme)
  const isHeader = type === 'header'

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const containerStyle: any = {
    position: 'absolute',
    left: 40,
    right: 40,
    ...(isHeader ? { top: 20 } : { bottom: 20 }),
    flexDirection: 'row',
    justifyContent:
      hf.align === 'center'
        ? 'center'
        : hf.align === 'right'
          ? 'flex-end'
          : hf.align === 'space-between'
            ? 'space-between'
            : 'flex-start',
    alignItems: 'center',
    ...customStyle,
  }

  const defaultTextColor = (resolveThemeToken('$theme.muted', ctx.theme) as string) || '#94a3b8'
  const footerFontSize =
    (resolveThemeToken('$theme.fontSize.small', ctx.theme) as number) ||
    (resolveThemeToken('$theme.fontSize.body', ctx.theme) as number) ||
    8

  return (
    <View style={containerStyle} fixed>
      {hf.element ? (
        renderPrimitiveElement(hf.element, ctx, `${type}-custom`)
      ) : (
        <Text
          style={{
            fontSize: footerFontSize,
            color: defaultTextColor,
          }}
          render={({ pageNumber, totalPages }) => {
            if (hf.format) {
              return hf.format
                .replace(/\{pageNumber\}/g, String(pageNumber))
                .replace(/\{totalPages\}/g, String(totalPages))
            }
            if (hf.text) {
              return hf.text
            }
            return `Page ${pageNumber} / ${totalPages}`
          }}
        />
      )}
    </View>
  )
}

/**
 * Composant Document React-PDF racine.
 */
export function JsonPdfDocument({ bundle, resolveAssetUrl }: JsonPdfDocumentProps) {
  const { index, vars, components, id: projectId } = bundle

  // Registre partagé sur les 2 passes de layout (ancres → numéros page-ref)
  const pageRefRegistry = useMemo(() => createPageRefRegistry(), [projectId])

  // Theme + typography dérivée (base × scale) injectés dans vars et theme.fontSize
  const { resolvedVars, theme } = useMemo(() => {
    const varsTheme =
      vars.theme && typeof vars.theme === 'object' ? (vars.theme as Record<string, unknown>) : {}
    const rawTheme: Record<string, unknown> = {
      colors: {
        ...(index.theme?.colors || {}),
        ...((varsTheme.colors as Record<string, string>) || {}),
      },
      fonts: {
        ...(index.theme?.fonts || {}),
        ...((varsTheme.fonts as Record<string, string>) || {}),
      },
      typography: {
        ...((index.theme?.typography as Record<string, unknown>) || {}),
        ...((varsTheme.typography as Record<string, unknown>) || {}),
        ...((vars.typography as Record<string, unknown>) || {}),
      },
    }
    const applied = applyTypographyToVarsAndTheme(vars, rawTheme)
    return {
      resolvedVars: applied.vars,
      theme: interpolateDeep(applied.theme, applied.vars) as ThemeDefinition,
    }
  }, [index.theme, vars])

  // Interpolation des métadonnées du document avec les variables (typo incluse)
  const meta = index.meta ? interpolateDeep(index.meta, resolvedVars) : {}

  const pageFontSize =
    (resolveThemeToken('$theme.fontSize.body', theme) as number) ||
    (typeof (resolvedVars.typography as { body?: number } | undefined)?.body === 'number'
      ? (resolvedVars.typography as { body: number }).body
      : 10)

  const renderContext: RenderContext = {
    theme,
    projectId,
    resolveAssetUrl,
    pageRefRegistry,
  }

  return (
    <PageRefContext.Provider value={pageRefRegistry}>
      <Document
        title={meta.title || projectId}
        author={meta.author || 'NoticeMaker'}
        subject={meta.subject}
        keywords={Array.isArray(meta.keywords) ? meta.keywords.join(', ') : meta.keywords}
        creator="NoticeMaker Engine"
        producer="NoticeMaker React-PDF Engine"
      >
        {index.pages.map((pageDef: PageDefinition, pageIndex: number) => {
          // Cloner et interpoler les variables dans la structure de page
          const interpolatedPage = interpolateDeep(pageDef, resolvedVars)

          // Résoudre tous les composants ($import / component / slot) pour obtenir les primitives atomiques
          const resolvedElements = resolvePageElements(
            interpolatedPage.elements || [],
            components,
            resolvedVars,
          )

          // Configuration des dimensions et paddings de page
          const padding = interpolatedPage.padding !== undefined ? interpolatedPage.padding : 40
          const pageStyle = resolveStyles(interpolatedPage.style, theme)
          const bookmarkTitle = getPageBookmarkTitle(interpolatedPage.id)
          const pageBookmark = bookmarkTitle
            ? { title: bookmarkTitle, fit: true as const }
            : undefined

          return (
            <Page
              key={interpolatedPage.id || `page-${pageIndex + 1}`}
              size={interpolatedPage.size || 'A4'}
              orientation={interpolatedPage.orientation || 'portrait'}
              style={{
                padding,
                paddingTop: interpolatedPage.paddingTop ?? (interpolatedPage.header ? 50 : padding),
                paddingBottom: interpolatedPage.paddingBottom ?? (interpolatedPage.footer ? 50 : padding),
                paddingLeft: interpolatedPage.paddingLeft ?? padding,
                paddingRight: interpolatedPage.paddingRight ?? padding,
                fontFamily: theme?.fonts?.base || 'Helvetica',
                fontSize: pageFontSize,
                color: (resolveThemeToken('$theme.text', theme) as string) || '#1e293b',
                backgroundColor: '#ffffff',
                ...pageStyle,
              }}
              {...(pageBookmark ? { bookmark: pageBookmark } : {})}
            >
              {/* Marqueur destination invisible : ancre + enregistrement du n° de page */}
              {interpolatedPage.id ? (
                <Text
                  id={interpolatedPage.id}
                  wrap={false}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: 0,
                    height: 0,
                    opacity: 0,
                    fontSize: 1,
                  }}
                  render={({ pageNumber }) => {
                    pageRefRegistry.register(interpolatedPage.id as string, pageNumber)
                    return ''
                  }}
                />
              ) : null}

              {/* Header paginé */}
              {renderHeaderFooter(interpolatedPage.header, 'header', renderContext)}

              {/* Éléments de la page */}
              {resolvedElements.map((el, elIndex) =>
                renderPrimitiveElement(el, renderContext, `el-${pageIndex}-${elIndex}`),
              )}

              {/* Footer paginé */}
              {renderHeaderFooter(interpolatedPage.footer, 'footer', renderContext)}
            </Page>
          )
        })}
      </Document>
    </PageRefContext.Provider>
  )
}
