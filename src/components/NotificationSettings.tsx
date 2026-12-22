import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { notify } from '../lib/api'
import { useMe } from '../lib/session'
import { DEFAULT_EMAIL, DEFAULT_PUSH, NOTIFY_TYPES, disablePush, enablePush, pushState, type PushState } from '../lib/notify'
import { Button, Card, ErrorText, Switch, useAsync } from './ui'

const STATE_TEXT: Record<PushState, string> = {
  on: '이 기기에서 알림을 받고 있어요.',
  off: '이 기기는 알림이 꺼져 있어요.',
  blocked: '이 기기에서 알림이 차단돼 있어요. 브라우저(또는 휴대폰) 설정에서 이 사이트의 알림을 허용한 뒤 다시 눌러 주세요.',
  'install-first': '아이폰·아이패드는 이 사이트를 홈 화면에 추가한 앱에서만 알림을 받을 수 있어요(iOS 16.4 이상). 공유 버튼 → "홈 화면에 추가"로 설치한 뒤 앱에서 이 화면을 열어 주세요.',
  unsupported: '이 브라우저는 푸시 알림을 지원하지 않아요. 이메일 알림을 켜 두세요.',
  'not-ready': '배포된 사이트(또는 홈 화면 앱)에서만 알림을 켤 수 있어요.',
}

export function NotificationSettings() {
  const me = useMe()
  const isAdmin = me.role === 'admin'
  const prefs = useAsync(() => notify.prefs(me.id), [me.id])
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [msg, setMsg] = useState('')

  useEffect(() => { pushState().then(setState).catch(() => setState('unsupported')) }, [])

  const push = prefs.data?.push_types ?? DEFAULT_PUSH
  const email = prefs.data?.email_types ?? DEFAULT_EMAIL
  const types = NOTIFY_TYPES.filter((x) => !x.admin || isAdmin)

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null); setMsg('')
    try { await fn() } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const toggle = (kind: 'push' | 'email', t: string, on: boolean) => run(async () => {
    const cur = kind === 'push' ? push : email
    const next = on ? [...new Set([...cur, t])] : cur.filter((x) => x !== t)
    const row = { push_types: kind === 'push' ? next : push, email_types: kind === 'email' ? next : email }
    await notify.setPrefs(me.id, row)
    prefs.setData({ ...row, push_consent_at: prefs.data?.push_consent_at ?? null })
  })

  return (
    <Card className="flex flex-col gap-4" >
      <div id="notifications" className="font-bold">알림</div>

      <div className="flex flex-col gap-2">
        <div className="text-sm font-bold">이 기기 푸시 알림</div>
        {state && <p className="m-0 text-sm text-ink-soft leading-relaxed">{STATE_TEXT[state]}{state === 'install-first' && <> <Link to="/install" className="font-bold">설치 방법 보기</Link></>}</p>}
        {(state === 'off' || state === 'blocked') && (
          <p className="m-0 text-xs text-muted leading-relaxed">
            켜면 이 기기의 알림 주소와 암호화 키를 저장해요. 알림은 브라우저 회사의 푸시 서버(Google, Apple, Mozilla 등, 해외)를 거쳐 오며
            내용은 암호화돼 이 기기에서만 풀려요. 끄면 바로 지워요. 자세한 내용은 <a href="#/privacy" target="_blank" rel="noopener">개인정보 처리방침</a>에 있어요.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {(state === 'off' || state === 'blocked') && (
            <Button size="sm" disabled={busy} onClick={() => run(async () => { await enablePush(); setState(await pushState()); prefs.reload() })}>
              안내를 확인했고, 이 기기에서 알림 켜기
            </Button>
          )}
          {state === 'on' && <>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => run(async () => { await notify.test(); setMsg('시험 알림을 보냈어요. 몇 초 안에 와요.') })}>시험 알림 보내기</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => run(async () => { await disablePush(); setState(await pushState()) })}>이 기기 알림 끄기</Button>
          </>}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <div className="text-sm font-bold">받을 알림</div>
        <p className="m-0 text-xs text-muted">이메일은 {me.email ?? '연락 이메일'}로 가요. 광고는 보내지 않아요.</p>
        <table className="w-full text-sm border-collapse mt-1">
          <thead><tr className="text-left text-muted"><th className="py-1.5 font-normal">종류</th><th className="py-1.5 font-normal w-16 text-center">푸시</th><th className="py-1.5 font-normal w-16 text-center">이메일</th></tr></thead>
          <tbody>
            {types.map((x) => (
              <tr key={x.t} className="border-t border-line">
                <td className="py-2.5">{x.label}{x.admin && <span className="ml-1.5 text-xs text-clay-dark">관리자</span>}</td>
                <td className="text-center"><span className="inline-flex"><Switch label={`${x.label} 푸시`} disabled={busy || prefs.loading}
                  checked={push.includes(x.t)} onChange={(on) => toggle('push', x.t, on)} /></span></td>
                <td className="text-center"><span className="inline-flex"><Switch label={`${x.label} 이메일`} disabled={busy || prefs.loading}
                  checked={email.includes(x.t)} onChange={(on) => toggle('email', x.t, on)} /></span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ErrorText error={error ?? prefs.error} />
      {msg && <p className="m-0 text-sm text-ink-soft" role="status">{msg}</p>}
    </Card>
  )
}
