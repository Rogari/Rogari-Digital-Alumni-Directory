import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconAlertCircle, IconBrandChrome, IconBrandSafari, IconChevronRight, IconDots, IconShare2 } from '@tabler/icons-react'
import { detectPlatform, useInstallPrompt } from '../lib/platform'
import { OpenInBrowserActions } from './OpenInBrowser'
import { Button } from './ui'

// 홈 화면에 앱으로 설치하도록 안내하는 카드. 기기에 맞는 짧은 안내와 '더보기'(그림 안내 페이지)를 보여 줘요.
const LATER_KEY = 'install-card-later'
const LATER_DAYS = 14
const laterActive = () => Date.now() < Number(localStorage.getItem(LATER_KEY) ?? 0)
const ic = { size: 18, stroke: 2, className: 'inline -mt-0.5 mx-0.5' } as const

export function InstallCard({ className = '' }: { className?: string }) {
  const platform = useMemo(() => detectPlatform(), [])
  const { canInstall, justInstalled, install } = useInstallPrompt()
  const [hidden, setHidden] = useState(laterActive)
  const ios = platform.os === 'ios' || platform.os === 'ipados'

  // 이미 앱으로 열었으면 보여 주지 않아요. PC에서도 보여서 '더보기'로 안내 페이지를 열 수 있어요.
  if (hidden || justInstalled || platform.standalone) return null

  const later = () => {
    localStorage.setItem(LATER_KEY, String(Date.now() + LATER_DAYS * 86400000))
    setHidden(true)
  }
  const safari = (
    <div className="rounded-[12px] bg-paper p-4 flex flex-col gap-2">
      <b className="flex items-center gap-1.5"><IconBrandSafari size={20} stroke={2} aria-hidden="true" />Safari</b>
      <ol className="m-0 pl-5 list-decimal text-[15px] leading-7">
        <li>주소창 오른쪽 <IconDots {...ic} aria-label="더 보기 버튼" /> 버튼 → <b>공유</b><span className="text-muted text-sm"> (iOS 18 이하는 아래 가운데 공유 버튼 <IconShare2 {...ic} aria-label="공유" />)</span></li>
        <li><b>홈 화면에 추가</b> → <b>추가</b></li>
      </ol>
    </div>
  )
  const chrome = (
    <div className="rounded-[12px] bg-paper p-4 flex flex-col gap-2">
      <b className="flex items-center gap-1.5"><IconBrandChrome size={20} stroke={2} aria-hidden="true" />크롬</b>
      <ol className="m-0 pl-5 list-decimal text-[15px] leading-7">
        <li>주소창 오른쪽 공유 버튼 <IconShare2 {...ic} aria-label="공유" /></li>
        <li><b>홈 화면에 추가</b> → <b>추가</b><span className="text-muted text-sm"> (iOS 16.4 이상)</span></li>
      </ol>
    </div>
  )

  return (
    <section className={`rounded-[16px] p-5 md:p-7 bg-sand border-2 border-mark-red flex flex-col gap-4 break-keep ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={48} height={48} className="rounded-[12px] shrink-0 hidden sm:block" />
          <div>
            {/* 눈에 띄게: 붉은 글씨로, 카드가 처음 보일 때 세 번만 깜빡여요. 계속 깜빡이면 읽기 어려워서 멈춰요 */}
            <div className="font-bold text-lg text-mark-red flex items-center gap-2 motion-safe:animate-[install-blink_1s_ease-in-out_3]">
              <IconAlertCircle size={22} stroke={2} aria-hidden="true" className="shrink-0" />
              {platform.inApp ? 'Safari나 크롬에서 열어 주세요' : '홈 화면에 앱으로 두세요'}
            </div>
            <p className="m-0 mt-1 text-sm text-ink-soft">
              {platform.inApp ? '카카오톡 같은 앱 안에서는 설치할 수 없어요. 바깥 브라우저에서 열면 설치할 수 있어요.' : '앱처럼 아이콘을 눌러 바로 열고, 새 소식 알림도 받을 수 있어요. 앱스토어 없이 무료예요.'}
            </p>
          </div>
        </div>
        <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" onClick={later}>나중에</Button>
      </div>

      {platform.inApp ? <OpenInBrowserActions platform={platform} />
        : canInstall ? <div><Button onClick={install}>앱 설치하기</Button></div>
          : ios ? (platform.browser === 'chrome' ? chrome : safari)
            : platform.os !== 'android' ? <p className="m-0 text-[15px]">{
              platform.os === 'mac' && platform.browser === 'safari' ? <>위쪽 메뉴 막대에서 <b>파일 → Dock에 추가</b> → <b>추가</b></>
                : platform.browser === 'edge' ? <>오른쪽 위 <b>메뉴(···) → 앱 → 이 사이트를 앱으로 설치</b></>
                  : <>주소창 오른쪽 끝의 <b>설치 아이콘</b>을 누르거나, <b>메뉴(⋮) → 전송, 저장, 공유 → 페이지를 앱으로 설치</b>. 주소창에 <b>앱에서 열기</b>가 보이면 이미 설치된 거예요.</>}</p>
            : <p className="m-0 text-[15px]">{platform.browser === 'samsung' ? <>아래 오른쪽 <b>메뉴(≡)</b> → <b>현재 페이지 추가</b> → <b>홈 화면</b></> : <>주소창 오른쪽 <b>메뉴(⋮)</b> → <b>홈 화면에 추가</b> 또는 <b>앱 설치</b></>}</p>}

      {/* 아이폰과 맥 Safari 앱은 브라우저와 로그인 정보를 따로 써요. 크롬·엣지 앱은 그대로 이어져요 */}
      {(ios || (platform.os === 'mac' && platform.browser === 'safari')) && <p className="m-0 text-sm text-muted">설치한 앱을 처음 열면 6자리 코드나 비밀번호로 한 번 더 로그인해 주세요.</p>}
      <Link to="/install" className="self-start inline-flex items-center gap-1 h-11 font-bold">그림으로 자세히 보기 (더보기)<IconChevronRight size={18} stroke={2} aria-hidden="true" /></Link>
    </section>
  )
}
