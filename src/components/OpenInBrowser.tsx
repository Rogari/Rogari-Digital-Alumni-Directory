import { useMemo, useState } from 'react'
import { IconCopy, IconExternalLink } from '@tabler/icons-react'
import { detectPlatform, externalOpenUrl, type Platform } from '../lib/platform'
import { Button } from './ui'

// 카카오톡 같은 앱 안 브라우저에서 바깥 브라우저(Safari, 크롬)로 옮기는 버튼.
export function OpenInBrowserActions({ platform }: { platform: Platform }) {
  const [copied, setCopied] = useState(false)
  const ext = externalOpenUrl(platform)
  const label = platform.os === 'ios' || platform.os === 'ipados' ? 'Safari로 열기' : '크롬으로 열기'
  const copy = async () => {
    try { await navigator.clipboard.writeText(window.location.href.split('#')[0]); setCopied(true) } catch { /* 복사가 막힌 앱도 있어요 */ }
  }
  return (
    <div className="flex flex-wrap gap-2">
      {ext && <Button onClick={() => { window.location.href = ext }}><IconExternalLink size={20} stroke={2} aria-hidden="true" />{label}</Button>}
      <Button variant="outline" onClick={copy}><IconCopy size={20} stroke={2} aria-hidden="true" />{copied ? '주소를 복사했어요' : '주소 복사하기'}</Button>
    </div>
  )
}

/** 앱 안 브라우저로 열었을 때만 보이는 띠. 로그인 전에 옮겨야 다시 로그인하지 않아도 돼요. */
export function InAppNotice({ className = '' }: { className?: string }) {
  const platform = useMemo(() => detectPlatform(), [])
  if (!platform.inApp) return null
  return (
    <div role="status" className={`rounded-[16px] bg-peach border border-coral-line p-4 flex flex-col gap-3 break-keep ${className}`}>
      <div>
        <div className="font-bold text-ink">Safari나 크롬에서 열어 주세요</div>
        <p className="m-0 mt-1 text-sm text-ink-soft">{platform.inApp === 'kakao' ? '카카오톡' : '이 앱'} 안에서는 홈 화면에 설치할 수 없고 로그인도 풀리기 쉬워요. 아이폰에서 버튼이 안 되면 오른쪽 아래나 위의 ··· 메뉴에서 다른 브라우저로 열기를 눌러요.</p>
      </div>
      <OpenInBrowserActions platform={platform} />
    </div>
  )
}
