import { useEffect, useState } from 'react'
import { Button } from './ui'

// 홈 화면에 앱으로 설치하도록 안내하는 카드. 안드로이드는 설치 버튼, 아이폰은 Safari 공유 메뉴 안내를 보여 줘요.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const LATER_KEY = 'install-card-later'
const LATER_DAYS = 14

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

const laterActive = () => Date.now() < Number(localStorage.getItem(LATER_KEY) ?? 0)

function ShareIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="공유 버튼" className="inline -mt-1 mx-0.5">
      <path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" />
    </svg>
  )
}

export function InstallCard({ className = '' }: { className?: string }) {
  const [deferred, setDeferred] = useState<InstallEvent | null>(null)
  const [hidden, setHidden] = useState(() => isStandalone() || laterActive())
  const ios = isIos()

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e as InstallEvent) }
    const onInstalled = () => setHidden(true)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  // 설치할 방법이 없는 브라우저(PC 사파리, 파이어폭스 등)에서는 보여 주지 않아요.
  if (hidden || (!ios && !deferred)) return null

  const later = () => {
    localStorage.setItem(LATER_KEY, String(Date.now() + LATER_DAYS * 86400000))
    setHidden(true)
  }
  const install = async () => {
    if (!deferred) return
    await deferred.prompt()
    const { outcome } = await deferred.userChoice
    setDeferred(null)
    if (outcome === 'accepted') setHidden(true)
  }

  return (
    <section className={`rounded-[28px] p-6 md:p-7 bg-lilac flex flex-col gap-3 break-keep ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={48} height={48} className="rounded-[13px] shrink-0 hidden sm:block" />
          <div>
            <div className="font-extrabold text-lg">홈 화면에 앱으로 두세요</div>
            <p className="m-0 mt-1 text-sm text-ink-soft">앱처럼 아이콘을 눌러 바로 열 수 있어요. 앱스토어 설치 없이 무료예요.</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" onClick={later}>나중에</Button>
      </div>
      {ios ? (
        <ol className="m-0 pl-5 list-decimal text-[15px] leading-7 break-keep">
          <li><b>Safari</b>에서 아래쪽(아이패드는 위쪽)의 공유 버튼<ShareIcon />을 눌러요.</li>
          <li>목록을 내려 <b>홈 화면에 추가</b>를 누르고, 오른쪽 위 <b>추가</b>를 눌러요.</li>
          <li>홈 화면의 앱에서 한 번 더 로그인해 주세요. 메일로 받은 6자리 코드나 비밀번호로 들어오면 돼요.</li>
        </ol>
      ) : (
        <div><Button variant="dark" onClick={install}>앱 설치하기</Button></div>
      )}
    </section>
  )
}
