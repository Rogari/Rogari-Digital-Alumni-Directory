import { useState } from 'react'
import type { ConsentChoice } from '../lib/types'

/** 약관·처리방침 전문은 새 탭에서 열어 입력하던 내용이 사라지지 않게 합니다. */
function Doc({ to, children }: { to: 'terms' | 'privacy'; children: string }) {
  return <a href={`#/${to}`} target="_blank" rel="noopener" className="text-sm shrink-0">{children}</a>
}

function Row({ checked, onChange, label, required, doc, children }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; required: boolean
  doc?: 'terms' | 'privacy'; children?: React.ReactNode
}) {
  return (
    <div className="py-3 border-t border-line first:border-t-0">
      <div className="flex items-start gap-2">
        <label className="flex items-start gap-2.5 flex-1 cursor-pointer text-[15px]">
          <input type="checkbox" className="w-5 h-5 mt-0.5 accent-forest shrink-0" checked={checked} onChange={(e) => onChange(e.target.checked)} />
          <span><b className={required ? 'text-clay-dark' : 'text-muted'}>[{required ? '필수' : '선택'}]</b> {label}</span>
        </label>
        {doc && <Doc to={doc}>전문 보기</Doc>}
      </div>
      {children && <div className="mt-2 ml-7 text-[13px] text-ink-soft leading-relaxed">{children}</div>}
    </div>
  )
}

/** 법정 고지 4가지(목적, 항목, 보유 기간, 거부할 권리와 불이익)를 동의 바로 옆에 보여 줍니다. */
function Notice({ rows }: { rows: [string, string][] }) {
  return (
    <table className="w-full border-collapse text-[13px]">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}><th className="text-left font-bold align-top pr-2 py-0.5 whitespace-nowrap">{k}</th><td className="py-0.5">{v}</td></tr>
        ))}
      </tbody>
    </table>
  )
}

export function ConsentForm({ value, onChange, hasOptionalData = false }: {
  value: ConsentChoice; onChange: (v: ConsentChoice) => void; hasOptionalData?: boolean
}) {
  const [open, setOpen] = useState(false)
  const all = value.terms && value.privacy && value.age14 && value.optional
  const set = (k: keyof ConsentChoice) => (v: boolean) => onChange({ ...value, [k]: v })
  return (
    <div className="bg-sand rounded-[16px] px-4 py-2">
      <label className="flex items-center gap-2.5 py-3 cursor-pointer font-bold text-[16px]">
        <input type="checkbox" className="w-5 h-5 accent-forest" checked={all}
          onChange={(e) => onChange({ terms: e.target.checked, privacy: e.target.checked, age14: e.target.checked, optional: e.target.checked })} />
        모두 동의해요 <span className="font-normal text-sm text-muted">(선택 항목 포함)</span>
      </label>
      <div className="border-t border-line-strong">
        <Row required checked={value.age14} onChange={set('age14')} label="만 14세 이상이에요" />
        <Row required checked={value.terms} onChange={set('terms')} label="이용약관에 동의해요" doc="terms">
          동문끼리 쓰는 비영리 사이트예요. 글과 사진의 책임은 올린 사람에게 있고, 명예훼손·개인정보 노출·저작권 침해 글은 신고를 받으면 가려질 수 있어요.
        </Row>
        <Row required checked={value.privacy} onChange={set('privacy')} label="개인정보 수집·이용에 동의해요" doc="privacy">
          <Notice rows={[
            ['목적', '동문 본인 확인, 회원 관리, 동문 명부와 커뮤니티(게시판, 일정, 소모임) 제공'],
            ['항목', '이름, 기수, 이메일(로그인·연락용), 본인 확인 방법, 접속에 필요한 로그인 기록'],
            ['공개', '이름, 기수는 승인된 동문에게 보여요. 그 밖의 항목은 직접 고른 범위에만 보여요'],
            ['보유 기간', '탈퇴할 때까지. 탈퇴하면 바로 지워요. 동문 명단에 있는 이름, 기수, 과정, 이메일은 동문 확인을 위해 남고, 요청하면 지워요. 프로필 변경 이력은 분쟁 대응을 위해 1년(탈퇴 후에는 30일) 보관해요'],
            ['거부할 권리', '동의하지 않을 수 있어요. 다만 동문 확인을 할 수 없어 가입할 수 없어요'],
          ]} />
        </Row>
        <Row required={false} checked={value.optional} onChange={set('optional')} label="선택 항목 수집·이용에 동의해요">
          <Notice rows={[
            ['목적', '동문 간 연락, 경력·연구 교류, 멘토링 연결'],
            ['항목', '프로필 사진, 전화번호, 직장, 직함, 연구·관심 분야, 소개, 외부 링크, 멘토 가능 여부'],
            ['보유 기간', '동의를 거두거나 탈퇴할 때까지'],
            ['거부할 권리', '동의하지 않아도 가입과 이용에 아무 불이익이 없어요. 이 항목들만 입력할 수 없어요'],
          ]} />
          {!value.optional && hasOptionalData && (
            <p className="m-0 mt-2 text-clay-dark font-bold">동의하지 않으면 지금 입력해 둔 사진, 연락처, 직장 등이 지워져요.</p>
          )}
        </Row>
      </div>
      <button type="button" className="text-sm text-muted cursor-pointer pb-3" onClick={() => setOpen(!open)}>
        {open ? '안내 접기' : '맡기는 곳(위탁·국외 이전) 안내 보기'}
      </button>
      {open && (
        <p className="m-0 pb-3 text-[13px] text-ink-soft leading-relaxed">
          회원 정보는 Supabase(서버: 대한민국 서울 리전, 미국 회사)에 저장되고, 로그인·인증 메일은 Google(Gmail, 미국)을 통해 보내요.
          사이트 화면은 GitHub Pages(미국)에서 내려받아요. 자세한 내용은 개인정보 처리방침에 있어요.
        </p>
      )}
    </div>
  )
}
