// 端末ごとの表示設定
const FREE_THROW = 'basket-stats-free-throw'

/** フリースロー(+1)のボタンを出すかどうか。標準は出さない */
export function showFreeThrow(): boolean {
  try { return localStorage.getItem(FREE_THROW) === '1' } catch { return false }
}

/** フリースロー(+1)のボタンの表示を切り替える */
export function setShowFreeThrow(on: boolean): void {
  try { localStorage.setItem(FREE_THROW, on ? '1' : '0') } catch { /* 保存できなくても記録には影響しない */ }
}
