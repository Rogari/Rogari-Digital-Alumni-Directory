import { useState } from 'react'
import { admin, groups } from '../lib/api'
import type { Group } from '../lib/types'
import { Button, ErrorText, Input, Modal, Spinner, useAsync } from './ui'

type Props = { group: Pick<Group, 'id' | 'name'>; onClose: () => void; onDone: () => void }

/** 소모임 닫기 확인 창 (모임장, 관리자) */
export function CloseGroupModal({ group, onClose, onDone }: Props) {
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  async function submit() {
    setBusy(true); setError(null)
    try { await groups.close(group.id); onDone() } catch (e) { setError(e); setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="소모임 닫기">
      <div className="flex flex-col gap-3">
        <p className="m-0"><b>{group.name}</b> 소모임을 닫을까요?</p>
        <ul className="m-0 pl-5 list-disc text-sm text-ink-soft leading-relaxed">
          <li>소모임 목록에서 빠지고, 멤버에게 닫았다는 알림이 가요.</li>
          <li>멤버는 지난 글과 사진을 계속 볼 수 있어요.</li>
          <li>다가오는 소모임 일정은 홈과 모임 일정에서 빠져요.</li>
          <li>새 글, 댓글, 일정, 참석 응답, 가입은 할 수 없어요.</li>
          <li>기다리던 가입 신청과 초대는 지워져요.</li>
          <li>다시 여는 것은 관리자만 할 수 있어요.</li>
        </ul>
        <ErrorText error={error} />
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose}>취소</Button>
          <Button variant="danger" className="flex-1" disabled={busy} onClick={submit}>소모임 닫기</Button>
        </div>
      </div>
    </Modal>
  )
}

/** 소모임 완전 삭제 확인 창 (관리자). 이름을 똑같이 적어야 지울 수 있어요. */
export function DeleteGroupModal({ group, onClose, onDone }: Props) {
  const contents = useAsync(() => admin.groupContents(group.id), [group.id])
  const [text, setText] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const c = contents.data
  async function submit() {
    setBusy(true); setError(null)
    try { await admin.deleteGroup(group.id); onDone() } catch (e) { setError(e); setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="소모임 완전히 삭제">
      {contents.loading ? <Spinner /> : !c ? <ErrorText error={contents.error} /> : (
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); submit() }}>
          <p className="m-0"><b>{group.name}</b> 소모임과 아래 내용이 모두 지워지고 되돌릴 수 없어요.</p>
          <p className="m-0 bg-sand rounded-[12px] px-4 py-3 text-sm">글 {c.posts}개 · 댓글 {c.comments}개 · 사진 {c.photos}장 · 일정 {c.events}개 · 멤버 {c.members}명의 가입 기록</p>
          <label className="flex flex-col gap-1.5 text-sm text-ink-soft">
            <span>계속하려면 소모임 이름 <b className="text-ink">{group.name}</b>을(를) 똑같이 적어 주세요.</span>
            <Input value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
          </label>
          <ErrorText error={error} />
          <Button variant="danger" disabled={busy || text.trim() !== group.name.trim()}>{busy ? '지우는 중…' : '완전히 삭제'}</Button>
        </form>
      )}
    </Modal>
  )
}
