import * as m from '../model'
import type { Game, Line, Side } from '../model'
import { boxCsv, dateStamp, eventsCsv, shareFile } from '../io'
import { go } from '../App'

const cells = (l: Line) => [l.pts, l.reb, l.ast, l.stl, l.blk, l.to].map((v, i) => <td key={i}>{v}</td>)

/** 試合結果。得点表、選手別の集計、記録の一覧 */
export function Result({ game, update, onDelete }: { game: Game; update: (fn: (g: Game) => Game) => void; onDelete: () => void }) {
  // 1ピリオドだけなら合計と同じなので、内訳を出さない
  const all = m.periodScores(game), periods = all.length > 1 ? all : []
  const label = (e: m.StatEvent) => {
    const s = m.statOf(e.type)
    return [game.teams[e.side].name, m.eventPlayer(game, e), s.points ? s.short : s.label].filter(Boolean).join(' ')
  }
  const base = `basket-${dateStamp(game.createdAt)}`
  return <>
    <header className="head"><a href="#/" className="btn">戻る</a><h1>試合結果</h1>
      <button onClick={() => { update(g => ({ ...g, finished: false })); go(`play/${game.id}`) }}>記録を再開</button></header>
    <div className="scroll"><table>
      <thead><tr><th>チーム</th>{periods.map(p => <th key={p.period}>{m.periodLabel(game.rules, p.period) || '1'}</th>)}<th>合計</th></tr></thead>
      <tbody>{([0, 1] as Side[]).map(s => <tr key={s}><th>{game.teams[s].name}</th>{periods.map(p => <td key={p.period}>{p.score[s]}</td>)}<td><b>{m.teamLine(game, s).pts}</b></td></tr>)}</tbody>
    </table></div>
    {([0, 1] as Side[]).filter(s => !m.hasOnlyScore(game, s)).map(s => <section key={s}><h2>{game.teams[s].name}</h2>
      <div className="scroll"><table>
        <thead><tr><th>選手</th><th>得点</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TO</th></tr></thead>
        <tbody>{game.teams[s].players.map(p => <tr key={p.id}><th>{m.playerLabel(p)}</th>{cells(m.playerLine(game, s, p.id))}</tr>)}
          <tr className="total"><th>合計</th>{cells(m.teamLine(game, s))}</tr></tbody>
      </table></div></section>)}
    <h2>書き出し</h2>
    <div className="chips">
      <button onClick={() => void shareFile(`${base}-box.csv`, boxCsv(game), 'text/csv')}>選手別の集計（CSV）</button>
      <button onClick={() => void shareFile(`${base}-log.csv`, eventsCsv(game), 'text/csv')}>記録の一覧（CSV）</button>
    </div>
    <details><summary>記録の一覧（{game.events.length}件）</summary>
      <ul className="log">{[...game.events].reverse().map(e => <li key={e.id}>
        <span className="muted">{m.periodLabel(game.rules, e.period)} {m.formatClock(e.leftMs)}</span><span className="grow">{label(e)}</span>
        <button aria-label={`${label(e)}を削除`} onClick={() => { if (confirm(`この記録を削除しますか？\n${label(e)}`)) update(g => m.removeEvent(g, e.id)) }}>削除</button>
      </li>)}</ul></details>
    <p className="danger-zone"><button className="danger" onClick={() => { if (confirm('この試合を削除しますか？\n元に戻せません。')) onDelete() }}>試合を削除</button></p>
  </>
}
