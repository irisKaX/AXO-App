import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = join(root, 'dist')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'))

if (manifest.version !== version) {
  throw new Error('Versions in package.json and manifest.json must match.')
}

const filename = `AXO-Extension-v${version}.zip`
const staging = mkdtempSync(join(root, '.package-'))
const archive = join(staging, filename)

try {
  if (process.platform === 'win32') {
    execFileSync('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      'Compress-Archive -Path * -DestinationPath $env:AXO_ARCHIVE -ErrorAction Stop',
    ], { cwd: dist, env: { ...process.env, AXO_ARCHIVE: archive }, stdio: 'inherit' })
  } else {
    execFileSync('zip', ['-q', '-r', archive, '.'], { cwd: dist, stdio: 'inherit' })
  }

  renameSync(archive, join(root, filename))
  console.log(filename)
} finally {
  rmSync(staging, { recursive: true, force: true })
}
