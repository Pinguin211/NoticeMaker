/**
 * @file engine/types.ts
 * @description Types TypeScript pour la spécification déclarative index.json, vars.json et composants.
 */

export type VarsMap = Record<string, unknown>

export interface ThemeColors {
  primary?: string
  secondary?: string
  accent?: string
  text?: string
  muted?: string
  surface?: string
  border?: string
  danger?: string
  warning?: string
  success?: string
  info?: string
  [key: string]: string | undefined
}

export interface ThemeDefinition {
  colors?: ThemeColors
  fonts?: {
    base?: string
    bold?: string
    italic?: string
    code?: string
    [key: string]: string | undefined
  }
  /** Échelle typo résolue (pt) : $theme.fontSize.body, $theme.fontSize.title, … */
  fontSize?: Record<string, number>
  /** Config brute éventuelle (base + scale) avant résolution moteur. */
  typography?: {
    base?: number
    scale?: Record<string, number>
    sizes?: Record<string, number>
    [key: string]: unknown
  }
}

export type StyleObject = Record<string, string | number | boolean | undefined>

export interface BaseElementProps {
  id?: string
  style?: StyleObject
  wrap?: boolean
  break?: boolean
  fixed?: boolean
  minPresenceAhead?: number
}

export interface ViewElement extends BaseElementProps {
  type: 'view'
  children?: PdfElement[]
}

export interface RowElement extends BaseElementProps {
  type: 'row'
  gap?: number
  align?: 'flex-start' | 'center' | 'flex-end' | 'stretch' | 'baseline'
  justify?: 'flex-start' | 'center' | 'flex-end' | 'space-between' | 'space-around' | 'space-evenly'
  children?: PdfElement[]
}

export interface ColumnElement extends BaseElementProps {
  type: 'column'
  gap?: number
  align?: 'flex-start' | 'center' | 'flex-end' | 'stretch' | 'baseline'
  justify?: 'flex-start' | 'center' | 'flex-end' | 'space-between' | 'space-around' | 'space-evenly'
  children?: PdfElement[]
}

export interface SpacerElement extends BaseElementProps {
  type: 'spacer'
  height?: number | string
  width?: number | string
  flex?: number
}

export interface DividerElement extends BaseElementProps {
  type: 'divider'
  color?: string
  thickness?: number
  styleType?: 'solid' | 'dashed' | 'dotted'
  marginVertical?: number
}

export interface TextSegment {
  text: string
  bold?: boolean
  italic?: boolean
  color?: string
  fontSize?: number
  link?: string
  style?: StyleObject
}

export interface TextElement extends BaseElementProps {
  type: 'text'
  text?: string
  segments?: TextSegment[]
  children?: (TextSegment | string | TextElement)[]
}

export interface LinkElement extends BaseElementProps {
  type: 'link'
  href: string
  text?: string
  children?: (TextSegment | string | PdfElement)[]
}

/**
 * Référence dynamique au numéro de page d'une destination (id de page).
 * Résolu à la 2e passe de layout React-PDF via PageRefRegistry.
 */
export interface PageRefElement extends BaseElementProps {
  type: 'page-ref'
  /** Id de page cible (ex: "user-guide-catalogues") */
  ref: string
  /** Préfixe affiché devant le numéro (ex: "p. ") */
  prefix?: string
}

export interface ImageElement extends BaseElementProps {
  type: 'image'
  src: string
  width?: number | string
  height?: number | string
  objectFit?: 'cover' | 'contain' | 'fill' | 'scale-down' | 'none'
  objectPosition?: string
}

export interface TableColumn {
  key: string
  label: string
  width?: string | number
  align?: 'left' | 'center' | 'right'
}

export interface TableElement extends BaseElementProps {
  type: 'table'
  columns?: TableColumn[]
  rows?: Record<string, string | number>[] | (string | number)[][]
  bordered?: boolean
  striped?: boolean
  headerStyle?: StyleObject
  cellStyle?: StyleObject
  children?: PdfElement[]
}

export interface ComponentElement extends BaseElementProps {
  type: 'component'
  src: string
  vars?: VarsMap
  children?: PdfElement[]
}

export interface SlotElement extends BaseElementProps {
  type: 'slot'
  name?: string
  fallback?: PdfElement[]
}

export type PdfElement =
  | ViewElement
  | RowElement
  | ColumnElement
  | SpacerElement
  | DividerElement
  | TextElement
  | LinkElement
  | PageRefElement
  | ImageElement
  | TableElement
  | ComponentElement
  | SlotElement

export interface HeaderFooterDefinition {
  show?: boolean
  text?: string
  format?: string
  align?: 'left' | 'center' | 'right' | 'space-between'
  style?: StyleObject
  element?: PdfElement
}

export interface PageDefinition {
  id?: string
  size?: 'A4' | 'A3' | 'A5' | 'LETTER' | 'LEGAL' | [number, number]
  orientation?: 'portrait' | 'landscape'
  padding?: number | string
  paddingTop?: number | string
  paddingBottom?: number | string
  paddingLeft?: number | string
  paddingRight?: number | string
  paddingHorizontal?: number | string
  paddingVertical?: number | string
  style?: StyleObject
  header?: HeaderFooterDefinition
  footer?: HeaderFooterDefinition
  elements: PdfElement[]
}

export interface DocumentMeta {
  title?: string
  author?: string
  subject?: string
  keywords?: string[] | string
  creator?: string
  producer?: string
  version?: string
}

export interface DocumentDefinition {
  $schema?: string
  meta?: DocumentMeta
  theme?: ThemeDefinition
  pages: PageDefinition[]
}

export interface LoadedProjectBundle {
  id: string
  index: DocumentDefinition
  vars: VarsMap
  components: Record<string, PdfElement>
}

