// オフライン用のService Worker。ビルド時に版と一覧が埋め込まれる
const PREFIX = 'basket-stats-'
const CACHE = PREFIX + '__VERSION__'

// 初回に全ファイルを保存する
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(__FILES__.map(f => new Request(f, { cache: 'reload' })))))
})
// 新しい版に切り替わったら、このアプリの古い保存分だけを消す
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
// 保存済みのファイルを優先して返す。配信側のVaryヘッダーで不一致とならないよう無視する
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  const key = e.request.mode === 'navigate' ? './' : e.request
  e.respondWith(caches.open(CACHE).then(c => c.match(key, { ignoreVary: true })).then(r => r || fetch(e.request)))
})
