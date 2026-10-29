/**
 * @file shims/base64-js.ts
 * @description Polyfill de base64-js requis par @react-pdf/renderer dans un contexte Vite ESM.
 */
import { toByteArray, fromByteArray, byteLength } from 'base64-js'

export { toByteArray, fromByteArray, byteLength }

export default { toByteArray, fromByteArray, byteLength }

