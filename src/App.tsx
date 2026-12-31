import { useCallback, useEffect, useRef, useState } from 'react'
import * as db from './db'
import type { Game, Team } from './model'
import { Games } from './screens/Games'
import { Teams, TeamEdit } from './screens/Teams'
import { Setup } from './screens/Setup'
import { Play } from './screens/Play'
import { Result } from './screens/Result'
import { Settings } from './screens/Settings'

/** URLの#以降を画面の指定として使う。戻る操作や再読み込みでも同じ画面になる */
function useRoute(): string[] {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => { setHash(location.hash); scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash.replace(/^#\/?/, '').split('/')
}
export const go = (path: string) => { location.hash = `/${path}` }

/** 全データを持ち、画面の切り替えと保存を受け持つ */
export function App() {
  const [data, setData] = useState<{ teams: Team[]; games: Game[] } | null>(null)
  const [error, setError] = useState('')
  const latest = useRef<{ teams: Team[]; games: Game[] }>({ teams: [], games: [] })
  const [page, id] = useRoute()

  const reload = useCallback(async () => {
    latest.current = await db.loadAll()
    setData(latest.current)
  }, [])
  useEffect(() => { reload().catch(() => setError('保存データを開けませんでした。アプリを開き直してください。')) }, [reload])

  // 画面へ先に反映してから保存する。失敗したら必ず知らせる
  const commit = useCallback((next: { teams: Team[]; games: Game[] }, save: Promise<void>) => {
    latest.current = next
    setData(next)
    save.then(() => setError(''), () => setError('端末に保存できませんでした。空き容量を確認し、設定からバックアップしてください。'))
  }, [])
  const saveTeam = useCallback((t: Team) => {
    const cur = latest.current
    const exists = cur.teams.some(x => x.id === t.id)
    commit({ ...cur, teams: exists ? cur.teams.map(x => (x.id === t.id ? t : x)) : [...cur.teams, t] }, db.put('teams', t))
  }, [commit])
  const deleteTeam = useCallback((tid: string) => {
    commit({ ...latest.current, teams: latest.current.teams.filter(t => t.id !== tid) }, db.remove('teams', tid))
  }, [commit])
  const createGame = useCallback((g: Game) => {
    commit({ ...latest.current, games: [...latest.current.games, g] }, db.put('games', g))
  }, [commit])
  const deleteGame = useCallback((gid: string) => {
    commit({ ...latest.current, games: latest.current.games.filter(g => g.id !== gid) }, db.remove('games', gid))
  }, [commit])
  // 連打しても前の記録を失わないよう、常に最新の試合データへ変更を重ねる
  const updateGame = useCallback((gid: string, fn: (g: Game) => Game) => {
    const old = latest.current.games.find(g => g.id === gid)
    if (!old) return
    const next = fn(old)
    if (next === old) return
    commit({ ...latest.current, games: latest.current.games.map(g => (g.id === gid ? next : g)) }, db.put('games', next))
  }, [commit])

  const banner = error && <div className="banner" role="alert">{error}</div>
  if (!data) return banner || <p className="center muted">読み込み中…</p>
  const game = data.games.find(g => g.id === id)
  const team = data.teams.find(t => t.id === id)

  if (page === 'play' && game) return <>{banner}<Play game={game} update={fn => updateGame(game.id, fn)} /></>
  let body
  if (page === 'result' && game) body = <Result game={game} update={fn => updateGame(game.id, fn)} onDelete={() => { deleteGame(game.id); go('') }} />
  else if (page === 'team') body = <TeamEdit key={id} team={team} onSave={saveTeam} onDelete={deleteTeam} />
  else if (page === 'new') body = <Setup teams={data.teams} onCreate={createGame} />
  else if (page === 'teams') body = <Teams teams={data.teams} />
  else if (page === 'settings') body = <Settings data={data} reload={reload} />
  else body = <Games games={data.games} />
  const tab = page === 'teams' || page === 'team' ? 'teams' : page === 'settings' ? 'settings' : ''
  return <>
    {banner}
    <main className="page">{body}</main>
    <nav className="tabs">
      {[['', '試合'], ['teams', 'チーム'], ['settings', '設定']].map(([to, label]) =>
        <a key={to} href={`#/${to}`} aria-current={tab === to ? 'page' : undefined}>{label}</a>)}
    </nav>
  </>
}
