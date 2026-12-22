import { useEffect, useState, type ReactNode } from 'react'
import {
  IconApps, IconBookmark, IconChevronLeft, IconChevronRight, IconCopy, IconDots, IconDotsVertical,
  IconHandFinger, IconHome, IconMenu2, IconPlayerPause, IconPlayerPlay, IconShare2, IconSquarePlus, IconDeviceDesktopDown,
} from '@tabler/icons-react'
import { GUIDE_LABELS, type GuideId } from '../lib/platform'
import { Button } from './ui'

// 설치 방법을 기기별로 한 단계씩, 움직이는 그림과 함께 보여 줘요.
type ScreenId =
  | 'safari-bar' | 'safari-menu' | 'share-sheet' | 'add-confirm-webapp' | 'add-confirm'
  | 'chrome-ios-bar' | 'chrome-android-bar' | 'android-menu' | 'android-confirm'
  | 'samsung-bar' | 'samsung-menu' | 'home-screen' | 'pc-bar' | 'pc-menu' | 'pc-confirm' | 'pc-dock' | 'edge-menu' | 'mac-file-menu' | 'mac-dock-confirm'
type Step = { title: ReactNode; detail?: ReactNode; screen: ScreenId }

const LOGIN = '홈 화면에 생긴 아이콘으로 앱을 열고, 메일로 받은 6자리 코드나 비밀번호로 한 번 더 로그인해요. 알림도 이때 켜요.'

const GUIDES: Record<GuideId, { steps: Step[] }> = {
  'ios-safari': {
    steps: [
      { title: <>주소창 오른쪽의 <b>··· 버튼</b>을 눌러요</>, detail: 'iOS 18 이하에서는 화면 아래 가운데의 공유 버튼을 바로 눌러요. 아이패드는 오른쪽 위에 있어요.', screen: 'safari-bar' },
      { title: <>메뉴에서 <b>공유</b>를 눌러요</>, screen: 'safari-menu' },
      { title: <>목록을 내려 <b>홈 화면에 추가</b>를 눌러요</>, detail: '안 보이면 목록 맨 아래 더 보기를 눌러 찾아요.', screen: 'share-sheet' },
      { title: <><b>웹 앱으로 열기</b>를 켜 두고 <b>추가</b>를 눌러요</>, detail: 'iOS 18 이하에는 이 스위치가 없어요. 오른쪽 위 추가만 누르면 돼요.', screen: 'add-confirm-webapp' },
      { title: <>홈 화면의 앱을 열어 로그인해요</>, detail: LOGIN, screen: 'home-screen' },
    ],
  },
  'ios-chrome': {
    steps: [
      { title: <>주소창 오른쪽의 <b>공유 버튼</b>을 눌러요</>, detail: 'iOS 16.4 이상에서 돼요. 메뉴가 안 보이면 Safari로 해 주세요.', screen: 'chrome-ios-bar' },
      { title: <>목록을 내려 <b>홈 화면에 추가</b>를 눌러요</>, detail: '안 보이면 목록 맨 아래 더 보기를 눌러 찾아요.', screen: 'share-sheet' },
      { title: <>오른쪽 위 <b>추가</b>를 눌러요</>, screen: 'add-confirm' },
      { title: <>홈 화면의 앱을 열어 로그인해요</>, detail: LOGIN, screen: 'home-screen' },
    ],
  },
  android: {
    steps: [
      { title: <>주소창 오른쪽의 <b>메뉴(⋮)</b>를 눌러요</>, detail: '사이트에 앱 설치하기 버튼이 보이면 그걸 눌러도 돼요. 그러면 3단계로 바로 가요.', screen: 'chrome-android-bar' },
      { title: <><b>홈 화면에 추가</b>나 <b>앱 설치</b>를 눌러요</>, screen: 'android-menu' },
      { title: <><b>설치</b>를 눌러요</>, screen: 'android-confirm' },
      { title: <>홈 화면의 앱을 열어 로그인해요</>, detail: LOGIN, screen: 'home-screen' },
    ],
  },
  samsung: {
    steps: [
      { title: <>화면 아래 오른쪽의 <b>메뉴(≡)</b>를 눌러요</>, detail: '주소창에 설치 아이콘이 보이면 그걸 눌러도 돼요.', screen: 'samsung-bar' },
      { title: <><b>현재 페이지 추가</b>에서 <b>홈 화면</b>을 골라요</>, screen: 'samsung-menu' },
      { title: <><b>추가</b>나 <b>설치</b>를 눌러요</>, screen: 'android-confirm' },
      { title: <>홈 화면의 앱을 열어 로그인해요</>, detail: LOGIN, screen: 'home-screen' },
    ],
  },
  'pc-chrome': {
    steps: [
      { title: <>주소창 오른쪽 끝의 <b>설치 아이콘</b>을 눌러요</>, detail: '모니터에 아래 화살표가 있는 아이콘이에요. 그 자리에 "앱에서 열기"가 보이면 이미 설치된 거예요. 그걸 누르면 앱이 열려요. 아이콘이 아직 안 보이면 다음 단계처럼 메뉴에서 설치해요.', screen: 'pc-bar' },
      { title: <>아이콘이 없으면 <b>메뉴(⋮) → 전송, 저장, 공유 → 페이지를 앱으로 설치</b></>, detail: '크롬 버전에 따라 "저장 및 공유", "인공지능학과 동문 설치"라고 보이기도 해요. 웨일도 비슷하게 메뉴에서 앱 설치를 찾아요.', screen: 'pc-menu' },
      { title: <>창이 뜨면 <b>설치</b>를 눌러요</>, screen: 'pc-confirm' },
      { title: <>앱이 새 창으로 열려요</>, detail: '맥은 Launchpad와 응용 프로그램의 Chrome 앱 폴더에 생기고, ⌘+스페이스로 이름을 검색해도 돼요. Dock에 두려면 앱을 연 채 Dock 아이콘을 오른쪽 클릭하고 옵션 → Dock에 유지를 골라요. 윈도우는 바탕화면과 시작 메뉴에 생겨요. 크롬에서 로그인해 두었다면 다시 로그인하지 않아도 돼요.', screen: 'pc-dock' },
    ],
  },
  'pc-edge': {
    steps: [
      { title: <>오른쪽 위 <b>메뉴(···) → 앱 → 이 사이트를 앱으로 설치</b>를 눌러요</>, detail: '주소창 오른쪽에 앱 설치 아이콘이 보이면 그걸 눌러도 돼요.', screen: 'edge-menu' },
      { title: <>창이 뜨면 <b>설치</b>를 눌러요</>, screen: 'pc-confirm' },
      { title: <>앱이 새 창으로 열려요</>, detail: '바탕화면과 시작 메뉴에 생겨요. 작업 표시줄에 고정해 두면 편해요.', screen: 'pc-dock' },
    ],
  },
  'mac-safari': {
    steps: [
      { title: <>위쪽 메뉴 막대에서 <b>파일 → Dock에 추가</b>를 눌러요</>, detail: '맥OS 소노마(14) 이상, Safari 17 이상에서 돼요. 도구 막대의 공유 버튼에서도 Dock에 추가를 찾을 수 있어요.', screen: 'mac-file-menu' },
      { title: <>이름을 확인하고 <b>추가</b>를 눌러요</>, screen: 'mac-dock-confirm' },
      { title: <>Dock의 아이콘으로 열고 한 번 더 로그인해요</>, detail: 'Safari로 만든 앱은 Safari와 로그인 정보를 따로 써요. 메일로 받은 6자리 코드나 비밀번호로 들어오면 돼요.', screen: 'pc-dock' },
    ],
  },
}

/* ---------- 그림 조각 ---------- */
// 눌러야 할 곳: 파란 테두리가 숨 쉬듯 커지고 손가락이 톡 눌러요. 움직임 줄이기를 켠 기기에서는 멈춰 있어요.
function Target({ children, label, className = '' }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <span className={`relative inline-flex items-center justify-center gap-1.5 rounded-[12px] bg-clay text-on-clay font-bold px-3 h-10 ${className}`}>
      <span aria-hidden="true" className="absolute -inset-1 rounded-[14px] border-2 border-clay motion-safe:animate-[install-ring_1.8s_ease-out_infinite]" />
      {children}{label && <span className="text-sm">{label}</span>}
      <IconHandFinger aria-hidden="true" size={30} stroke={2} className="absolute -bottom-7 -right-3 text-ink fill-paper motion-safe:animate-[install-tap_1.8s_ease-in-out_infinite]" />
    </span>
  )
}
const Btn = ({ children }: { children: ReactNode }) => <span className="inline-flex items-center justify-center w-10 h-10 text-muted">{children}</span>
const Url = ({ className = '' }: { className?: string }) => (
  <span className={`flex-1 min-w-0 h-10 rounded-[12px] bg-sand text-xs text-muted flex items-center px-3 truncate ${className}`}>ai-alumni.github.io</span>
)
const Row = ({ children, dim }: { children: ReactNode; dim?: boolean }) => (
  <div className={`flex items-center gap-2.5 h-11 px-3 text-sm ${dim ? 'text-muted' : ''}`}>{children}</div>
)
const Sheet = ({ children }: { children: ReactNode }) => (
  <div className="mt-auto rounded-t-[16px] bg-paper p-2 flex flex-col motion-safe:animate-[install-sheet_0.5s_ease-out]">{children}</div>
)
const Page = () => (
  <div className="flex-1 p-4 flex flex-col gap-2" aria-hidden="true">
    <div className="h-3 w-2/3 rounded bg-line" /><div className="h-3 w-1/2 rounded bg-line" /><div className="h-16 rounded-[12px] bg-line/60 mt-2" />
  </div>
)
const Icon = ({ size = 40 }: { size?: number }) => <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={size} height={size} className="rounded-[10px]" />
const s = { size: 22, stroke: 2, 'aria-hidden': true } as const

function Screen({ id }: { id: ScreenId }) {
  switch (id) {
    case 'safari-bar':
      return <><Page /><div className="bg-paper p-2 pb-8 flex items-center gap-1"><Btn><IconChevronLeft {...s} /></Btn><Url /><Target><IconDots {...s} /></Target></div></>
    case 'safari-menu':
      return <><Page /><Sheet><Row dim><IconBookmark {...s} />북마크 추가</Row><Row dim><IconCopy {...s} />복사</Row><div className="px-1 pb-6"><Target className="w-full justify-start" label="공유"><IconShare2 {...s} /></Target></div></Sheet></>
    case 'share-sheet':
      return <><Page /><Sheet><div className="flex items-center gap-2 px-3 py-2"><Icon size={32} /><span className="text-sm font-bold">인공지능학과 동문</span></div><Row dim><IconCopy {...s} />복사</Row><Row dim><IconBookmark {...s} />읽기 목록에 추가</Row><div className="px-1 pb-6"><Target className="w-full justify-start" label="홈 화면에 추가"><IconSquarePlus {...s} /></Target></div></Sheet></>
    case 'add-confirm-webapp':
    case 'add-confirm':
      return (
        <div className="flex-1 bg-paper p-3 flex flex-col gap-3">
          <div className="flex items-center justify-between text-sm"><span className="text-muted px-2">취소</span><b>홈 화면에 추가</b><Target>추가</Target></div>
          <div className="flex items-center gap-3 rounded-[12px] bg-sand p-3 mt-4"><Icon /><span className="text-sm font-bold">인공지능학과 동문</span></div>
          {id === 'add-confirm-webapp' && (
            <div className="flex items-center justify-between rounded-[12px] bg-sand px-3 h-11 text-sm">웹 앱으로 열기<span className="w-11 h-[26px] rounded-full bg-clay relative"><span className="absolute right-0.5 top-0.5 w-[22px] h-[22px] rounded-full bg-paper" /></span></div>
          )}
        </div>
      )
    case 'chrome-ios-bar':
      return <><div className="bg-paper p-2 flex items-center gap-1"><Url /><Target><IconShare2 {...s} /></Target></div><Page /></>
    case 'chrome-android-bar':
      return <><div className="bg-paper p-2 flex items-center gap-1"><Btn><IconHome {...s} /></Btn><Url /><Target><IconDotsVertical {...s} /></Target></div><Page /></>
    case 'android-menu':
      return (
        <><div className="bg-paper p-2 flex items-center gap-1"><Url /><Btn><IconDotsVertical {...s} /></Btn></div>
          <div className="relative flex-1"><div className="absolute right-2 top-1 w-[78%] rounded-[12px] bg-paper p-1.5 flex flex-col motion-safe:animate-[install-sheet_0.4s_ease-out]">
            <Row dim>새 탭</Row><Row dim><IconBookmark {...s} />북마크</Row><div className="pb-6"><Target className="w-full justify-start" label="홈 화면에 추가"><IconSquarePlus {...s} /></Target></div>
          </div></div></>
      )
    case 'android-confirm':
      return (
        <><Page /><div className="mx-3 mb-6 rounded-[16px] bg-paper p-4 flex flex-col gap-3 motion-safe:animate-[install-sheet_0.4s_ease-out]">
          <b className="text-sm">앱 설치</b>
          <div className="flex items-center gap-3 text-sm"><Icon size={36} />인공지능학과 동문</div>
          <div className="flex justify-end gap-2 text-sm pb-4"><span className="px-3 h-10 inline-flex items-center text-muted">취소</span><Target>설치</Target></div>
        </div></>
      )
    case 'samsung-bar':
      return <><div className="bg-paper p-2 flex"><Url /></div><Page /><div className="bg-paper p-2 pb-8 flex items-center justify-between"><Btn><IconChevronLeft {...s} /></Btn><Btn><IconChevronRight {...s} /></Btn><Btn><IconHome {...s} /></Btn><Btn><IconApps {...s} /></Btn><Target><IconMenu2 {...s} /></Target></div></>
    case 'samsung-menu':
      return <><Page /><Sheet><Row dim><IconBookmark {...s} />북마크</Row><Row><IconSquarePlus {...s} />현재 페이지 추가</Row><div className="px-1 pb-6 pl-8"><Target className="w-full justify-start" label="홈 화면"><IconHome {...s} /></Target></div></Sheet></>
    case 'home-screen':
      return (
        <div className="flex-1 bg-clay-soft p-5 grid grid-cols-4 gap-4 content-start">
          {Array.from({ length: 7 }).map((_, k) => <span key={k} aria-hidden="true" className="aspect-square rounded-[12px] bg-paper/70" />)}
          <span className="flex flex-col items-center gap-1 relative">
            <span className="relative"><Icon size={48} /><span aria-hidden="true" className="absolute -inset-1 rounded-[14px] border-2 border-clay motion-safe:animate-[install-ring_1.8s_ease-out_infinite]" /></span>
            <span className="text-[10px] font-bold text-ink text-center leading-tight">인공지능학과 동문</span>
            <IconHandFinger aria-hidden="true" size={30} stroke={2} className="absolute -bottom-6 -right-2 text-ink fill-paper motion-safe:animate-[install-tap_1.8s_ease-in-out_infinite]" />
          </span>
        </div>
      )
    case 'pc-bar':
      return <><div className="bg-paper p-2 flex items-center gap-1"><Btn><IconChevronLeft {...s} /></Btn><Url /><Target><IconDeviceDesktopDown {...s} /></Target><Btn><IconDotsVertical {...s} /></Btn></div><Page /></>
    case 'pc-menu':
      return (
        <><div className="bg-paper p-2 flex items-center gap-1"><Url /><Btn><IconDotsVertical {...s} /></Btn></div>
          <div className="flex-1 flex flex-col items-end gap-1.5 p-2 text-xs whitespace-nowrap">
            <div className="w-[80%] rounded-[12px] bg-paper p-1 flex flex-col motion-safe:animate-[install-sheet_0.4s_ease-out]">
              <div className="flex items-center h-8 px-2 text-muted">새 탭</div>
              <div className="flex items-center h-8 px-2 rounded-[8px] bg-clay-soft font-bold">전송, 저장, 공유<IconChevronRight {...s} className="ml-auto" /></div>
            </div>
            <div className="w-[80%] rounded-[12px] bg-paper p-1.5 pb-7 flex flex-col motion-safe:animate-[install-sheet_0.5s_ease-out]">
              <Target className="w-full justify-start text-xs" label="페이지를 앱으로 설치"><IconDeviceDesktopDown {...s} /></Target>
            </div>
          </div></>
      )
    case 'edge-menu':
      return (
        <><div className="bg-paper p-2 flex items-center gap-1"><Url /><Btn><IconDots {...s} /></Btn></div>
          <div className="flex-1 flex flex-col items-end gap-1.5 p-2 text-xs whitespace-nowrap">
            <div className="w-[80%] rounded-[12px] bg-paper p-1 flex flex-col motion-safe:animate-[install-sheet_0.4s_ease-out]">
              <div className="flex items-center h-8 px-2 text-muted">새 탭</div>
              <div className="flex items-center h-8 px-2 rounded-[8px] bg-clay-soft font-bold">앱<IconChevronRight {...s} className="ml-auto" /></div>
            </div>
            <div className="w-[80%] rounded-[12px] bg-paper p-1.5 pb-7 flex flex-col motion-safe:animate-[install-sheet_0.5s_ease-out]">
              <Target className="w-full justify-start text-xs" label="이 사이트를 앱으로 설치"><IconApps {...s} /></Target>
            </div>
          </div></>
      )
    case 'mac-file-menu':
      return (
        <><div className="bg-paper px-3 h-8 flex items-center gap-4 text-xs"><b>Safari</b><span className="rounded-[6px] bg-clay-soft px-1.5 font-bold">파일</span><span className="text-muted">편집</span><span className="text-muted">보기</span></div>
          <div className="relative flex-1"><div className="absolute left-10 top-1 w-[65%] whitespace-nowrap rounded-[12px] bg-paper p-1.5 flex flex-col text-xs pb-7 motion-safe:animate-[install-sheet_0.4s_ease-out]">
            <div className="flex items-center h-8 px-2 text-muted">새로운 윈도우</div><div className="flex items-center h-8 px-2 text-muted">공유</div><Target className="w-full justify-start text-xs" label="Dock에 추가…"><IconSquarePlus {...s} /></Target>
          </div></div></>
      )
    case 'mac-dock-confirm':
      return (
        <><Page /><div className="mx-auto mb-6 w-[70%] rounded-[16px] bg-paper p-4 flex flex-col gap-3 motion-safe:animate-[install-sheet_0.4s_ease-out]">
          <b className="text-sm">Dock에 추가</b>
          <div className="flex items-center gap-3 text-sm"><Icon size={32} />인공지능학과 동문</div>
          <div className="flex justify-end gap-2 text-sm pb-4"><span className="px-3 h-10 inline-flex items-center text-muted">취소</span><Target>추가</Target></div>
        </div></>
      )
    case 'pc-dock':
      return (
        <div className="flex-1 flex flex-col justify-end p-3">
          <div className="mx-auto rounded-[16px] bg-paper/80 px-3 py-2 flex items-end gap-3">
            {Array.from({ length: 4 }).map((_, k) => <span key={k} aria-hidden="true" className="w-9 h-9 rounded-[10px] bg-line" />)}
            <span className="relative pb-5"><Icon size={40} /><span aria-hidden="true" className="absolute -inset-1 bottom-4 rounded-[14px] border-2 border-clay motion-safe:animate-[install-ring_1.8s_ease-out_infinite]" />
              <IconHandFinger aria-hidden="true" size={28} stroke={2} className="absolute -bottom-1 -right-3 text-ink fill-paper motion-safe:animate-[install-tap_1.8s_ease-in-out_infinite]" /></span>
          </div>
        </div>
      )
    case 'pc-confirm':
      return (
        <><div className="bg-paper p-2 flex items-center gap-1"><Url /><Btn><IconDeviceDesktopDown {...s} /></Btn></div>
          <div className="relative flex-1"><div className="absolute right-3 top-2 w-[70%] rounded-[12px] bg-paper p-4 flex flex-col gap-3 motion-safe:animate-[install-sheet_0.4s_ease-out]">
            <b className="text-sm">앱을 설치할까요?</b><div className="flex items-center gap-3 text-sm"><Icon size={32} />인공지능학과 동문</div>
            <div className="flex justify-end gap-2 text-sm pb-4"><span className="px-3 h-10 inline-flex items-center text-muted">취소</span><Target>설치</Target></div>
          </div></div></>
      )
  }
}

/** 기기 모양 틀 안에 화면을 그려요. 단계가 바뀌면 다시 그려서 움직임이 처음부터 나와요. */
function DeviceMock({ screen, desktop }: { screen: ScreenId; desktop?: boolean }) {
  return (
    <div aria-hidden="true" className={`mx-auto bg-ink/90 p-2 ${desktop ? 'w-full max-w-[420px] aspect-[4/3] rounded-[16px]' : 'w-[240px] h-[440px] rounded-[32px]'}`}>
      <div key={screen} className={`w-full h-full bg-cream overflow-hidden flex flex-col ${desktop ? 'rounded-[10px]' : 'rounded-[26px]'}`}>
        <Screen id={screen} />
      </div>
    </div>
  )
}

/** 단계 목록 + 그림. 단계를 누르면 그림이 바뀌고, 재생을 누르면 차례로 넘어가요. */
export function StepPlayer({ guide }: { guide: GuideId }) {
  const { steps } = GUIDES[guide]
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (!playing) return
    const t = window.setTimeout(() => setI((k) => (k + 1) % steps.length), 3200)
    return () => window.clearTimeout(t)
  }, [playing, i, steps.length])
  const step = steps[Math.min(i, steps.length - 1)]
  return (
    <div className="grid md:grid-cols-[280px_1fr] gap-6 items-start">
      <div className="flex flex-col gap-3">
        <DeviceMock screen={step.screen} desktop={guide.startsWith('pc') || guide === 'mac-safari'} />
        <div className="flex justify-center gap-2">
          <Button variant="outline" size="sm" aria-label="이전 단계" onClick={() => { setPlaying(false); setI((k) => (k - 1 + steps.length) % steps.length) }}><IconChevronLeft {...s} /></Button>
          <Button variant="outline" size="sm" onClick={() => setPlaying(!playing)}>{playing ? <><IconPlayerPause {...s} />멈춤</> : <><IconPlayerPlay {...s} />차례로 보기</>}</Button>
          <Button variant="outline" size="sm" aria-label="다음 단계" onClick={() => { setPlaying(false); setI((k) => (k + 1) % steps.length) }}><IconChevronRight {...s} /></Button>
        </div>
      </div>
      <ol className="m-0 p-0 list-none flex flex-col gap-2" aria-label={`${GUIDE_LABELS[guide]} 설치 단계`}>
        {steps.map((st, k) => (
          <li key={k}>
            <button type="button" aria-current={k === i ? 'step' : undefined} onClick={() => { setPlaying(false); setI(k) }}
              className={`w-full text-left rounded-[12px] p-4 flex gap-3 cursor-pointer transition-colors ${k === i ? 'bg-clay-soft' : 'bg-paper hover:bg-sand'}`}>
              <span className={`shrink-0 w-8 h-8 rounded-full inline-flex items-center justify-center text-sm font-bold ${k === i ? 'bg-clay text-on-clay' : 'bg-sand text-ink-soft'}`}>{k + 1}</span>
              <span className="flex flex-col gap-1">
                <span className="text-[16px] text-ink leading-snug">{st.title}</span>
                {st.detail && <span className="text-sm text-muted leading-relaxed">{st.detail}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
