import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { zipSync } from 'fflate'

const out = 'dist/public/'
const meta = JSON.parse(readFileSync('package.json', 'utf8'))
const licenses = ['LICENSE', 'node_modules/vue/LICENSE', 'node_modules/@lucide/vue/LICENSE']
writeFileSync(
  out + 'licenses.txt',
  licenses.map((path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')).join('\n\n---\n\n'),
)
const files = [
  'index.html',
  'icon.svg',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'manifest.webmanifest',
  ...readdirSync(out + 'assets')
    .sort()
    .map((f) => 'assets/' + f),
]
const digest = createHash('sha256')
for (const name of files) digest.update(name).update(readFileSync(out + name))
const rev = digest.digest('hex').slice(0, 20)
const worker = readFileSync('scripts/sw.js', 'utf8')
  .replace('__REVISION__', rev)
  .replace('__STATIC_ASSETS__', JSON.stringify(files))
writeFileSync(out + 'sw.js', worker)
const archive = {}
// Operators can replace the site-name configuration without invalidating the app shell.
for (const name of [...files, 'sw.js', 'licenses.txt', 'trackers.json'])
  archive['public/' + name] = readFileSync(out + name)
const data = zipSync(archive, { level: 9, mtime: new Date(2000, 0, 1) })
const filename = `qbreeze-${meta.version}.zip`
const checksum = createHash('sha256').update(data).digest('hex')
writeFileSync('dist/' + filename, data)
writeFileSync('dist/' + filename + '.sha256', checksum + '  ' + filename + '\n')
console.log(filename, data.length, 'bytes, sha256', checksum)
