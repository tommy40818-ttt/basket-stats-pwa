// CSV・バックアップの作成と読み込み
import { STATS, eventPlayer, formatClock, hasOnlyScore, periodLabel, playerLine, statOf, stopClock, teamLine } from './model'
import type { Game, Line, Side, Team } from './model'

/** CSVの1項目。区切り文字を含む値を囲み、表計算ソフトで数式と解釈される値を文字にする */
function cell(v: string | number): string {
  let s = String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const toRows = (rows: (string | number)[][]) => '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n'
const lineCells = (l: Line) => [l.pts, l.reb, l.ast, l.stl, l.blk, l.to]

/** 選手ごとの集計CSV。Excelで文字化けしないようBOMを付ける */
export function boxCsv(g: Game): string {
  const rows: (string | number)[][] = [['チーム', '背番号', '名前', '得点', 'リバウンド', 'アシスト', 'スティール', 'ブロック', 'ターンオーバー']]
  for (const side of [0, 1] as Side[]) {
    const t = g.teams[side]
    if (hasOnlyScore(g, side)) { rows.push([t.name, '', '合計', teamLine(g, side).pts, '', '', '', '', '']); continue }
    for (const p of t.players) rows.push([t.name, p.number, p.name, ...lineCells(playerLine(g, side, p.id))])
    rows.push([t.name, '', '合計', ...lineCells(teamLine(g, side))])
  }
  return toRows(rows)
}

/** 記録を1件ずつ時系列に並べたCSV */
export function eventsCsv(g: Game): string {
  return toRows([['ピリオド', '残り時間', 'チーム', '選手', '内容', '得点'], ...g.events.map(e => {
    const s = statOf(e.type)
    return [periodLabel(g.rules, e.period) || '1', formatClock(e.leftMs), g.teams[e.side].name, eventPlayer(g, e), s.label, s.points]
  })])
}

export interface Backup { app: 'basket-stats'; version: 1; teams: Team[]; games: Game[] }

/** 全データをバックアップ用の文字列にする。動作中のタイマーは止めた状態で残す */
export function makeBackup(teams: Team[], games: Game[]): string {
  const b: Backup = { app: 'basket-stats', version: 1, teams, games: games.map(g => stopClock(g)) }
  return JSON.stringify(b)
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isPos = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 99
const listOf = (v: unknown, ok: (x: unknown) => boolean) => Array.isArray(v) && v.every(ok)
const isPlayer = (v: unknown) => isObj(v) && isStr(v.id) && isStr(v.number) && isStr(v.name)
const isTeam = (v: unknown) => isObj(v) && isStr(v.id) && isStr(v.name) && listOf(v.players, isPlayer) && listOf(v.starters, isStr)
const isGameTeam = (v: unknown) => isObj(v) && (v.teamId === null || isStr(v.teamId)) && isStr(v.name) &&
  listOf(v.players, isPlayer) && listOf(v.onCourt, isStr)
const isEvent = (v: unknown) => isObj(v) && isStr(v.id) && (v.side === 0 || v.side === 1) && isStr(v.playerId) &&
  STATS.some(s => s.type === v.type) && isPos(v.period) && isNum(v.leftMs) && isNum(v.at)
const isGame = (v: unknown) => isObj(v) && isStr(v.id) && isNum(v.createdAt) && typeof v.finished === 'boolean' &&
  isObj(v.rules) && isPos(v.rules.periods) && isPos(v.rules.minutes) && (v.rules.otMinutes === undefined || isPos(v.rules.otMinutes)) &&
  listOf(v.teams, isGameTeam) && (v.teams as unknown[]).length === 2 && isPos(v.period) &&
  isObj(v.clock) && isNum(v.clock.leftMs) && (v.clock.startedAt === null || isNum(v.clock.startedAt)) && listOf(v.events, isEvent)

/** バックアップを読み、形式が正しいときだけ返す */
export function parseBackup(text: string): Backup {
  let v: unknown
  try { v = JSON.parse(text) } catch { throw new Error('ファイルを読み取れませんでした') }
  if (!isObj(v) || v.app !== 'basket-stats') throw new Error('このアプリのバックアップではありません')
  if (v.version !== 1) throw new Error('対応していない版のバックアップです')
  if (!listOf(v.teams, isTeam) || !listOf(v.games, isGame)) throw new Error('バックアップの内容が壊れています')
  return v as unknown as Backup
}

/** ファイルを共有シートで渡す。使えない環境ではダウンロードする */
export async function shareFile(name: string, text: string, type: string): Promise<void> {
  const file = new File([text], name, { type })
  const touch = navigator.maxTouchPoints > 0
  if (touch && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** ファイル名に使う日付(例: 20261226) */
export function dateStamp(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
}
