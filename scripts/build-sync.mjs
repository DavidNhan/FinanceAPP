import { readFile, readdir } from 'node:fs/promises'
import { resolve, join, relative, extname } from 'node:path'
import { build } from 'vite'

const clientDir = resolve('dist-sync/web')
await build({ mode: 'synced', build: { outDir: clientDir } })
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
}
const assets = Object.create(null)
for (const entry of await readdir(clientDir, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const file = join(entry.parentPath, entry.name)
  const contentType = contentTypes[extname(file)]
  if (!contentType) throw new Error(`Configure a content type for ${entry.name}.`)
  assets[`/${relative(clientDir, file).replaceAll('\\', '/')}`] = {
    contentType,
    body: await readFile(file, 'utf8'),
  }
}

await build({
  configFile: false,
  build: {
    outDir: 'dist-sync/server',
    emptyOutDir: true,
    lib: { entry: 'server/worker.ts', formats: ['es'], fileName: () => 'index.js' },
  },
  plugins: [
    {
      name: 'bundle-ledger-assets',
      resolveId(id) {
        return id === 'virtual:ledger-assets' ? '\0ledger-assets' : null
      },
      load(id) {
        return id === '\0ledger-assets' ? `export default ${JSON.stringify(assets)}` : null
      },
    },
  ],
})
