import { useMemo } from 'react'
import { COLORS, parseRich, SIZES, type Marks } from '../lib/richtext'

function cls(m: Marks) {
  return [
    m.b && 'font-bold', m.i && 'italic', m.u && 'underline',
    SIZES.find((s) => s.key === m.size)?.cls, COLORS.find((c) => c.key === m.color)?.text,
  ].filter(Boolean).join(' ')
}

/** 서식이 있는 글을 보여 줘요. 줄바꿈이 보이도록 whitespace-pre-wrap 안에서 써요. */
export function RichText({ text }: { text: string }) {
  const runs = useMemo(() => parseRich(text), [text])
  return <>{runs.map((r, i) => <span key={i} className={cls(r.marks) || undefined}>{r.text}</span>)}</>
}
