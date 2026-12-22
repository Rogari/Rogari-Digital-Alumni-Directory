import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { IconBold, IconClearFormatting, IconItalic, IconPalette, IconTextSize, IconUnderline } from '@tabler/icons-react'
import { COLORS, DEFAULT_FONT_SIZE, DEFAULT_HEX, formatRich, parseRich, SIZES, type ColorKey, type Marks, type Run, type SizeKey } from '../lib/richtext'

const BLOCK = /^(DIV|P|LI|UL|OL|H[1-6]|BLOCKQUOTE|PRE)$/

/** 저장된 글 → 편집기 내용. 한 줄이 div 하나예요. */
function toDom(src: string): DocumentFragment {
  const frag = document.createDocumentFragment()
  let line = frag.appendChild(document.createElement('div'))
  for (const { text, marks } of parseRich(src)) {
    text.split('\n').forEach((part, i) => {
      if (i > 0) line = frag.appendChild(document.createElement('div'))
      if (!part) return
      let node: Node = document.createTextNode(part)
      const wrap = (tag: string, attr?: [string, string]) => {
        const el = document.createElement(tag)
        if (attr) el.setAttribute(...attr)
        el.appendChild(node)
        node = el
      }
      const color = COLORS.find((c) => c.key === marks.color)
      const size = SIZES.find((s) => s.key === marks.size)
      if (color) wrap('font', ['color', color.hex])
      if (size) wrap('font', ['size', size.font])
      if (marks.u) wrap('u')
      if (marks.i) wrap('i')
      if (marks.b) wrap('b')
      line.appendChild(node)
    })
  }
  for (const d of frag.children) if (!d.firstChild) d.appendChild(document.createElement('br'))
  return frag
}

function marksOf(el: Element, m: Marks): Marks {
  const out = { ...m }
  const { fontWeight, fontStyle } = (el as HTMLElement).style ?? {}
  if (/^(B|STRONG)$/.test(el.tagName)) out.b = true
  if (/^(I|EM)$/.test(el.tagName)) out.i = true
  if (el.tagName === 'U') out.u = true
  // 브라우저가 굵게를 풀 때 style 로 덮어쓰는 경우가 있어요.
  if (fontWeight) out.b = fontWeight === 'bold' || Number(fontWeight) >= 600
  if (fontStyle) out.i = fontStyle === 'italic'
  if (el.tagName === 'FONT') {
    const color = el.getAttribute('color')
    const size = el.getAttribute('size')
    if (color) out.color = COLORS.find((c) => c.hex === color.toLowerCase())?.key
    if (size) out.size = SIZES.find((s) => s.font === size)?.key
  }
  return out
}

/** 편집기 내용 → 저장할 글 */
function fromDom(root: HTMLElement): string {
  const runs: Run[] = []
  let started = false
  let newline = false
  const content = (text: string, marks: Marks) => {
    if (newline) runs.push({ text: '\n', marks: {} })
    newline = false
    started = true
    if (text) runs.push({ text, marks })
  }
  // 줄 끝의 <br> 은 빈 줄을 세워 두는 자리일 뿐 줄바꿈이 아니에요.
  const endsLine = (node: Node): boolean => {
    for (let n: Node = node; n !== root; n = n.parentNode!) {
      if (n.nextSibling) return BLOCK.test(n.nextSibling.nodeName)
      if (n !== node && BLOCK.test(n.nodeName)) return true
    }
    return true
  }
  const walk = (node: Node, marks: Marks) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.nodeValue!.replace(/\u00a0/g, ' ')
      if (text) content(text, marks)
    } else if (node.nodeName === 'BR') {
      content(endsLine(node) ? '' : '\n', marks)
    } else if (node instanceof Element) {
      const block = BLOCK.test(node.tagName)
      if (block && started) newline = true
      const m = marksOf(node, marks)
      node.childNodes.forEach((c) => walk(c, m))
      if (block && started) newline = true
    }
  }
  root.childNodes.forEach((c) => walk(c, {}))
  return formatRich(runs)
}

type Menu = 'size' | 'color' | null

function Tool({ label, active, expanded, onClick, children }: { label: string; active?: boolean; expanded?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={expanded === undefined ? !!active : undefined} aria-expanded={expanded} onClick={onClick}
      className={`w-11 h-11 shrink-0 rounded-[12px] inline-flex items-center justify-center cursor-pointer ${active || expanded ? 'bg-clay-soft text-clay-dark' : 'text-ink-soft hover:bg-sand'}`}>
      {children}
    </button>
  )
}

/** 글자 크기, 색, 굵게, 기울임, 밑줄을 고를 수 있는 입력창. value 는 lib/richtext 의 글 형식이에요. */
export function RichEditor({ label, value, onChange, className = '' }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const last = useRef<string | null>(null)
  const range = useRef<Range | null>(null)
  // 글자를 고르지 않고 크기·색을 누르면 다음에 칠 글자에 적용돼요. 커서가 움직일 때까지 버튼에 보여 줘요.
  const pending = useRef<{ node: Node | null; offset: number; marks: Marks } | null>(null)
  const [menu, setMenu] = useState<Menu>(null)
  const [now, setNow] = useState<Marks>({})

  // 밖에서 글을 불러왔을 때만 내용을 바꿔요. 입력 중에 바꾸면 한글 조합과 커서가 깨져요.
  useEffect(() => {
    if (value === last.current) return
    last.current = value
    box.current!.replaceChildren(...(value ? [toDom(value)] : []))
  }, [value])

  const refresh = useCallback(() => {
    const el = box.current
    const sel = window.getSelection()
    if (!el || !sel?.rangeCount || !el.contains(sel.anchorNode)) return
    range.current = sel.getRangeAt(0).cloneRange()
    const p = pending.current
    if (p && !(sel.isCollapsed && sel.anchorNode === p.node && sel.anchorOffset === p.offset)) pending.current = null
    // 앞에서 끌어 고르면 시작점이 앞 글자 끝에 걸리므로, 고른 범위의 첫 글자 서식을 봐요.
    const r = sel.getRangeAt(0)
    let from: Node = r.startContainer
    if (!r.collapsed) {
      const it = document.createNodeIterator(el, NodeFilter.SHOW_TEXT)
      for (let n = it.nextNode(); n; n = it.nextNode()) {
        if (r.intersectsNode(n) && !(n === r.startContainer && r.startOffset === n.nodeValue!.length)) { from = n; break }
      }
    }
    const chain: Element[] = []
    for (let n: Node | null = from; n && n !== el; n = n.parentNode) if (n instanceof Element) chain.unshift(n)
    const { size, color } = chain.reduce((m, e) => marksOf(e, m), {} as Marks)
    setNow({
      size, color, ...pending.current?.marks,
      b: document.queryCommandState('bold'), i: document.queryCommandState('italic'), u: document.queryCommandState('underline'),
    })
  }, [])

  useEffect(() => {
    document.addEventListener('selectionchange', refresh)
    return () => document.removeEventListener('selectionchange', refresh)
  }, [refresh])

  function emit() {
    last.current = fromDom(box.current!)
    onChange(last.current)
  }

  function run(cmd: string, arg?: string, marks?: Marks) {
    const el = box.current!
    const sel = window.getSelection()!
    if (document.activeElement !== el || !el.contains(sel.anchorNode)) {
      el.focus()
      if (range.current && el.contains(range.current.startContainer)) { sel.removeAllRanges(); sel.addRange(range.current) }
    }
    // execCommand 는 오래된 기능이지만 모든 브라우저가 지원하고, 실행 취소와 한글 입력을 브라우저가 맡아 줘요.
    document.execCommand('styleWithCSS', false, 'false')
    document.execCommand(cmd, false, arg)
    if (marks && sel.isCollapsed) pending.current = { node: sel.anchorNode, offset: sel.anchorOffset, marks: { ...pending.current?.marks, ...marks } }
    setMenu(null)
    emit()
    refresh()
  }

  const pickSize = (key: SizeKey | undefined) => run('fontSize', SIZES.find((s) => s.key === key)?.font ?? DEFAULT_FONT_SIZE, { size: key })
  const pickColor = (key: ColorKey | undefined) => run('foreColor', COLORS.find((c) => c.key === key)?.hex ?? DEFAULT_HEX, { color: key })
  const option = (on: boolean) => `h-11 px-3 rounded-[12px] inline-flex items-center gap-2 cursor-pointer ${on ? 'bg-clay-soft text-clay-dark font-bold' : 'hover:bg-sand'}`

  return (
    <div className="flex flex-col gap-1.5">
      <span id={id} className="text-sm text-ink-soft">{label}</span>
      <div className="rounded-[12px] border border-line-strong bg-paper focus-within:border-clay" onKeyDown={(e) => { if (e.key === 'Escape') setMenu(null) }}>
        {/* 버튼을 눌러도 고른 글자와 휴대폰 자판이 그대로 있도록 포커스를 옮기지 않아요. */}
        <div role="toolbar" aria-label="글자 서식" className="border-b border-line p-1" onMouseDown={(e) => e.preventDefault()}>
          <div className="flex flex-wrap gap-0.5">
            <Tool label="글자 크기" active={!!now.size} expanded={menu === 'size'} onClick={() => setMenu(menu === 'size' ? null : 'size')}><IconTextSize size={21} stroke={2} aria-hidden="true" /></Tool>
            <Tool label="글자 색" active={!!now.color} expanded={menu === 'color'} onClick={() => setMenu(menu === 'color' ? null : 'color')}>
              <IconPalette size={21} stroke={2} aria-hidden="true" className={COLORS.find((c) => c.key === now.color)?.text} />
            </Tool>
            <Tool label="굵게" active={now.b} onClick={() => run('bold')}><IconBold size={21} stroke={2} aria-hidden="true" /></Tool>
            <Tool label="기울임" active={now.i} onClick={() => run('italic')}><IconItalic size={21} stroke={2} aria-hidden="true" /></Tool>
            <Tool label="밑줄" active={now.u} onClick={() => run('underline')}><IconUnderline size={21} stroke={2} aria-hidden="true" /></Tool>
            <Tool label="서식 지우기" onClick={() => run('removeFormat')}><IconClearFormatting size={21} stroke={2} aria-hidden="true" /></Tool>
          </div>
          {menu === 'size' && (
            <div role="group" aria-label="글자 크기 고르기" className="flex flex-wrap items-center gap-1 border-t border-line mt-1 pt-1">
              {[SIZES[0], { key: undefined, label: '보통', cls: 'text-[16px]' }, SIZES[1], SIZES[2]].map((s) => (
                <button key={s.label} type="button" aria-pressed={now.size === s.key} onClick={() => pickSize(s.key)} className={`${option(now.size === s.key)} ${s.cls}`}>{s.label}</button>
              ))}
            </div>
          )}
          {menu === 'color' && (
            <div role="group" aria-label="글자 색 고르기" className="flex flex-wrap items-center gap-1 border-t border-line mt-1 pt-1">
              {[{ key: undefined, label: '기본', dot: 'bg-ink' }, ...COLORS].map((c) => (
                <button key={c.label} type="button" aria-pressed={now.color === c.key} onClick={() => pickColor(c.key)} className={`${option(now.color === c.key)} text-sm`}>
                  <span aria-hidden="true" className={`w-4 h-4 rounded-full ${c.dot}`} />{c.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div ref={box} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-labelledby={id}
          className={`rich-editor px-4 py-3 text-[16px] leading-relaxed whitespace-pre-wrap break-words outline-none min-h-28 max-h-[60vh] overflow-auto ${className}`}
          onInput={emit}
          onFocus={() => setMenu(null)}
          onDrop={(e) => e.preventDefault()}
          onPaste={(e) => {
            // 다른 곳에서 복사한 서식·그림은 빼고 글자만 넣어요.
            e.preventDefault()
            document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n'))
          }} />
      </div>
    </div>
  )
}
