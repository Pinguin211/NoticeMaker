/**
 * @file engine/primitivesRenderer.tsx
 * @description Moteur de rendu JSX des primitives atomiques pour @react-pdf/renderer.
 */
import React from 'react'
import {
  View,
  Text,
  Link,
  Image,
} from '../shims/react-pdf'
import type {
  PdfElement,
  ThemeDefinition,
  ViewElement,
  RowElement,
  ColumnElement,
  SpacerElement,
  DividerElement,
  TextElement,
  LinkElement,
  PageRefElement,
  ImageElement,
  TableElement,
  TextSegment,
} from './types'
import { resolveStyles, resolveThemeToken } from './styleResolver'
import type { PageRefRegistry } from './pageRefRegistry'

export interface RenderContext {
  theme?: ThemeDefinition
  projectId: string
  resolveAssetUrl: (projectId: string, src: string) => string
  parentWrap?: boolean
  pageRefRegistry?: PageRefRegistry | null
}

/** Normalise une ancre interne (#id) si le # est oublié. */
function normalizeLinkHref(href: string): string {
  if (!href) return href
  if (
    href.startsWith('#') ||
    href.startsWith('http://') ||
    href.startsWith('https://') ||
    href.startsWith('mailto:') ||
    href.startsWith('tel:')
  ) {
    return href
  }
  // Id de page interne sans # → ancre PDF
  if (/^[a-zA-Z][\w-]*$/.test(href)) {
    return `#${href}`
  }
  return href
}

/**
 * Détermine si un élément peut être découpé sur un saut de page.
 * Si le conteneur parent est insécable (`parentWrap === false`), l'enfant est automatiquement insécable.
 */
export function shouldElementWrap(
  el: { wrap?: boolean | string },
  parentWrap?: boolean,
): boolean {
  if (parentWrap === false) return false
  if (el.wrap === false || el.wrap === 'false') return false
  return true
}

/**
 * Construit les props de pagination pour @react-pdf/renderer.
 * IMPORTANT : Dans @react-pdf/layout, les vérifications sont faites avec `'fixed' in child.props`
 * et `'minPresenceAhead' in node.props`. Si la clé est présente même avec la valeur `undefined`,
 * @react-pdf considère que l'élément est 'fixed' et refuse catégoriquement tout saut de page !
 * Il ne faut donc injecter ces propriétés QUE si elles sont explicitement définies.
 */
export function getPaginationProps(
  el: {
    wrap?: boolean | string
    break?: boolean
    fixed?: boolean
    minPresenceAhead?: number | string
  },
  parentWrap?: boolean,
): {
  wrap: boolean
  break?: boolean
  fixed?: boolean
  minPresenceAhead?: number
} {
  const isWrap = shouldElementWrap(el, parentWrap)
  const props: {
    wrap: boolean
    break?: boolean
    fixed?: boolean
    minPresenceAhead?: number
  } = {
    wrap: isWrap,
  }

  if (el.break === true) {
    props.break = true
  }
  if (el.fixed === true) {
    props.fixed = true
  }
  const minPres = typeof el.minPresenceAhead === 'string' && !isNaN(Number(el.minPresenceAhead))
    ? Number(el.minPresenceAhead)
    : el.minPresenceAhead
  if (typeof minPres === 'number' && !isNaN(minPres) && minPres > 0) {
    props.minPresenceAhead = minPres
  }

  return props
}

/**
 * Rendu d'un segment de texte enrichi ou brut.
 */
function renderTextSegment(
  seg: TextSegment | string,
  index: number,
  theme?: ThemeDefinition,
): React.ReactNode {
  if (typeof seg === 'string') {
    return <React.Fragment key={index}>{seg}</React.Fragment>
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const segmentStyle: any = resolveStyles(seg.style, theme)

  if (seg.bold) segmentStyle.fontWeight = 'bold'
  if (seg.italic) segmentStyle.fontStyle = 'italic'
  if (seg.color) segmentStyle.color = resolveThemeToken(seg.color, theme)
  if (seg.fontSize) segmentStyle.fontSize = seg.fontSize

  if (seg.link) {
    return (
      <Link key={index} src={seg.link} style={segmentStyle}>
        {seg.text}
      </Link>
    )
  }

  return (
    <Text key={index} style={segmentStyle}>
      {seg.text}
    </Text>
  )
}

/**
 * Rendu d'un élément Text.
 */
function renderTextElement(el: TextElement, ctx: RenderContext, key: string | number) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const style: any = resolveStyles(el.style, ctx.theme)

  let content: React.ReactNode = null

  if (el.text !== undefined && el.text !== null) {
    content = el.text
  } else if (el.segments && el.segments.length > 0) {
    content = el.segments.map((seg, i) => renderTextSegment(seg, i, ctx.theme))
  } else if (el.children && el.children.length > 0) {
    content = el.children.map((child, i) => {
      if (typeof child === 'string') return child
      if ('type' in child && child.type === 'text') {
        return renderTextElement(child, ctx, i)
      }
      return renderTextSegment(child as TextSegment, i, ctx.theme)
    })
  }

  // Sur un élément Text, wrap={false} dans React-PDF désactive le retour à la ligne multi-ligne (nowrap).
  // Ne jamais propager parentWrap === false sur du Text : le conteneur View parent gère déjà l'insécabilité de pagination.
  const textProps: { wrap?: boolean; break?: boolean } = {}
  if (el.wrap === false || (el.wrap as unknown) === 'false') {
    textProps.wrap = false
  } else if (el.wrap === true || (el.wrap as unknown) === 'true') {
    textProps.wrap = true
  }
  if (el.break === true) {
    textProps.break = true
  }

  return (
    <Text
      key={key}
      id={el.id}
      style={style}
      {...textProps}
    >
      {content}
    </Text>
  )
}

/**
 * Rendu d'un élément Table déclaratif.
 */
function renderTableElement(el: TableElement, ctx: RenderContext, key: string | number) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const containerStyle: any = resolveStyles(el.style, ctx.theme)
  const bordered = el.bordered !== false
  const striped = el.striped !== false
  const borderColor = (resolveThemeToken('$theme.border', ctx.theme) as string) || '#e2e8f0'
  const surfaceColor = (resolveThemeToken('$theme.surface', ctx.theme) as string) || '#f8fafc'

  const columns = el.columns || []
  const rows = el.rows || []
  const defaultColWidth = `${100 / Math.max(1, columns.length)}%`

  const paginationProps = getPaginationProps(el, ctx.parentWrap)
  const childCtx = paginationProps.wrap ? ctx : { ...ctx, parentWrap: false }

  return (
    <View
      key={key}
      style={{
        width: '100%',
        marginVertical: 10,
        borderWidth: bordered ? 1 : 0,
        borderColor: borderColor,
        borderRadius: 4,
        overflow: 'hidden',
        ...containerStyle,
      }}
      {...paginationProps}
    >
      {/* En-tête du tableau */}
      {columns.length > 0 && (
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: surfaceColor,
            borderBottomWidth: bordered ? 1 : 0,
            borderBottomColor: borderColor,
            paddingVertical: 6,
            paddingHorizontal: 8,
            ...resolveStyles(el.headerStyle, ctx.theme),
          }}
        >
          {columns.map((col, cIdx) => (
            <View
              key={cIdx}
              style={{
                width: col.width || defaultColWidth,
                paddingRight: 6,
              }}
            >
              <Text
                style={{
                  fontSize: 9,
                  fontWeight: 'bold',
                  textAlign: col.align || 'left',
                  color: (resolveThemeToken('$theme.text', ctx.theme) as string) || '#1e293b',
                }}
              >
                {col.label}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Lignes du tableau */}
      {rows.map((row, rIdx) => {
        const isEven = rIdx % 2 === 1
        const rowBg = striped && isEven ? surfaceColor : '#ffffff'

        return (
          <View
            key={rIdx}
            wrap={false}
            style={{
              flexDirection: 'row',
              backgroundColor: rowBg,
              borderBottomWidth: bordered && rIdx < rows.length - 1 ? 1 : 0,
              borderBottomColor: borderColor,
              paddingVertical: 6,
              paddingHorizontal: 8,
              alignItems: 'center',
            }}
          >
            {columns.map((col, cIdx) => {
              let cellValue: unknown = ''
              if (Array.isArray(row)) {
                cellValue = row[cIdx]
              } else if (typeof row === 'object' && row !== null) {
                cellValue = (row as Record<string, unknown>)[col.key]
              }

              return (
                <View
                  key={cIdx}
                  style={{
                    width: col.width || defaultColWidth,
                    paddingRight: 6,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 8.5,
                      color: (resolveThemeToken('$theme.text', ctx.theme) as string) || '#334155',
                      textAlign: col.align || 'left',
                      ...resolveStyles(el.cellStyle, ctx.theme),
                    }}
                  >
                    {cellValue !== undefined && cellValue !== null ? String(cellValue) : ''}
                  </Text>
                </View>
              )
            })}
          </View>
        )
      })}

      {el.children && el.children.map((child, i) => renderPrimitiveElement(child, childCtx, i))}
    </View>
  )
}

/**
 * Fonction maîtresse de rendu des primitives atomiques.
 */
export function renderPrimitiveElement(
  element: PdfElement,
  ctx: RenderContext,
  key: string | number,
): React.ReactNode {
  switch (element.type) {
    case 'view': {
      const el = element as ViewElement
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const style: any = resolveStyles(el.style, ctx.theme)
      const paginationProps = getPaginationProps(el, ctx.parentWrap)
      const childCtx = paginationProps.wrap ? ctx : { ...ctx, parentWrap: false }

      return (
        <View
          key={key}
          id={el.id}
          style={style}
          {...paginationProps}
        >
          {el.children && el.children.map((child, i) => renderPrimitiveElement(child, childCtx, i))}
        </View>
      )
    }

    case 'row': {
      const el = element as RowElement
      const style = resolveStyles(el.style, ctx.theme)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rowStyle: any = {
        flexDirection: 'row',
        ...style,
      }
      if (el.align) rowStyle.alignItems = el.align
      if (el.justify) rowStyle.justifyContent = el.justify

      const count = el.children?.length || 0
      const paginationProps = getPaginationProps(el, ctx.parentWrap)
      const childCtx = paginationProps.wrap ? ctx : { ...ctx, parentWrap: false }

      return (
        <View
          key={key}
          style={rowStyle}
          {...paginationProps}
        >
          {el.children &&
            el.children.map((child, i) => {
              const childNode = renderPrimitiveElement(child, childCtx, i)
              if (el.gap && i < count - 1) {
                return (
                  <React.Fragment key={i}>
                    {childNode}
                    <View style={{ width: el.gap }} />
                  </React.Fragment>
                )
              }
              return childNode
            })}
        </View>
      )
    }

    case 'column': {
      const el = element as ColumnElement
      const style = resolveStyles(el.style, ctx.theme)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const colStyle: any = {
        flexDirection: 'column',
        ...style,
      }
      if (el.align) colStyle.alignItems = el.align
      if (el.justify) colStyle.justifyContent = el.justify

      const count = el.children?.length || 0
      const paginationProps = getPaginationProps(el, ctx.parentWrap)
      const childCtx = paginationProps.wrap ? ctx : { ...ctx, parentWrap: false }

      return (
        <View
          key={key}
          style={colStyle}
          {...paginationProps}
        >
          {el.children &&
            el.children.map((child, i) => {
              const childNode = renderPrimitiveElement(child, childCtx, i)
              if (el.gap && i < count - 1) {
                return (
                  <React.Fragment key={i}>
                    {childNode}
                    <View style={{ height: el.gap }} />
                  </React.Fragment>
                )
              }
              return childNode
            })}
        </View>
      )
    }

    case 'spacer': {
      const el = element as SpacerElement
      const style = resolveStyles(el.style, ctx.theme)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const spacerStyle: any = { ...style }
      if (el.height !== undefined) {
        spacerStyle.height = typeof el.height === 'string' && !el.height.endsWith('%') && !isNaN(Number(el.height)) ? Number(el.height) : el.height
      }
      if (el.width !== undefined) {
        spacerStyle.width = typeof el.width === 'string' && !el.width.endsWith('%') && !isNaN(Number(el.width)) ? Number(el.width) : el.width
      }
      if (el.flex !== undefined) spacerStyle.flex = el.flex

      return <View key={key} style={spacerStyle} />
    }

    case 'divider': {
      const el = element as DividerElement
      const style = resolveStyles(el.style, ctx.theme)
      const color = el.color
        ? (resolveThemeToken(el.color, ctx.theme) as string)
        : (resolveThemeToken('$theme.border', ctx.theme) as string) || '#e2e8f0'

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dividerStyle: any = {
        width: '100%',
        borderBottomWidth: el.thickness || 1,
        borderBottomColor: color,
        borderBottomStyle: el.styleType || 'solid',
        marginVertical: el.marginVertical !== undefined ? el.marginVertical : 8,
        ...style,
      }

      return <View key={key} style={dividerStyle} />
    }

    case 'text':
      return renderTextElement(element as TextElement, ctx, key)

    case 'link': {
      const el = element as LinkElement
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const style: any = resolveStyles(el.style, ctx.theme)
      return (
        <Link key={key} id={el.id} src={normalizeLinkHref(el.href)} style={style}>
          {el.text ||
            (el.children &&
              el.children.map((child, i) => {
                if (typeof child === 'string') return child
                if ('type' in child) return renderPrimitiveElement(child as PdfElement, ctx, i)
                return renderTextSegment(child as TextSegment, i, ctx.theme)
              }))}
        </Link>
      )
    }

    case 'page-ref': {
      const el = element as PageRefElement
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const style: any = resolveStyles(el.style, ctx.theme)
      const prefix = el.prefix ?? ''
      const registry = ctx.pageRefRegistry
      return (
        <Text
          key={key}
          id={el.id}
          style={style}
          render={() => {
            const n = registry?.get(el.ref) ?? null
            return n != null ? `${prefix}${n}` : '—'
          }}
        />
      )
    }

    case 'image': {
      const el = element as ImageElement
      const style = resolveStyles(el.style, ctx.theme)
      const resolvedSrc = ctx.resolveAssetUrl(ctx.projectId, el.src)

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const imageStyle: any = {
        ...style,
      }
      if (el.width !== undefined) {
        imageStyle.width = typeof el.width === 'string' && !el.width.endsWith('%') && !isNaN(Number(el.width)) ? Number(el.width) : el.width
      }
      if (el.height !== undefined) {
        imageStyle.height = typeof el.height === 'string' && !el.height.endsWith('%') && !isNaN(Number(el.height)) ? Number(el.height) : el.height
      }
      if (el.objectFit) imageStyle.objectFit = el.objectFit
      if (el.objectPosition) imageStyle.objectPosition = el.objectPosition

      return <Image key={key} src={resolvedSrc} style={imageStyle} />
    }

    case 'table':
      return renderTableElement(element as TableElement, ctx, key)

    default:
      return null
  }
}
