import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { docsOnly } from './ci-scope.mjs'

const cwd = process.cwd()
const repo = mkdtempSync(join(tmpdir(), 'axo-ci-'))
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const commit = (...paths) => {
  for (const path of paths) writeFileSync(path, 'change\n', { flag: 'a' })
  git('add', '-A')
  git('commit', '--allow-empty', '-qm', 'fixture')
  return git('rev-parse', 'HEAD')
}
const push = (before, after, extra) => docsOnly('push', { before, after, ...extra }, after)
const pr = (base, head, merge) => docsOnly('pull_request', {
  pull_request: { base: { sha: base }, head: { sha: head } },
}, merge)

try {
  process.chdir(repo)
  git('init', '-q', '-b', 'base')
  git('config', 'user.email', 'ci@example.invalid')
  git('config', 'user.name', 'CI')
  const base = commit('app.js')
  git('switch', '-qc', 'topic')
  const one = commit('PROJECT_STATE.md')
  assert.equal(push(base, one), true)
  const both = commit('DECISIONS.md')
  assert.equal(push(one, both), true)
  assert.equal(push(base, both), true)
  assert.equal(push(base, both, { forced: true }), false)
  assert.equal(push('0'.repeat(40), both), false)
  assert.equal(push(both, commit()), false)
  const mixed = commit('app.js', 'DECISIONS.md')
  assert.equal(push(both, mixed), false)
  assert.equal(push(both, commit('PROJECT_STATE.md')), false)
  assert.equal(push(mixed, commit('PROJECT_STATE.md\nDECISIONS.md')), false)

  for (const [head, expected] of [[both, true], [mixed, false]]) {
    git('switch', '-q', '--detach', base)
    git('merge', '-q', '--no-ff', '--no-edit', head)
    const merge = git('rev-parse', 'HEAD')
    assert.equal(pr(base, head, merge), expected)
    assert.equal(pr(one, head, merge), false)
  }
  git('switch', '-q', '--detach', base)
  git('mv', 'app.js', 'PROJECT_STATE.md')
  assert.equal(push(base, commit()), false)
  console.log('Verified documentation, mixed, ambiguous, rename and PR merge diffs.')
} finally {
  process.chdir(cwd)
  rmSync(repo, { recursive: true, force: true })
}
