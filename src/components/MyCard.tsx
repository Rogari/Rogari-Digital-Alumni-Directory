import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { Member, Privacy, Program, Visibility } from '../lib/types'
import { fmtPrograms } from '../lib/format'
import { Button, Modal, Tag } from './ui'

const SCOPE: Record<Visibility, string> = { all: '전체 동문 공개', cohort: '같은 기수', private: '' }

/** 회원만 열 수 있는 내 프로필 주소. 로그인하지 않은 사람은 로그인 화면으로 가요. */
export function profileUrl(id: string) {
  return `${window.location.origin}${import.meta.env.BASE_URL}#/members/${id}`
}

/**
 * 내 명함 (DESIGN.md 4.1, 결정 3B): QR에는 회원 전용 프로필 링크만 담아요.
 * 연락처 파일(vCard)은 담지 않아요. 상대가 링크를 열면 내 공개 범위대로만 보여요.
 */
export function MyCard({ me, programs, privacy, open, onClose }: { me: Member; programs?: Program[] | null; privacy: Privacy | null; open: boolean; onClose: () => void }) {
  const url = profileUrl(me.id)
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!open) return
    QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#13233F', light: '#FCFDFE' } /* QR은 다크 모드에서도 밝은 바탕이어야 읽혀요 */ })
      .then(setQr).catch(() => setQr(''))
  }, [open, url])

  const rows: { label: string; v?: Visibility; has: boolean }[] = [
    { label: '이메일', v: privacy?.email, has: !!me.email },
    { label: '회사·직함', v: privacy?.company, has: !!(me.company || me.title) },
    { label: '전화번호', v: privacy?.phone, has: !!me.phone },
  ]

  return (
    <Modal open={open} onClose={onClose} title="내 명함">
      <div className="flex flex-col gap-4">
        <div className="bg-night text-white rounded-[16px] p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 text-sm text-night-muted">
            <span>인공지능학과 동문</span><span>{fmtPrograms(programs, me.cohort)}</span>
          </div>
          <div>
            <div className="font-display font-bold text-[23px]">{me.name}</div>
            {(me.company || me.title) && <div className="text-[15px] text-night-muted">{[me.company, me.title].filter(Boolean).join(', ')}</div>}
          </div>
          {me.fields.length > 0 && <div className="flex flex-wrap gap-1.5">{me.fields.slice(0, 4).map((f) => <Tag key={f}>{f}</Tag>)}</div>}
        </div>
        {qr
          ? <div className="mx-auto w-56 h-56 rounded-[12px] overflow-hidden [&_svg]:w-full [&_svg]:h-full" role="img" aria-label="내 프로필 링크 QR 코드" dangerouslySetInnerHTML={{ __html: qr }} />
          : <div className="mx-auto w-56 h-56 rounded-[12px] bg-sand" aria-hidden="true" />}
        <p className="m-0 text-sm text-ink-soft text-center">동문 수첩 회원만 열 수 있는 내 프로필 링크예요.</p>
        <ul className="m-0 p-0 list-none flex flex-col bg-sand rounded-[12px] px-4">
          {rows.map((r) => (
            <li key={r.label} className="flex justify-between gap-3 py-2.5 border-t border-line first:border-t-0 text-sm">
              <span>{r.label}</span>
              <span className="text-ink-soft">{!r.has ? '입력하지 않았어요' : !r.v || r.v === 'private' ? '비공개라 빠져요' : `보여요, ${SCOPE[r.v]}`}</span>
            </li>
          ))}
        </ul>
        <Button variant="outline" onClick={() => { void navigator.clipboard?.writeText(url).then(() => setCopied(true)) }}>{copied ? '복사했어요' : '링크 복사'}</Button>
      </div>
    </Modal>
  )
}
