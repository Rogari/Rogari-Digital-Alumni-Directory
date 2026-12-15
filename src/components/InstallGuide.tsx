import { useEffect, useState, type ReactNode } from 'react'
import { externalOpenUrl, type GuideKind, type Platform } from '../lib/platform'
import { Button } from './ui'

// 기기·브라우저마다 다른 설치 방법을 그림과 화살표로 한 단계씩 보여 줘요.
type Arrow = 'bottom-center' | 'bottom-right' | 'top-right' | null
type Step = { text: ReactNode; art: ReactNode; arrow?: Arrow }

/* ---------- 작은 그림 조각 ---------- */
const Hi = ({ children, round }: { children: ReactNode; round?: boolean }) => (
  <span className={`relative inline-flex items-center justify-center bg-clay text-white ring-4 ring-clay/30 animate-pulse ${round ? 'rounded-full w-9 h-9' : 'rounded-[10px] px-3 h-9'} font-bold`}>{children}</span>
)
const Dim = ({ children }: { children: ReactNode }) => <span className="inline-flex items-center justify-center w-9 h-9 text-muted">{children}</span>
const Frame = ({ children, top }: { children: ReactNode; top?: boolean }) => (
  <div className={`w-full max-w-[300px] mx-auto rounded-[20px] bg-sand border border-line p-3 flex flex-col gap-2 ${top ? '' : 'justify-end'} min-h-[112px]`}>{children}</div>
)
const ShareIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" /></svg>
)
const PlusSquare = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8M8 12h8" /></svg>
)
const Dots = ({ vertical }: { vertical?: boolean }) => <span className="text-xl leading-none font-extrabold">{vertical ? '⋮' : '···'}</span>
const Url = () => <span className="flex-1 h-9 rounded-full bg-paper border border-line text-xs text-muted flex items-center px-3 truncate">rogari.github.io</span>

const art = {
  safari26: <Frame><div className="flex items-center gap-2"><Dim>‹</Dim><Url /><Hi round><Dots /></Hi></div></Frame>,
  safariOld: <Frame><div className="flex items-center justify-between px-1"><Dim>‹</Dim><Dim>›</Dim><Hi round><ShareIcon /></Hi><Dim>▢</Dim><Dim>⧉</Dim></div></Frame>,
  ipad: <Frame top><div className="flex items-center gap-2"><Url /><Hi round><ShareIcon /></Hi><Dim>+</Dim></div></Frame>,
  menuShare: <Frame><div className="rounded-[14px] bg-paper p-1.5 flex flex-col text-sm"><span className="px-3 py-2 text-muted">북마크 추가</span><Hi><span className="flex items-center gap-2"><ShareIcon />공유</span></Hi></div></Frame>,
  sheetAdd: <Frame><div className="rounded-[14px] bg-paper p-1.5 flex flex-col text-sm"><span className="px-3 py-2 text-muted">복사</span><span className="px-3 py-2 text-muted">읽기 목록에 추가</span><Hi><span className="flex items-center gap-2"><PlusSquare />홈 화면에 추가</span></Hi></div></Frame>,
  confirmIos: <Frame top><div className="flex items-center justify-between text-sm"><span className="text-muted">취소</span><b>홈 화면에 추가</b><Hi>추가</Hi></div><div className="flex items-center justify-between rounded-[12px] bg-paper px-3 py-2 text-sm"><span>웹 앱으로 열기</span><span className="w-10 h-6 rounded-full bg-forest relative"><span className="absolute right-0.5 top-0.5 w-5 h-5 rounded-full bg-white" /></span></div></Frame>,
  confirmIosOld: <Frame top><div className="flex items-center justify-between text-sm"><span className="text-muted">취소</span><b>홈 화면에 추가</b><Hi>추가</Hi></div><div className="flex items-center gap-2 rounded-[12px] bg-paper px-3 py-2 text-sm"><img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={28} height={28} />인공지능학과 동문</div></Frame>,
  chromeTop: <Frame top><div className="flex items-center gap-2"><Url /><Hi round><ShareIcon /></Hi></div></Frame>,
  androidTop: <Frame top><div className="flex items-center gap-2"><Url /><Dim>⧉</Dim><Hi round><Dots vertical /></Hi></div></Frame>,
  samsungBottom: <Frame><div className="flex items-center justify-between px-1"><Dim>‹</Dim><Dim>›</Dim><Dim>⌂</Dim><Dim>⧉</Dim><Hi round>≡</Hi></div></Frame>,
  androidMenu: <Frame><div className="rounded-[14px] bg-paper p-1.5 flex flex-col text-sm"><span className="px-3 py-2 text-muted">새 탭</span><span className="px-3 py-2 text-muted">북마크</span><Hi><span className="flex items-center gap-2"><PlusSquare />홈 화면에 추가 · 앱 설치</span></Hi></div></Frame>,
  confirmAndroid: <Frame top><div className="text-sm font-bold">앱 설치</div><div className="flex items-center gap-2 text-sm"><img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={32} height={32} />인공지능학과 동문</div><div className="flex justify-end gap-2 text-sm"><span className="px-3 py-2 text-muted">취소</span><Hi>설치</Hi></div></Frame>,
  macMenu: <Frame top><div className="flex gap-4 text-sm"><span className="text-muted">Safari</span><Hi>파일</Hi><span className="text-muted">편집</span></div><div className="rounded-[12px] bg-paper px-3 py-2 text-sm font-bold">Dock에 추가…</div></Frame>,
  inapp: <Frame><div className="flex items-center gap-2"><Url /><Hi round><Dots /></Hi></div><div className="rounded-[12px] bg-paper px-3 py-2 text-sm font-bold text-right">다른 브라우저로 열기</div></Frame>,
}

const LOGIN_NOTE = '설치한 앱을 처음 열면 한 번 더 로그인해 주세요. 메일로 받은 6자리 코드나 비밀번호로 들어오면 돼요.'

function stepsFor(kind: GuideKind, p: Platform): Step[] {
  switch (kind) {
    case 'ios-safari': {
      const ipad = p.os === 'ipados'
      const v26 = p.safariMajor >= 26
      const first: Step = ipad
        ? { text: <>오른쪽 위의 <b>공유 버튼</b>을 눌러요.</>, art: art.ipad, arrow: 'top-right' }
        : v26
          ? { text: <>주소창 오른쪽의 <b>··· 버튼</b>을 눌러요.</>, art: art.safari26, arrow: 'bottom-right' }
          : { text: <>화면 아래 가운데의 <b>공유 버튼</b>을 눌러요.</>, art: art.safariOld, arrow: 'bottom-center' }
      return [
        first,
        ...(v26 && !ipad ? [{ text: <>메뉴에서 <b>공유</b>를 눌러요.</>, art: art.menuShare }] : []),
        { text: <>목록을 아래로 내려 <b>홈 화면에 추가</b>를 눌러요. 안 보이면 맨 아래 <b>더 보기</b>에 있어요.</>, art: art.sheetAdd },
        { text: <>{v26 && <><b>웹 앱으로 열기</b>가 켜져 있는지 보고, </>}오른쪽 위 <b>추가</b>를 누르면 끝이에요. {LOGIN_NOTE}</>, art: v26 ? art.confirmIos : art.confirmIosOld },
      ]
    }
    case 'ios-chrome':
      return [
        { text: <>주소창 오른쪽의 <b>공유 버튼</b>을 눌러요.</>, art: art.chromeTop, arrow: 'top-right' },
        { text: <><b>홈 화면에 추가</b>를 눌러요. 안 보이면 목록 맨 아래 <b>더 보기</b>에 있어요.</>, art: art.sheetAdd },
        { text: <>오른쪽 위 <b>추가</b>를 누르면 끝이에요. {LOGIN_NOTE}</>, art: art.confirmIosOld },
      ]
    case 'ios-other':
      return [
        { text: <>브라우저 메뉴에서 <b>공유</b>를 눌러요. Safari에서 열면 더 쉬워요.</>, art: art.chromeTop },
        { text: <><b>홈 화면에 추가</b>를 누르고 <b>추가</b>를 눌러요. {LOGIN_NOTE}</>, art: art.sheetAdd },
      ]
    case 'android-manual': {
      const samsung = p.browser === 'samsung'
      return [
        samsung
          ? { text: <>화면 아래 오른쪽의 <b>메뉴(≡)</b>를 눌러요.</>, art: art.samsungBottom, arrow: 'bottom-right' }
          : { text: <>주소창 오른쪽의 <b>메뉴(⋮)</b>를 눌러요.</>, art: art.androidTop, arrow: 'top-right' },
        { text: <><b>홈 화면에 추가</b>나 <b>앱 설치</b>를 눌러요.</>, art: art.androidMenu },
        { text: <><b>설치</b>를 누르면 홈 화면에 아이콘이 생겨요.</>, art: art.confirmAndroid },
      ]
    }
    case 'mac-safari':
      return [{ text: <>위쪽 메뉴 막대에서 <b>파일 → Dock에 추가</b>를 고르고 <b>추가</b>를 눌러요.</>, art: art.macMenu }]
    case 'inapp':
      return [{ text: <>오른쪽 위나 아래의 <b>··· 메뉴</b>에서 <b>Safari로 열기</b>나 <b>다른 브라우저로 열기</b>를 눌러요.</>, art: art.inapp }]
    default:
      return []
  }
}

/* ---------- 화면 가장자리에서 진짜 버튼을 가리키는 화살표 ---------- */
function EdgeArrow({ at }: { at: Exclude<Arrow, null> }) {
  const pos = at === 'top-right' ? 'top-2 right-4' : at === 'bottom-right' ? 'bottom-3 right-5' : 'bottom-3 left-1/2 -translate-x-1/2'
  const up = at === 'top-right'
  return (
    <div aria-hidden="true" className={`fixed z-[60] pointer-events-none ${pos}`}>
      <div className={`flex flex-col items-center gap-1 ${up ? 'animate-[nudge-up_1s_ease-in-out_infinite]' : 'animate-[nudge-down_1s_ease-in-out_infinite]'}`}>
        {!up && <span className="px-2.5 py-1 rounded-full bg-clay text-white text-xs font-bold shadow-lg">여기를 눌러요</span>}
        <svg width="44" height="44" viewBox="0 0 24 24" className={`drop-shadow-lg ${up ? 'rotate-180' : ''}`}><path d="M12 21l-7-8h4.5V3h5v10H19z" fill="#5B4CF0" stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" /></svg>
        {up && <span className="px-2.5 py-1 rounded-full bg-clay text-white text-xs font-bold shadow-lg">여기를 눌러요</span>}
      </div>
    </div>
  )
}

/* ---------- 단계별 안내 시트 ---------- */
export function InstallGuideSheet({ kind, platform, onClose }: { kind: GuideKind; platform: Platform; onClose: () => void }) {
  const steps = stepsFor(kind, platform)
  const [i, setI] = useState(0)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const step = steps[i]
  if (!step) return null
  const last = i === steps.length - 1
  return (
    <>
      <div className="fixed inset-0 z-40 bg-night/40" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="홈 화면에 추가하는 방법"
        className="fixed z-50 inset-x-3 top-1/2 -translate-y-1/2 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[420px] rounded-[28px] bg-paper p-6 flex flex-col gap-4 shadow-2xl break-keep">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-clay-dark">{steps.length > 1 ? `${i + 1} / ${steps.length}단계` : '설치 방법'}</span>
          <button type="button" onClick={onClose} className="text-muted text-sm font-bold cursor-pointer" aria-label="닫기">닫기</button>
        </div>
        {step.art}
        <p className="m-0 text-[16px] leading-7 min-h-[56px]">{step.text}</p>
        <div className="flex gap-2">
          {i > 0 && <Button variant="outline" className="flex-1" onClick={() => setI(i - 1)}>이전</Button>}
          <Button variant="dark" className="flex-1" onClick={() => (last ? onClose() : setI(i + 1))}>{last ? '알겠어요' : '다음'}</Button>
        </div>
        {steps.length > 1 && (
          <div className="flex justify-center gap-1.5" aria-hidden="true">
            {steps.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-6 bg-clay' : 'w-1.5 bg-line-strong'}`} />)}
          </div>
        )}
      </div>
      {step.arrow && <EdgeArrow at={step.arrow} />}
    </>
  )
}

/* ---------- 앱 안 브라우저(카카오톡 등)에서 바깥 브라우저로 ---------- */
export function OpenInBrowserActions({ platform }: { platform: Platform }) {
  const [copied, setCopied] = useState(false)
  const ext = externalOpenUrl(platform)
  const label = platform.os === 'ios' || platform.os === 'ipados' ? 'Safari로 열기' : '크롬으로 열기'
  const copy = async () => {
    try { await navigator.clipboard.writeText(window.location.href.split('#')[0]); setCopied(true) } catch { /* 복사가 막힌 앱도 있어요 */ }
  }
  return (
    <div className="flex flex-wrap gap-2">
      {ext && <Button variant="dark" onClick={() => { window.location.href = ext }}>{label}</Button>}
      <Button variant={ext ? 'outline' : 'dark'} onClick={copy}>{copied ? '주소를 복사했어요' : '주소 복사하기'}</Button>
    </div>
  )
}
