import { useEffect, useMemo, useState } from 'react'
import { detectPlatform, guideKind } from '../lib/platform'
import { InstallGuideSheet, OpenInBrowserActions } from './InstallGuide'
import { Button } from './ui'

// 홈 화면에 앱으로 설치하도록 안내하는 카드. 기기와 브라우저를 알아내 맞는 방법을 보여 줘요.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const LATER_KEY = 'install-card-later'
const LATER_DAYS = 14
const laterActive = () => Date.now() < Number(localStorage.getItem(LATER_KEY) ?? 0)

export function InstallCard({ className = '' }: { className?: string }) {
  const platform = useMemo(() => detectPlatform(), [])
  const [deferred, setDeferred] = useState<InstallEvent | null>(null)
  const [hidden, setHidden] = useState(() => laterActive())
  const [open, setOpen] = useState(false)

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

  const kind = guideKind(platform, !!deferred)
  if (hidden || !kind) return null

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

  const inapp = kind === 'inapp'
  const title = inapp ? 'Safari나 크롬에서 열어 주세요' : '홈 화면에 앱으로 두세요'
  const desc = inapp
    ? '카카오톡 같은 앱 안에서는 홈 화면에 설치할 수 없어요. 아래 버튼으로 바깥 브라우저에서 열면 설치할 수 있어요.'
    : kind === 'prompt'
      ? '버튼 하나로 설치돼요. 앱처럼 아이콘을 눌러 바로 열 수 있고 앱스토어 없이 무료예요.'
      : '앱처럼 아이콘을 눌러 바로 열 수 있어요. 지금 쓰는 기기에 맞춰 한 단계씩 알려 드릴게요.'

  return (
    <section className={`rounded-[28px] p-6 md:p-7 bg-lilac flex flex-col gap-4 break-keep ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={48} height={48} className="rounded-[13px] shrink-0 hidden sm:block" />
          <div>
            <div className="font-extrabold text-lg">{title}</div>
            <p className="m-0 mt-1 text-sm text-ink-soft">{desc}</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" onClick={later}>나중에</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {inapp ? (
          <>
            <OpenInBrowserActions platform={platform} />
            <Button variant="ghost" onClick={() => setOpen(true)}>직접 여는 방법</Button>
          </>
        ) : kind === 'prompt' ? (
          <Button variant="dark" onClick={install}>앱 설치하기</Button>
        ) : (
          <Button variant="dark" onClick={() => setOpen(true)}>설치 방법 보기</Button>
        )}
      </div>
      {open && <InstallGuideSheet kind={kind} platform={platform} onClose={() => setOpen(false)} />}
    </section>
  )
}

// 로그인 화면용: 앱 안 브라우저에서 열었을 때만 보이는 띠. 로그인 전에 옮겨야 다시 로그인하지 않아도 돼요.
export function InAppNotice() {
  const platform = useMemo(() => detectPlatform(), [])
  const [open, setOpen] = useState(false)
  if (!platform.inApp) return null
  return (
    <div className="rounded-[20px] bg-butter p-4 flex flex-col gap-3 break-keep">
      <div>
        <div className="font-extrabold">Safari나 크롬에서 열어 주세요</div>
        <p className="m-0 mt-1 text-sm text-ink-soft">카카오톡 같은 앱 안에서는 로그인이 풀리기 쉽고 홈 화면에 설치할 수도 없어요.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <OpenInBrowserActions platform={platform} />
        <Button variant="ghost" onClick={() => setOpen(true)}>직접 여는 방법</Button>
      </div>
      {open && <InstallGuideSheet kind="inapp" platform={platform} onClose={() => setOpen(false)} />}
    </div>
  )
}
