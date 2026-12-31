// 端末内データベース(IndexedDB)の読み書き
import type { Game, Team } from './model'

type StoreName = 'teams' | 'games'
let opening: Promise<IDBDatabase> | null = null

/** データベースを開く。初回は保存領域を作る */
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('basket-stats', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('teams', { keyPath: 'id' })
      req.result.createObjectStore('games', { keyPath: 'id' })
    }
    req.onsuccess = () => {
      // iOSが接続を切った場合に、次回開き直せるようにする
      req.result.onclose = () => { opening = null }
      resolve(req.result)
    }
    req.onerror = () => { opening = null; reject(req.error) }
  })
  return opening
}

/** 複数の書き込みを1つのまとまりとして実行する。途中で失敗したら全部取り消される */
async function write(stores: StoreName[], fn: (tx: IDBTransaction) => void): Promise<void> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onerror = tx.onabort = () => reject(tx.error)
    fn(tx)
  })
}

/** 保存領域の中身をすべて読む */
async function readAll<T>(store: StoreName): Promise<T[]> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).getAll()
    req.onsuccess = () => resolve(req.result as T[])
    req.onerror = () => reject(req.error)
  })
}

export const loadAll = async () => ({ teams: await readAll<Team>('teams'), games: await readAll<Game>('games') })
export const put = (store: StoreName, value: Team | Game) => write([store], tx => { tx.objectStore(store).put(value) })
export const remove = (store: StoreName, id: string) => write([store], tx => { tx.objectStore(store).delete(id) })

/** バックアップの内容をまとめて書き込む */
export const putAll = (teams: Team[], games: Game[]) => write(['teams', 'games'], tx => {
  teams.forEach(t => tx.objectStore('teams').put(t))
  games.forEach(g => tx.objectStore('games').put(g))
})
