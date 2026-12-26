import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { PAGE_PREVIEWS, previewFile, SITE_ORIGIN, withPreview } from '../shared/previews'

/**
 * Saves a copy of the page for each address with its own preview. vercel.json sends each address to
 * its copy. They are plain files, so opening Golf is as fast as opening Home (DEC-040).
 */
export function previewPages(): Plugin {
  let outDir = ''
  return {
    name: 'preview-pages',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    writeBundle() {
      const html = readFileSync(resolve(outDir, 'index.html'), 'utf8')
      for (const preview of PAGE_PREVIEWS) {
        const file = resolve(outDir, previewFile(preview.path))
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, withPreview(html, preview, SITE_ORIGIN))
      }
    },
  }
}
