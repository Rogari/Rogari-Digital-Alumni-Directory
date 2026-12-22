import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconCircleCheck, IconDeviceDesktopDown } from '@tabler/icons-react'
import { defaultGuide, detectPlatform, GUIDE_LABELS, useInstallPrompt, type GuideId } from '../lib/platform'
import { StepPlayer } from '../components/InstallSteps'
import { InAppNotice } from '../components/OpenInBrowser'
import { Button, Segmented } from '../components/ui'

// 홈 화면에 앱으로 두는 방법. 지금 쓰는 기기를 먼저 보여 주고, 다른 기기도 골라 볼 수 있어요.
export function InstallPage() {
  const platform = useMemo(() => detectPlatform(), [])
  const mine = defaultGuide(platform)
  const [guide, setGuide] = useState<GuideId>(mine)
  const [others, setOthers] = useState(false) // 다른 사람에게 알려 줄 때만 펼쳐요
  const { canInstall, justInstalled, install } = useInstallPrompt()
  const ids = Object.keys(GUIDE_LABELS) as GuideId[]

  return (
    <div className="max-w-[1000px] mx-auto px-4 md:px-8 py-6 md:py-10 flex flex-col gap-5 break-keep">
      <Link to="/" className="text-sm">← 돌아가기</Link>
      <div>
        <h1 className="m-0 font-display font-bold text-2xl md:text-3xl">홈 화면에 앱으로 두기</h1>
        <p className="m-0 mt-2 text-[15px] text-ink-soft">앱스토어 없이 무료로, 아이콘을 눌러 바로 열 수 있어요. 앱으로 열어야 새 소식 알림도 받을 수 있어요.</p>
      </div>

      <InAppNotice />

      {platform.standalone || justInstalled ? (
        <div className="rounded-[16px] bg-forest-soft p-4 flex items-center gap-3 text-ink">
          <IconCircleCheck size={24} stroke={2} className="text-forest shrink-0" aria-hidden="true" />이미 홈 화면 앱으로 쓰고 있어요.
        </div>
      ) : canInstall && (
        <div className="rounded-[16px] bg-paper p-5 flex flex-wrap items-center justify-between gap-3">
          <div><b>이 기기는 버튼 하나로 설치돼요</b><p className="m-0 mt-1 text-sm text-muted">아래 단계를 따라 하지 않아도 돼요.</p></div>
          <Button size="lg" onClick={install}><IconDeviceDesktopDown size={22} stroke={2} aria-hidden="true" />앱 설치하기</Button>
        </div>
      )}

      <h2 className="m-0 font-display font-bold text-lg">{GUIDE_LABELS[guide]}에서 설치하는 방법</h2>

      <section className="rounded-[16px] bg-paper p-4 md:p-6">
        <StepPlayer key={guide} guide={guide} />
      </section>

      {others ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm text-muted">다른 기기 방법</span>
          <Segmented label="기기 고르기" className="flex-wrap" value={guide} onChange={setGuide}
            options={ids.map((id) => ({ value: id, label: GUIDE_LABELS[id] }))} />
        </div>
      ) : (
        <button type="button" onClick={() => setOthers(true)} className="self-start h-11 text-sm text-clay-dark font-bold cursor-pointer">다른 기기 방법 보기</button>
      )}

      <p className="m-0 text-sm text-muted">
        {guide.startsWith('ios') ? '아이폰에서는 Safari와 홈 화면 앱이 로그인 정보를 따로 써요. 그래서 설치한 앱에서 한 번 더 로그인해야 해요. ' : ''}
        앱을 지우고 싶으면 홈 화면에서 아이콘을 길게 눌러 삭제하면 돼요.
      </p>
    </div>
  )
}
