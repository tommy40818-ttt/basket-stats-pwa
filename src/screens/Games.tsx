import { teamLine } from '../model'
import type { Game } from '../model'

/** 試合一覧。進行中を上に、終わった試合を新しい順に並べる */
export function Games({ games }: { games: Game[] }) {
  const sorted = [...games].sort((a, b) => Number(a.finished) - Number(b.finished) || b.createdAt - a.createdAt)
  return <>
    <header className="head"><h1>試合</h1><a className="btn primary" href="#/new">新しい試合</a></header>
    {!sorted.length && <div className="empty">
      <p>まだ試合がありません。</p>
      <p className="muted">先に「チーム」で選手を登録すると、すぐに記録を始められます。</p>
    </div>}
    <ul className="list">{sorted.map(g => <li key={g.id}>
      <a className="item" href={`#/${g.finished ? 'result' : 'play'}/${g.id}`}>
        <span className="grow">
          <b>{g.teams[0].name} 対 {g.teams[1].name}</b>
          <small className="muted">{new Date(g.createdAt).toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' })}</small>
        </span>
        {!g.finished && <span className="tag">記録中</span>}
        <span className="score">{teamLine(g, 0).pts} - {teamLine(g, 1).pts}</span>
      </a></li>)}</ul>
  </>
}
