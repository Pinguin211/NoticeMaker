/**
 * @file engine/JsonPdfDocument.tsx
 * @description Composant React-PDF maître convertissant le bundle de projet en arbre @react-pdf/renderer.
 */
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
} from './types'
import { interpolateDeep } from './interpolator'
import { resolveStyles, resolveThemeToken } from './styleResolver'
import { resolvePageElements } from './componentResolver'
import { renderPrimitiveElement, type RenderContext } from './primitivesRenderer'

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

  return (
    <View style={containerStyle} fixed>
      {hf.element ? (
        renderPrimitiveElement(hf.element, ctx, `${type}-custom`)
      ) : (
        <Text
          style={{
            fontSize: 8,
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

  // Interpolation des métadonnées du document avec les variables globales
  const meta = index.meta ? interpolateDeep(index.meta, vars) : {}

  // Fusion du thème d'index.json avec un éventuel thème personnalisé dans vars.json
  const varsTheme = (vars.theme && typeof vars.theme === 'object' ? vars.theme : {}) as Record<string, unknown>
  const rawTheme = {
    colors: {
      ...(index.theme?.colors || {}),
      ...((varsTheme.colors as Record<string, string>) || {}),
    },
    fonts: {
      ...(index.theme?.fonts || {}),
      ...((varsTheme.fonts as Record<string, string>) || {}),
    },
  }
  const theme = interpolateDeep(rawTheme, vars)

  const renderContext: RenderContext = {
    theme,
    projectId,
    resolveAssetUrl,
  }

  return (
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
        const interpolatedPage = interpolateDeep(pageDef, vars)

        // Résoudre tous les composants ($import / component / slot) pour obtenir les primitives atomiques
        const resolvedElements = resolvePageElements(
          interpolatedPage.elements || [],
          components,
          vars,
        )

        // Configuration des dimensions et paddings de page
        const padding = interpolatedPage.padding !== undefined ? interpolatedPage.padding : 40
        const pageStyle = resolveStyles(interpolatedPage.style, theme)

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
              fontSize: 10,
              color: (resolveThemeToken('$theme.text', theme) as string) || '#1e293b',
              backgroundColor: '#ffffff',
              ...pageStyle,
            }}
          >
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
  )
}
