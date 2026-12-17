import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(path.join(here, '../package.json'))
const ts = require('typescript')
const source = fs.readFileSync(path.join(here, '../src/core/crawl.ts'), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
let active = 0, peak = 0
const apiCalls = []
const deps = {
  './auth': { accountOf: () => '123456789', readAuth: () => 'test' },
  './data': { buildIndex: raw => ({ ...raw }) },
  './native': { cloudApi: async (_url, body) => {
    const req = JSON.parse(body).getOutLinkInfoReq
    apiCalls.push([req.pCaID, req.bNum])
    active++; peak = Math.max(peak, active)
    await new Promise(resolve => setTimeout(resolve, 1))
    active--
    let data = { caLst: [], coLst: [] }
    if (req.pCaID === 'root' && req.bNum === 1) {
      data = { caLst: Array.from({ length: 200 }, (_, i) => ({ caID: `d${i}`, caName: `dir${i}` })), coLst: [{ coID: 'root-file', coName: 'root.mp3', coSize: '1', coSuffix: 'mp3' }] }
    } else if (req.pCaID === 'root' && req.bNum === 201) {
      data = { caLst: [{ caID: 'last', caName: 'last' }], coLst: [] }
    } else if (req.pCaID === 'd0') {
      data = { caLst: [], coLst: [{ coID: 'nested-file', coName: 'nested.mp3', coSize: '2', coSuffix: 'mp3' }] }
    }
    return JSON.stringify({ resultCode: 0, data })
  } },
}
const exports = {}
vm.runInNewContext(`(function(require,module,exports){${js}\n})((id)=>deps[id],{exports},exports)`, { deps, exports })
const { parseShareLink, crawlShare } = exports
assert.equal(parseShareLink('https://yun.139.com/shareweb/#/w/i/Abc_def-123'), 'Abc_def-123')
assert.equal(parseShareLink('https://example.com/?linkID=Abc_def-123'), 'Abc_def-123')
assert.equal(parseShareLink('not a share link 123456789'), '')
const raw = await crawlShare('Abc_def-123', '')
assert.equal(raw.files.length, 2)
assert.equal(raw.files[0][4], 'root-file')
assert.equal(raw.files[0][1], 0)
assert.equal(raw.files[1][4], 'nested-file')
assert(apiCalls.some(([id, offset]) => id === 'root' && offset === 201), 'root pagination requested')
assert(peak <= 4, `concurrency bounded to 4 (observed ${peak})`)
console.log(`crawl/link smoke passed: ${raw.files.length} root+nested files, root pagination, peak concurrency ${peak}`)
