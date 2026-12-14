// 명단 이메일로 6자리 인증 코드를 보내는 서버 함수 (Supabase Edge Function, 무료 플랜 포함)
// 필요한 비밀값(Supabase 대시보드 > Edge Functions > Secrets):
//   GMAIL_USER          보내는 Gmail 주소
//   GMAIL_APP_PASSWORD  Gmail 앱 비밀번호(16자리)
//   SITE_NAME           (선택) 메일 제목에 쓸 이름
// SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY 는 Supabase가 자동으로 넣어 줍니다.
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

function mask(email: string) {
  const [u, d] = email.split('@')
  return `${u.slice(0, 1)}***@${d}`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST 만 받아요' }, 405)

  try {
    // 1) 호출한 사람이 로그인한 사용자인지 확인합니다.
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await userClient.auth.getUser()
    if (!user) return json({ error: '로그인이 필요해요' }, 401)

    const { name, cohort } = await req.json()
    if (typeof name !== 'string' || !name.trim() || !Number.isInteger(cohort)) {
      return json({ error: '이름과 기수를 확인해 주세요' }, 400)
    }

    // 2) 서비스 권한으로 코드를 발급합니다(회원은 직접 부를 수 없는 함수).
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data, error } = await admin.rpc('issue_roster_code', { p_member: user.id, p_name: name, p_cohort: cohort })
    if (error) return json({ error: error.message }, 400)
    const row = (data as { code: string; email: string }[])[0]

    // 3) Gmail(SSL 465 포트)로 보냅니다. Edge Function은 25, 587 포트를 막아 둡니다.
    const site = Deno.env.get('SITE_NAME') ?? '우리 AI대학원 동문'
    const transport = nodemailer.createTransport({
      host: 'smtp.gmail.com', port: 465, secure: true,
      auth: { user: Deno.env.get('GMAIL_USER'), pass: Deno.env.get('GMAIL_APP_PASSWORD') },
    })
    await transport.sendMail({
      from: `${site} <${Deno.env.get('GMAIL_USER')}>`,
      to: row.email,
      subject: `[${site}] 동문 확인 코드 ${row.code}`,
      text: `동문 확인 코드: ${row.code}\n\n10분 안에 입력해 주세요. 본인이 요청하지 않았다면 이 메일을 무시하세요.`,
      html: `<div style="font-family:sans-serif;font-size:16px;line-height:1.6"><p>동문 확인 코드예요.</p><p style="font-size:32px;font-weight:700;letter-spacing:8px">${row.code}</p><p>10분 안에 입력해 주세요. 본인이 요청하지 않았다면 이 메일을 무시하세요.</p></div>`,
    })

    return json({ masked: mask(row.email) })
  } catch (e) {
    console.error(e)
    return json({ error: '메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요' }, 500)
  }
})
