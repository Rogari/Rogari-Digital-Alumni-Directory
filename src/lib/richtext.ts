// 글 서식. 본문은 지금처럼 글자로 저장하고, 서식은 [b]굵게[/b] 같은 짧은 표시로만 남겨요.
// HTML 을 저장하거나 그대로 그리지 않으므로 글에 스크립트를 숨길 수 없어요.

export const COLORS = [
  { key: 'red', label: '빨강', hex: '#c0182b', dot: 'bg-mark-red', text: 'text-mark-red' },
  { key: 'orange', label: '주황', hex: '#b5470f', dot: 'bg-mark-orange', text: 'text-mark-orange' },
  { key: 'green', label: '초록', hex: '#1f6b47', dot: 'bg-mark-green', text: 'text-mark-green' },
  { key: 'blue', label: '파랑', hex: '#2453c9', dot: 'bg-mark-blue', text: 'text-mark-blue' },
  { key: 'purple', label: '보라', hex: '#6d3fc0', dot: 'bg-mark-purple', text: 'text-mark-purple' },
  { key: 'gray', label: '회색', hex: '#5f6b7e', dot: 'bg-mark-gray', text: 'text-mark-gray' },
] as const
/** 편집기 안에서 '기본 색'을 뜻하는 값. 저장할 때는 빠져요. */
export const DEFAULT_HEX = '#13233f'

/** font 는 편집기의 <font size> 값이에요. 3이 보통 크기예요. */
export const SIZES = [
  { key: 'sm', label: '작게', font: '2', cls: 'text-[13px]' },
  { key: 'lg', label: '크게', font: '5', cls: 'text-[21px]' },
  { key: 'xl', label: '아주 크게', font: '6', cls: 'text-[30px]' },
] as const
export const DEFAULT_FONT_SIZE = '3'

export type ColorKey = (typeof COLORS)[number]['key']
export type SizeKey = (typeof SIZES)[number]['key']
export interface Marks { b?: boolean; i?: boolean; u?: boolean; size?: SizeKey; color?: ColorKey }
export interface Run { text: string; marks: Marks }

const TAG_SRC = `\\[(?:\\/?[biu]|\\/size|\\/color|size=(?:${SIZES.map((s) => s.key).join('|')})|color=(?:${COLORS.map((c) => c.key).join('|')}))\\]`
const ZWSP = '\u200b'

const same = (a: Marks, b: Marks) => !!a.b === !!b.b && !!a.i === !!b.i && !!a.u === !!b.u && a.size === b.size && a.color === b.color

export function parseRich(src: string): Run[] {
  const runs: Run[] = []
  let marks: Marks = {}
  let at = 0
  const push = (text: string) => { if (text) runs.push({ text, marks }) }
  for (const m of src.matchAll(new RegExp(TAG_SRC, 'g'))) {
    push(src.slice(at, m.index))
    at = m.index + m[0].length
    const tag = m[0].slice(1, -1)
    const [name, value] = tag.replace('/', '').split('=')
    marks = { ...marks, [name]: tag.startsWith('/') ? undefined : value ?? true }
  }
  push(src.slice(at))
  return runs
}

export function formatRich(runs: Run[]): string {
  const merged: Run[] = []
  for (const r of runs) {
    const last = merged.at(-1)
    // 줄바꿈에는 서식이 보이지 않으니 앞 글자의 서식에 붙여 표시를 줄여요.
    if (last && (same(last.marks, r.marks) || /^\n+$/.test(r.text))) last.text += r.text
    else merged.push({ ...r })
  }
  return merged.map(({ text, marks: k }) => {
    // 사용자가 직접 친 "[b]" 는 서식으로 읽히지 않게 보이지 않는 글자를 끼워요.
    let s = text.replace(new RegExp(TAG_SRC, 'g'), (t) => `[${ZWSP}${t.slice(1)}`)
    if (k.color) s = `[color=${k.color}]${s}[/color]`
    if (k.size) s = `[size=${k.size}]${s}[/size]`
    if (k.u) s = `[u]${s}[/u]`
    if (k.i) s = `[i]${s}[/i]`
    if (k.b) s = `[b]${s}[/b]`
    return s
  }).join('')
}

/** 서버 검색용 정규식. "안녕하[b]세요[/b]"도 "안녕하세요"로 찾도록 글자 사이의 서식 표시를 건너뛰어요. */
export function searchPattern(s: string): string {
  return [...s].map((c) => (/[\p{L}\p{N}\s]/u.test(c) ? c : `\\${c}`)).join('(\\[[^]]*\\])*')
}

/** 목록 미리 보기, 캘린더 파일처럼 글자만 필요한 곳에 써요. */
export function plainText(src: string): string {
  return src.replace(new RegExp(TAG_SRC, 'g'), '')
}
