/**
 * @file shims/react-pdf.ts
 * @description Point d'entrée unique vers @react-pdf/renderer.
 */
import reactPdf from '@react-pdf/renderer'

export const {
  BlobProvider,
  Canvas,
  Circle,
  ClipPath,
  Defs,
  Document,
  Ellipse,
  Font,
  G,
  Image,
  Line,
  LinearGradient,
  Link,
  Note,
  Page,
  Path,
  PDFDownloadLink,
  PDFViewer,
  Polygon,
  Polyline,
  RadialGradient,
  Rect,
  Stop,
  StyleSheet,
  Svg,
  Text,
  Tspan,
  View,
  pdf,
  render,
  renderToBuffer,
  renderToFile,
  renderToStream,
  renderToString,
  usePDF,
  version,
} = reactPdf

