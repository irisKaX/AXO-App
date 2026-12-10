import { zipSync } from 'fflate'
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const extension = join(root, 'extension')
const { version } = JSON.parse(
  readFileSync(join(extension, 'manifest.json'), 'utf8'),
)

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error('Invalid extension version in manifest.')
}

// The native AXO page (extension/app) comes from `npm run build` and is part of every package.
if (!existsSync(join(extension, 'app', 'index.html'))) {
  throw new Error('extension/app is missing: run npm run build before packaging.')
}

const filename = `AXO-Extension-v${version}.zip`
const staging = mkdtempSync(join(root, '.package-'))
const archive = join(staging, filename)

try {
  const files = {}
  function collect(directory = '') {
    for (const entry of readdirSync(join(extension, directory)).sort()) {
      const path = directory ? directory + '/' + entry : entry
      if (statSync(join(extension, path)).isDirectory()) collect(path)
      else files[path] = readFileSync(join(extension, path))
    }
  }
  collect()
  writeFileSync(archive, zipSync(files, { level: 9, mtime: new Date(2000, 0, 1) }))
  renameSync(archive, join(root, filename))
  console.log(filename)
} finally {
  rmSync(staging, { recursive: true, force: true })
}
