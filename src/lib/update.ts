// 새 버전이 배포되면 켜 둔 화면과 설치한 앱도 저절로 바뀌게 해요.
// 처음 열 때, 앱으로 돌아올 때, 켜 둔 동안 10분마다 확인해요.
const EVERY = 10 * 60 * 1000
const TRIED = 'update-tried'

/** 지금 화면이 쓰는 빌드 파일(JS·CSS). 배포하면 이름이 바뀌어요. */
const mine = () => [...document.querySelectorAll<HTMLElement>('head script[type="module"][src], head link[rel="stylesheet"][href]')]
  .map((el) => (el.getAttribute('src') ?? el.getAttribute('href') ?? '').split('/').pop()!)
  .filter(Boolean)

/** 새 버전이 있으면 그 화면 내용을, 없거나 알 수 없으면 null */
async function newer(files: string[]): Promise<string | null> {
  try {
    // 주소 뒤에 값을 붙여 브라우저와 서비스 워커가 저장해 둔 예전 화면을 피해요.
    const res = await fetch(`${import.meta.env.BASE_URL}?check=${Date.now()}`, { cache: 'no-store' })
    const html = res.ok ? await res.text() : ''
    if (!html.includes('id="root"')) return null
    return files.some((f) => !html.includes(f)) ? html : null
  } catch {
    return null   // 인터넷이 끊겼을 때
  }
}

/** 적던 내용이 사라질 수 있는 화면인지. 비어 있는 검색창만 있으면 새로 열어도 괜찮아요. */
const busy = () => new URLSearchParams(window.location.search).has('code')   // 구글·메일 링크 로그인 처리 중
  || Boolean(document.querySelector('textarea, select, [contenteditable="true"], [role="dialog"]'))
  || [...document.querySelectorAll('input')].some((i) => !i.closest('[role="search"]') || i.value !== '')

/** 새 버전이 나오면 알려요. 적던 것이 없으면 바로 새로 열고, 있으면 onReady 로 버튼을 보여요. */
export function watchUpdates(onReady: () => void) {
  const files = mine()
  if (!import.meta.env.PROD || !files.length) return () => {}
  let last = 0
  const check = async (auto: boolean) => {
    if (document.visibilityState !== 'visible' || Date.now() - last < 5000) return
    last = Date.now()
    const html = await newer(files)
    if (!html) return
    // 같은 버전에서 두 번 저절로 열지 않아요. 새로 열어도 예전 화면이 나올 때 끝없이 도는 일을 막아요.
    const now = files.join()
    if (auto && !busy() && sessionStorage.getItem(TRIED) !== now) {
      sessionStorage.setItem(TRIED, now)
      window.location.reload()
    } else onReady()
  }
  const back = () => { void check(true) }
  document.addEventListener('visibilitychange', back)
  // 보고 있는 도중에는 화면이 갑자기 바뀌지 않게 버튼만 보여요.
  const timer = window.setInterval(() => { void check(false) }, EVERY)
  back()
  return () => { document.removeEventListener('visibilitychange', back); window.clearInterval(timer) }
}
