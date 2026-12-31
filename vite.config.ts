import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** ビルドした全ファイルを端末に保存し、圏外でも開けるようにするService Workerを作る */
function offline(): Plugin {
  return {
    name: 'offline', apply: 'build', enforce: 'post',
    generateBundle(_, bundle) {
      const hash = createHash('sha256')
      const pub = readdirSync('public')
      pub.forEach(f => hash.update(readFileSync(`public/${f}`)))
      Object.values(bundle).forEach(f => hash.update(f.fileName).update(f.type === 'chunk' ? f.code : f.source))
      const template = readFileSync('src/sw.template.js', 'utf8')
      hash.update(template)
      const files = [...new Set(['./', ...Object.keys(bundle).filter(f => f !== 'index.html').map(f => `./${f}`), ...pub.map(f => `./${f}`)])]
      const source = template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// base を相対パスにして、どのURLの下に置いても動くようにする
export default defineConfig({ base: './', plugins: [react(), offline()] })
