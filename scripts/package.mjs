import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs'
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
  if (process.platform === 'win32') {
    execFileSync('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      'Compress-Archive -Path * -DestinationPath $env:AXO_ARCHIVE -ErrorAction Stop',
    ], { cwd: extension, env: { ...process.env, AXO_ARCHIVE: archive }, stdio: 'inherit' })
  } else {
    execFileSync('zip', ['-q', '-r', archive, '.'], { cwd: extension, stdio: 'inherit' })
  }

  renameSync(archive, join(root, filename))
  console.log(filename)
} finally {
  rmSync(staging, { recursive: true, force: true })
}
