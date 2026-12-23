// Inventory check only. Feed the root of the matching upstream source tree as an optional argument.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { settings } from '../src/settings.ts'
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
const [table, extra] = read('docs/coverage.md').split('### 服务端的其他接口')
const nativePaths = inventory(table)
const supported = [...nativePaths, ...inventory(extra)]
const all = new Set(supported)
let nativeCount = 104
let serverCount = 123
assert.equal(all.size, supported.length, 'Duplicate inventory path')
const ui = sources('src', /\.(ts|vue)$/)
const actions = read('src/TaskActions.vue')
const excluded = supported.filter((path) => {
  const [mod, key] = path.split('/')
  const direct = ui.includes("'" + path + "'") || ui.includes('"' + path + '"')
  const dynamic =
    mod === 'torrents' &&
    (actions.includes("'" + key + "'") ||
      actions.includes('"' + key + '"') ||
      new RegExp('\\b' + key + '\\s*:').test(actions))
  return !direct && !dynamic
})
assert.deepEqual(excluded, [], 'No source reference for listed API paths')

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
    [...nativePaths].sort(),
    'Upstream native UI actions changed. Review docs/coverage.md.',
  )
  console.log('Native WebUI references:', direct, 'literal,', refs.size - direct, 'dynamic')
  const controllers = join(root, '..', 'api')
  const server = new Set()
  for (const file of readdirSync(controllers)) {
    const module = /^([a-z]+)controller\.h$/.exec(file)?.[1]
    if (!module) continue
    const header = read(join(controllers, file))
    const implementation = read(join(controllers, module + 'controller.cpp'))
    for (const [, method] of header.matchAll(/\bvoid\s+(\w+)Action\(\);/g)) {
      assert.ok(implementation.includes('::' + method + 'Action()'), 'Missing method ' + method)
      server.add(module + '/' + method)
    }
  }
  assert.deepEqual(
    [...server].sort(),
    [...all].sort(),
    'Upstream controller actions changed. Review docs/coverage.md.',
  )
  console.log('Server controller actions:', server.size)
  nativeCount = refs.size
  serverCount = server.size
  const app = read(join(controllers, 'appcontroller.cpp'))
  const keys = (pattern) => [...new Set([...app.matchAll(pattern)].map((m) => m[1]))].sort()
  const readKeys = keys(/\bdata\[u"(\w+)"_s\]/g)
  const writeKeys = keys(/(?:hasKey|m\.constFind)\(u"(\w+)"_s\)/g)
  const editable = settings.filter((s) => s.regular || s.section).map((s) => s.key)
  assert.deepEqual(readKeys, settings.map((s) => s.key).sort(), 'Recheck preference keys returned by qB')
  assert.deepEqual(writeKeys, [...editable, 'web_ui_password'].sort(), 'Recheck qB preference setters')
  assert.ok(
    ui.includes('web_ui_password') && ui.includes('app/rotateAPIKey') && ui.includes('app/deleteAPIKey'),
  )
  console.log(
    'Preference keys:',
    readKeys.length,
    'returned,',
    writeKeys.length,
    'accepted by setPreferences (including the write-only password)',
  )
}
assert.equal(nativePaths.length, nativeCount)
assert.equal(supported.length, serverCount)
console.log(
  `Native UI ${nativePaths.length}/${nativeCount}, server ${supported.length - excluded.length}/${serverCount} API paths, ${excluded.length} excluded`,
)
