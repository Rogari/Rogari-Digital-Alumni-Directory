// 알림 대기열(notification_queue)을 비우며 푸시와 이메일을 보내는 서버 함수 (Supabase Edge Function, 무료 플랜 포함)
// DB 가 새 알림을 넣을 때마다 이 함수를 깨워요(pg_net). 누가 불러도 대기열에 있는 것만 보내므로
// 로그인 확인 없이 배포합니다(--no-verify-jwt). 받는 사람과 채널은 DB 함수가 정해요.
// 필요한 비밀값(Edge Functions > Secrets):
// 푸시 키(VAPID)는 처음 실행할 때 이 함수가 만들어 DB app_config 에 저장해요(회원은 읽을 수 없는 표).
//   VAPID_PRIVATE_KEY 비밀값을 넣으면 그 값을 대신 써요(이때는 app_config 의 공개 키도 같은 쌍으로 넣어 주세요).
//   GMAIL_USER, GMAIL_APP_PASSWORD, SITE_NAME(선택), SITE_URL  (다른 함수와 같은 값)
//   NOTIFY_EMAIL_DAILY_LIMIT (선택) 하루 알림 메일 한도. 기본 400 (Gmail 무료 한도 500 중 로그인 코드 몫을 남겨요)
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3'
import nodemailer from 'npm:nodemailer@6'

type Job = { id: number; kind: string; title: string; body: string | null; url: string }
type Rcpt = { member_id: string; email: string | null; push: boolean; mail: boolean }
type Sub = { id: number; member_id: string; endpoint: string; p256dh: string; auth: string }

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST 만 받아요' }, 405)
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const site = Deno.env.get('SITE_NAME') ?? '인공지능학과 동문'
  const siteUrl = (Deno.env.get('SITE_URL') ?? '').replace(/\/?$/, '/')
  const gmail = Deno.env.get('GMAIL_USER')
  const dailyLimit = Number(Deno.env.get('NOTIFY_EMAIL_DAILY_LIMIT') ?? 400)

  const readKeys = async () => {
    const { data } = await db.from('app_config').select('key, value').in('key', ['vapid_public_key', 'vapid_private_key'])
    const m = Object.fromEntries(((data ?? []) as { key: string; value: string }[]).map((r) => [r.key, r.value]))
    return { pub: m.vapid_public_key as string | undefined, priv: (Deno.env.get('VAPID_PRIVATE_KEY') || m.vapid_private_key) as string | undefined }
  }
  let keys = await readKeys()
  if (!keys.pub && !Deno.env.get('VAPID_PRIVATE_KEY')) {
    // 처음 한 번: 키 한 쌍을 만들어 저장해요. 동시에 두 번 불려도 먼저 저장된 쌍을 씁니다.
    const k = webpush.generateVAPIDKeys()
    const { error } = await db.from('app_config').insert([{ key: 'vapid_public_key', value: k.publicKey }, { key: 'vapid_private_key', value: k.privateKey }])
    if (error) console.log('키가 이미 있어요', error.message)
    keys = await readKeys()
  }
  const vapidPublic = keys.pub
  const vapidPrivate = keys.priv
  const canPush = Boolean(vapidPublic && vapidPrivate)
  const transport = gmail && Deno.env.get('GMAIL_APP_PASSWORD')
    ? nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: gmail, pass: Deno.env.get('GMAIL_APP_PASSWORD') } })
    : null

  // 브라우저 회사의 푸시 서버(Google, Apple, Mozilla)로 암호화해서 보내요. 내용은 받는 기기에서만 풀려요.
  async function push(sub: Sub, payload: string): Promise<'ok' | 'gone' | 'fail'> {
    try {
      const r = webpush.generateRequestDetails({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
        TTL: 60 * 60 * 24, urgency: 'normal',
        vapidDetails: { subject: `mailto:${gmail ?? 'admin@example.com'}`, publicKey: vapidPublic!, privateKey: vapidPrivate! },
      })
      const res = await fetch(r.endpoint, { method: 'POST', headers: r.headers as Record<string, string>, body: r.body })
      await res.body?.cancel()
      if (res.status === 404 || res.status === 410) return 'gone'   // 앱을 지웠거나 알림을 끈 기기
      return res.ok ? 'ok' : 'fail'
    } catch (e) {
      console.error('push', e)
      return 'fail'
    }
  }

  async function run(job: Job): Promise<{ push: number; email: number; error: string | null }> {
    const { data: rcpts, error } = await db.rpc('notification_recipients', { p_queue: job.id })
    if (error) return { push: 0, email: 0, error: error.message }
    const list = (rcpts ?? []) as Rcpt[]
    const link = siteUrl + job.url
    let pushed = 0, mailed = 0
    const errors: string[] = []

    const pushIds = list.filter((r) => r.push).map((r) => r.member_id)
    if (canPush && pushIds.length) {
      const subs: Sub[] = []
      for (const ids of chunk(pushIds, 200)) {
        const { data } = await db.from('push_subscriptions').select('id, member_id, endpoint, p256dh, auth').in('member_id', ids)
        subs.push(...((data ?? []) as Sub[]))
      }
      const payload = JSON.stringify({ title: job.title, body: job.body ?? '', url: job.url, tag: `${job.kind}-${job.id}` })
      const gone: number[] = [], ok: number[] = []
      for (const group of chunk(subs, 20)) {
        const res = await Promise.all(group.map((s) => push(s, payload)))
        res.forEach((r, i) => { if (r === 'ok') ok.push(group[i].id); if (r === 'gone') gone.push(group[i].id) })
      }
      pushed = ok.length
      if (gone.length) await db.from('push_subscriptions').delete().in('id', gone)
      if (ok.length) await db.from('push_subscriptions').update({ last_ok_at: new Date().toISOString() }).in('id', ok)
    }

    const emails = [...new Set(list.filter((r) => r.mail && r.email).map((r) => r.email!.trim()))]
    if (transport && emails.length) {
      const { data: sent } = await db.rpc('notification_emails_today')
      const room = Math.max(0, dailyLimit - Number(sent ?? 0))
      if (room < emails.length) errors.push(`하루 메일 한도로 ${emails.length - room}명에게 메일을 못 보냈어요`)
      const text = [job.body ?? '', '', `바로 가기: ${link}`, '', `알림을 끄려면 사이트의 내 프로필 → 알림에서 바꿀 수 있어요.`].join('\n')
      const html = `<div style="font-family:sans-serif;font-size:15px;line-height:1.7;max-width:560px">
<p style="font-size:18px;font-weight:bold;margin:0 0 8px">${esc(job.title)}</p>
${job.body ? `<p style="margin:0 0 16px">${esc(job.body)}</p>` : ''}
<p><a href="${esc(link)}" style="display:inline-block;background:#16161D;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none">사이트에서 보기</a></p>
<p style="font-size:12px;color:#666">${esc(site)} 회원에게 보내는 알림이에요. 받지 않으려면 사이트의 <b>내 프로필 → 알림</b>에서 끌 수 있어요.</p></div>`
      // 받는 사람끼리 주소가 보이지 않게 숨은 참조로, 40명씩 보내요.
      for (const bcc of chunk(emails.slice(0, room), 40)) {
        try {
          await transport.sendMail({ from: `${site} <${gmail}>`, to: gmail, bcc, subject: `[${site}] ${job.title}`, text, html })
          mailed += bcc.length
        } catch (e) {
          console.error('mail', e)
          errors.push('메일 발송 실패')
          break
        }
      }
    }
    return { push: pushed, email: mailed, error: errors.length ? errors.join(', ') : null }
  }

  let done = 0
  try {
    for (let round = 0; round < 10; round++) {
      const { data: jobs, error } = await db.rpc('claim_notifications', { p_limit: 10 })
      if (error) throw error
      if (!jobs?.length) break
      for (const job of jobs as Job[]) {
        const r = await run(job)
        // 메일 한도처럼 다시 해도 소용없는 문제는 실패로 남기지 않고 기록만 해요.
        const retry = r.error && r.error.includes('발송 실패') && r.email === 0 ? r.error : null
        await db.rpc('finish_notification', { p_queue: job.id, p_push: r.push, p_email: r.email, p_error: retry })
        if (r.error && !retry) await db.from('notification_queue').update({ error: r.error }).eq('id', job.id)
        done++
      }
    }
    return json({ done, push: canPush, email: Boolean(transport) })
  } catch (e) {
    console.error(e)
    return json({ error: '알림을 보내지 못했어요', done }, 500)
  }
})
