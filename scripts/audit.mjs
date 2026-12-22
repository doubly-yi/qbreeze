// Inventory check only. Feed the root of the matching upstream source tree as an optional argument.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
const read = (path) => readFileSync(path, 'utf8')
const sources = (root, ext) =>
  readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile() && ext.test(file.name))
    .map((file) => read(join(file.parentPath, file.name)))
    .join('\n')

function inventory(text) {
  const list = []
  for (const [, module, actions] of text.matchAll(/^\|\s*([a-z]+)\s*\|\s*([a-zA-Z0-9 ]+?)\s*\|\s*$/gm)) {
    for (const action of actions.trim().split(/\s+/)) list.push(module + '/' + action)
  }
  return list
}
const [table, missing] = read('docs/coverage.md').split('### 未提供入口')
const supported = inventory(table)
const excluded = inventory(missing)
const all = new Set([...supported, ...excluded])
assert.equal(all.size, supported.length + excluded.length, 'Duplicate inventory path')
const ui = sources('src', /\.(ts|vue)$/)
const actions = read('src/TaskActions.vue')
for (const path of supported) {
  const [mod, key] = path.split('/')
  const direct = ui.includes("'" + path + "'") || ui.includes('"' + path + '"')
  const dynamic = mod === 'torrents' && new RegExp('\\b' + key + '\\b').test(actions)
  assert.ok(direct || dynamic, 'No source reference for ' + path)
}
for (const path of excluded) assert.ok(!ui.includes(path), 'Revisit exclusion ' + path)

if (process.argv[2]) {
  const root = join(process.argv[2], 'src', 'webui', 'www')
  const native = sources(root, /\.(js|html)$/)
  const refs = new Set([...native.matchAll(/api\/v2\/([a-z]+\/[A-Za-z0-9]+)/g)].map((match) => match[1]))
  const direct = refs.size
  const menu = read(join(root, 'private', 'scripts', 'mocha-init.js'))
  const limits = read(join(root, 'private', 'speedlimit.html'))
  for (const name of ['decreasePrio', 'increasePrio', 'topPrio', 'bottomPrio']) {
    assert.ok(menu.includes('"' + name + '"'))
    refs.add('torrents/' + name)
  }
  for (const mod of ['transfer', 'torrents']) {
    assert.ok(limits.includes('api/v2/' + mod + '/'))
    for (const name of ['uploadLimit', 'downloadLimit', 'setUploadLimit', 'setDownloadLimit']) {
      assert.ok(limits.includes(name), 'Check upstream speed method ' + name)
      refs.add(mod + '/' + name)
    }
  }
  assert.deepEqual(
    [...refs].sort(),
    [...all].sort(),
    'Upstream has different actions. Review docs/coverage.md.',
  )
  console.log('Native WebUI references:', direct, 'literal,', refs.size - direct, 'dynamic')
}
console.log(
  `${supported.length}/${all.size} (${((supported.length / all.size) * 100).toFixed(1)}%) API paths, ${excluded.length} excluded`,
)
