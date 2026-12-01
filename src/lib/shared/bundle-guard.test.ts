// three.js is ~550 KB minified. It may only be reached from /lab or through
// a dynamic import, so no ordinary page ships it by accident.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..')

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(js|jsx|ts|tsx)$/.test(name) && !/\.test\.(js|ts)$/.test(name)) out.push(p)
  }
  return out
}

const APP = walk(join(ROOT, 'src/app'))
  .map((p) => ({ path: relative(ROOT, p), src: readFileSync(p, 'utf8') }))
  .filter((f) => !f.path.startsWith('src/app/lab/'))

// A static import is `import ... from '<spec>'` (or a bare side-effect
// import) at the start of a line; `import('...')` is dynamic and allowed.
const staticImport = (spec: string) =>
  new RegExp(`^\\s*import\\s+(?:[^'"\\n]*?\\s+from\\s+)?['"]${spec}['"]`, 'm')

test('no page outside src/app/lab statically imports three.js, DataAvatar or WorldHub', () => {
  const banned = [
    staticImport('three(?:/[^\'"]*)?'),
    staticImport('(?:@/|(?:\\.\\./)+)components/shared/DataAvatar(?:\\.tsx)?'),
    staticImport('(?:@/|(?:\\.\\./)+)components/shared/WorldHub(?:\\.tsx)?'),
  ]
  const offenders = APP.filter((f) => banned.some((re) => re.test(f.src))).map((f) => f.path)
  assert.deepEqual(offenders, [])
})

test('the guard itself recognises static imports and ignores dynamic ones', () => {
  const re = staticImport('three(?:/[^\'"]*)?')
  assert.ok(re.test("import * as THREE from 'three'"))
  assert.ok(re.test("import { Scene } from 'three/src/scenes/Scene'"))
  assert.ok(!re.test("const T = dynamic(() => import('three'))"))
  const avatar = staticImport('(?:@/|(?:\\.\\./)+)components/shared/DataAvatar(?:\\.tsx)?')
  assert.ok(avatar.test("import DataAvatar from '@/components/shared/DataAvatar'"))
  assert.ok(!avatar.test("dynamic(() => import('@/components/shared/DataAvatar'), { ssr: false })"))
})
