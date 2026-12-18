import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const allowed = new Set(['PROJECT_STATE.md', 'DECISIONS.md'])
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
const sha = value => /^[a-f0-9]{40}$/.test(value) && !/^0+$/.test(value)

// Compare the exact checked-out tree. Never use a truncated event file list,
// paths-ignore (which can leave required checks pending), or just the last commit.
export function docsOnly(event, payload, head) {
  const base = event === 'pull_request' ? payload.pull_request?.base.sha : payload.before
  if (!sha(base) || !sha(head) || git('rev-parse', 'HEAD').trim() !== head) return false
  if (event === 'pull_request') {
    const parents = git('show', '-s', '--format=%P', head).trim()
    if (parents !== `${base} ${payload.pull_request.head.sha}`) return false
  } else if (event === 'push') {
    if (payload.after !== head || payload.forced || payload.created || payload.deleted) return false
    git('merge-base', '--is-ancestor', base, head)
  } else return false

  // NUL delimiters keep unusual filenames intact. A move out of application
  // code must expose both the removed and the added path.
  const paths = git('diff', '--name-only', '--no-renames', '-z', base, head, '--').split('\0')
  return paths.pop() === '' && paths.length > 0 && paths.every(path => allowed.has(path))
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_EVENT_NAME, GITHUB_EVENT_PATH, GITHUB_SHA, GITHUB_OUTPUT } = process.env
  let docs = false
  try {
    docs = docsOnly(GITHUB_EVENT_NAME, JSON.parse(readFileSync(GITHUB_EVENT_PATH)), GITHUB_SHA)
  } catch {
    console.warn('::warning::Cannot prove a documentation-only change. Running all checks.')
  }
  console.log(docs ? 'Documentation only' : 'Full checks')
  appendFileSync(GITHUB_OUTPUT, `docs=${docs}\n`)
}
