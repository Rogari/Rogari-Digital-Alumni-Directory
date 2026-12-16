import { useEffect, useState } from 'react'
import { members, storage, type ProfilePatch } from '../lib/api'
import { newFileName } from '../lib/image'
import { useMe, useSession } from '../lib/session'
import type { RosterPrefill } from '../lib/types'
import { Button, Card, ErrorText, Modal } from './ui'

type Key = 'photo' | 'company' | 'title' | 'bio' | 'phone' | 'links'
const LABEL: Record<Key, string> = { photo: '사진', company: '직장', title: '직함', bio: '소개·이력', phone: '전화', links: '링크' }

function bioText(p: RosterPrefill) {
  return [p.bio, p.career && `[이력]\n${p.career}`].filter(Boolean).join('\n\n').slice(0, 2000) || null
}

/**
 * 자기소개 자료에서 가져온 내용을 본인이 고르게 합니다.
 * 가져오기 전에는 누구에게도 보이지 않고, 가져온 항목은 '같은 기수만', 전화는 '비공개'로 시작합니다.
 */
export function PrefillCard() {
  const me = useMe()
  const { refresh } = useSession()
  const [p, setP] = useState<RosterPrefill | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [pick, setPick] = useState<Record<Key, boolean>>({ photo: true, company: true, title: true, bio: true, phone: true, links: true })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [confirmDrop, setConfirmDrop] = useState(false)

  useEffect(() => {
    members.myPrefill().then(async (row) => {
      setP(row)
      if (row?.photo_path) setPhotoUrl((await storage.urls([row.photo_path]))[row.photo_path] ?? null)
    }).catch(() => setP(null))
  }, [me.id])

  if (!p) return null
  const values: Record<Key, string | null> = {
    photo: p.photo_path, company: p.company, title: p.title, bio: bioText(p), phone: p.phone,
    links: p.links?.length ? p.links.map((l) => l.url).join(', ') : null,
  }
  const keys = (Object.keys(LABEL) as Key[]).filter((k) => values[k])
  const chosen = keys.filter((k) => pick[k])

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null)
    try { await fn() } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const apply = () => run(async () => {
    const patch: ProfilePatch = {}
    // 이미 직접 적어 둔 값은 덮어쓰지 않아요.
    if (pick.company && p.company && !me.company) patch.company = p.company
    if (pick.title && p.title && !me.title) patch.title = p.title
    if (pick.bio && values.bio && !me.bio) patch.bio = values.bio
    if (pick.phone && p.phone && !me.phone) patch.phone = p.phone
    if (pick.links && p.links?.length && !me.links?.length) patch.links = p.links
    if (pick.photo && p.photo_path && photoUrl && !me.photo_path) {
      const blob = await (await fetch(photoUrl)).blob()
      patch.photo_path = await storage.upload(`profiles/${me.id}/${newFileName()}`, new Blob([blob], { type: 'image/jpeg' }))
    }
    const priv = await members.privacy(me.id)
    if (Object.keys(patch).length) await members.update(me.id, patch)
    await members.setPrivacy(me.id, {
      company: patch.company ? 'cohort' : priv.company,
      title: patch.title ? 'cohort' : priv.title,
      bio: patch.bio ? 'cohort' : priv.bio,
      links: patch.links ? 'cohort' : priv.links,
      phone: patch.phone ? 'private' : priv.phone,
    })
    await members.discardPrefill(p, true)
    setP(null)
    await refresh()
  })

  const drop = () => run(async () => {
    await members.discardPrefill(p, false)
    setP(null); setConfirmDrop(false)
  })

  return (
    <Card tone="sand" className="flex flex-col gap-3">
      <div className="font-bold">자기소개 자료에서 정리해 둔 내용이 있어요</div>
      <p className="m-0 text-sm text-ink-soft leading-relaxed">
        운영진이 {p.source}에서 옮겨 둔 내용입니다. 지금은 아무에게도 보이지 않아요.
        가져올 항목을 고르면 내 프로필에 들어가고, 처음엔 <b>같은 기수만</b> 볼 수 있어요(전화는 <b>비공개</b>). 가져온 뒤 자유롭게 고치거나 공개 범위를 바꿀 수 있어요.
      </p>
      <div className="flex gap-3 items-start">
        {photoUrl && <img src={photoUrl} alt="" className="w-20 h-20 rounded-[12px] object-cover shrink-0" />}
        <ul className="m-0 p-0 list-none flex flex-col gap-1.5 text-sm min-w-0 flex-1">
          {keys.map((k) => (
            <li key={k}>
              <label className="flex gap-2 items-start cursor-pointer">
                <input type="checkbox" className="w-5 h-5 mt-0.5 accent-forest shrink-0" checked={pick[k]} onChange={(e) => setPick({ ...pick, [k]: e.target.checked })} />
                <span className="min-w-0"><b>{LABEL[k]}</b> {k === 'photo' ? '' : <span className="text-ink-soft whitespace-pre-wrap break-words">{(values[k] ?? '').slice(0, 160)}{(values[k]?.length ?? 0) > 160 ? '…' : ''}</span>}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      {!me.optional_consent && <p className="m-0 text-sm text-clay">가져오려면 먼저 아래 "선택 항목 수집·이용"에 동의해 주세요. 지우는 건 동의 없이도 할 수 있어요.</p>}
      <p className="m-0 text-xs text-muted">이미 직접 적어 둔 항목은 덮어쓰지 않아요.</p>
      <ErrorText error={error} />
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || !me.optional_consent || chosen.length === 0} onClick={apply}>{busy ? '처리 중…' : `고른 ${chosen.length}개 가져오기`}</Button>
        <Button variant="outline" disabled={busy} onClick={() => setConfirmDrop(true)}>가져오지 않고 지우기</Button>
      </div>
      <Modal open={confirmDrop} onClose={() => setConfirmDrop(false)} title="정리해 둔 내용을 지울까요?">
        <div className="flex flex-col gap-3">
          <p className="m-0 text-sm">사진과 함께 운영진 보관분도 지워지고, 되돌릴 수 없어요.</p>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setConfirmDrop(false)}>취소</Button>
            <Button disabled={busy} onClick={drop}>지우기</Button>
          </div>
        </div>
      </Modal>
    </Card>
  )
}
