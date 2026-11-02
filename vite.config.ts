import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/**
 * Plugin Vite qui redirige les imports de 'base64-js' vers le shim ESM.
 */
function base64JsShimPlugin(): Plugin {
  const shimPath = path.resolve(__dirname, 'src/shims/base64-js.ts')

  return {
    name: 'base64-js-shim',
    enforce: 'pre',
    resolveId(id, importer) {
      if (id !== 'base64-js') return undefined
      if (importer && path.resolve(importer) === shimPath) return undefined
      return shimPath
    },
  }
}

interface ProjectSummary {
  id: string
  title: string
  description?: string
  version?: string
  author?: string
  hasVars: boolean
  components: string[]
}

/**
 * Scanne le dossier public/pdf pour identifier tous les projets (dossiers contenant index.json).
 */
function scanPdfProjects(publicDir: string): ProjectSummary[] {
  const pdfDir = path.resolve(publicDir, 'pdf')
  if (!fs.existsSync(pdfDir)) return []

  const entries = fs.readdirSync(pdfDir, { withFileTypes: true })
  const projects: ProjectSummary[] = []

  for (const entry of entries) {
    if (!entry.isDirectory()) continue

    const projectDir = path.join(pdfDir, entry.name)
    const indexPath = path.join(projectDir, 'index.json')
    if (!fs.existsSync(indexPath)) continue

    let metaTitle = entry.name
    let metaDesc = ''
    let metaAuthor = ''
    let metaVersion = '1.0.0'

    const varsPath = path.join(projectDir, 'vars.json')
    const hasVars = fs.existsSync(varsPath)
    let varsObj: Record<string, unknown> = {}

    if (hasVars) {
      try {
        varsObj = JSON.parse(fs.readFileSync(varsPath, 'utf-8'))
      } catch {
        // Ignorer
      }
    }

    const interpolateSimple = (text: string): string => {
      if (!text || typeof text !== 'string') return text
      return text.replace(/\{\{\s*([^}|]+)(?:\|[^}]+)?\s*\}\}/g, (_, pathStr: string) => {
        const parts = pathStr.trim().split('.')
        let cur: unknown = varsObj
        for (const p of parts) {
          if (!cur || typeof cur !== 'object') return ''
          cur = (cur as Record<string, unknown>)[p]
        }
        return cur !== undefined && cur !== null ? String(cur) : ''
      })
    }

    try {
      const indexContent = fs.readFileSync(indexPath, 'utf-8')
      const indexJson = JSON.parse(indexContent)
      if (indexJson.meta) {
        if (indexJson.meta.title) metaTitle = interpolateSimple(indexJson.meta.title)
        if (indexJson.meta.subject || indexJson.meta.description) {
          metaDesc = interpolateSimple(indexJson.meta.subject || indexJson.meta.description || '')
        }
        if (indexJson.meta.author) metaAuthor = interpolateSimple(indexJson.meta.author)
        if (indexJson.meta.version) metaVersion = interpolateSimple(indexJson.meta.version)
      }
    } catch {
      // Ignorer l'erreur de parsing pour le sommaire
    }

    const componentsDir = path.join(projectDir, 'components')
    const components: string[] = []
    if (fs.existsSync(componentsDir) && fs.statSync(componentsDir).isDirectory()) {
      const scanDir = (dir: string) => {
        const dirEntries = fs.readdirSync(dir, { withFileTypes: true })
        for (const e of dirEntries) {
          const full = path.join(dir, e.name)
          if (e.isDirectory()) {
            scanDir(full)
          } else if (e.isFile() && e.name.endsWith('.json')) {
            const rel = path.relative(componentsDir, full).replace(/\\/g, '/')
            components.push(rel)
          }
        }
      }
      scanDir(componentsDir)
    }

    projects.push({
      id: entry.name,
      title: metaTitle,
      description: metaDesc,
      author: metaAuthor,
      version: metaVersion,
      hasVars,
      components,
    })
  }

  return projects
}

/**
 * Plugin Vite pour la détection dynamique et le live reload des projets PDF dans public/pdf/
 */
function vitePluginPdfProjects(): Plugin {
  let publicDir = path.resolve(__dirname, 'public')

  const generateManifest = () => {
    try {
      const projects = scanPdfProjects(publicDir)
      const manifestPath = path.resolve(publicDir, 'pdf', 'projects.json')
      fs.mkdirSync(path.dirname(manifestPath), { recursive: true })
      fs.writeFileSync(manifestPath, JSON.stringify(projects, null, 2), 'utf-8')
    } catch (err) {
      console.warn('[vite-plugin-pdf-projects] Erreur écriture manifest:', err)
    }
  }

  return {
    name: 'vite-plugin-pdf-projects',
    configResolved(config) {
      publicDir = config.publicDir || path.resolve(__dirname, 'public')
      generateManifest()
    },
    buildStart() {
      generateManifest()
    },
    configureServer(server) {
      // API endpoint pour lister les projets en direct en mode dev
      server.middlewares.use('/api/projects', (_req, res) => {
        const projects = scanPdfProjects(publicDir)
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-cache')
        res.end(JSON.stringify(projects))
      })

      // Surveiller le dossier public/pdf pour les ajouts/modifications
      const pdfDir = path.resolve(publicDir, 'pdf')
      server.watcher.add(pdfDir)
      server.watcher.on('all', (_event, filePath) => {
        if (filePath.includes(path.join('public', 'pdf'))) {
          generateManifest()
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), base64JsShimPlugin(), vitePluginPdfProjects()],
  define: {
    global: 'globalThis',
  },
  optimizeDeps: {
    include: ['buffer', 'process', 'react-pdf', 'pdfjs-dist'],
  },
  server: {
    port: 7001,
    strictPort: true,
  },
  preview: {
    port: 7001,
    strictPort: true,
  },
})
