// 교수님께 프로필 게시 동의 링크를 메일로 보내는 서버 함수 (Supabase Edge Function, 무료 플랜 포함)
// 관리자만 부를 수 있어요. 링크 토큰은 이 함수 안에서만 다루고 DB에는 해시만 남아요.
// 필요한 비밀값(Edge Functions > Secrets): GMAIL_USER, GMAIL_APP_PASSWORD, SITE_NAME(선택),
//   SITE_URL  사이트 주소. 예: https://rogari.github.io/Rogari-Digital-Alumni-Directory/
//   CONTACT_EMAIL (선택) 교수님 문의를 받을 운영진 이메일. 없으면 GMAIL_USER
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST 만 받아요' }, 405)
  try {
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await userClient.auth.getUser()
    if (!user) return json({ error: '로그인이 필요해요' }, 401)

    const { facultyId } = await req.json()
    if (!Number.isInteger(facultyId)) return json({ error: '교수님을 골라 주세요' }, 400)

    const site = Deno.env.get('SITE_NAME') ?? '우리 AI대학원 동문'
    const siteUrl = Deno.env.get('SITE_URL')
    if (!siteUrl) return json({ error: 'SITE_URL 비밀값을 먼저 넣어 주세요(docs/SETUP.md 4번)' }, 500)

    // 관리자인지는 DB 함수가 다시 확인합니다.
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data, error } = await admin.rpc('issue_faculty_consent', { p_faculty: facultyId, p_admin: user.id })
    if (error) return json({ error: error.message }, 400)
    const f = (data as { token: string; email: string; name: string; position: string | null; lab: string | null;
      fields: string[]; bio: string | null; homepage: string | null; has_photo: boolean }[])[0]

    const link = `${siteUrl.replace(/\/?$/, '/')}#/faculty-consent/${f.token}`
    const contact = Deno.env.get('CONTACT_EMAIL') || Deno.env.get('GMAIL_USER')
    const items = [
      ['이름', f.name], ['직위', f.position], ['연구실', f.lab], ['연구 분야', f.fields?.join(', ')],
      ['소개', f.bio], ['이메일', f.email], ['홈페이지', f.homepage], ['사진', f.has_photo ? '프로필 사진 1장' : null],
    ].filter(([, v]) => v) as [string, string][]
    const text = [
      `${f.name} 교수님께,`, '',
      `${site} 운영진입니다. 동문 디렉터리의 교수진 탭에 교수님 프로필을 올려도 될지 여쭙니다.`, '',
      '■ 게시할 내용', ...items.map(([k, v]) => `- ${k}: ${v}`), '',
      '■ 보는 사람: 본인 확인을 마친 동문 회원만 (외부·검색엔진 비공개)',
      '■ 목적: 동문과 교수님 사이의 연락과 교류',
      '■ 보유 기간: 교수님이 동의를 철회하실 때까지',
      '■ 동의하지 않으셔도 아무 불이익이 없으며, 동의 전에는 게시되지 않습니다.', '',
      `아래 링크에서 내용을 확인하고 동의 또는 거절을 눌러 주세요(14일 유효). 동의하신 뒤에도 같은 링크에서 언제든 철회하실 수 있습니다.`,
      link, '', `문의: ${contact}`,
    ].join('\n')
    const html = `<div style="font-family:sans-serif;font-size:15px;line-height:1.7;max-width:560px">
<p>${esc(f.name)} 교수님께,</p>
<p>${esc(site)} 운영진입니다. 동문 디렉터리의 <b>교수진</b> 탭에 교수님 프로필을 올려도 될지 여쭙니다.</p>
<table style="border-collapse:collapse;font-size:14px">${items.map(([k, v]) => `<tr><th style="text-align:left;padding:4px 12px 4px 0;vertical-align:top">${esc(k)}</th><td style="padding:4px 0">${esc(v)}</td></tr>`).join('')}</table>
<ul style="font-size:14px"><li>보는 사람: 본인 확인을 마친 동문 회원만 (외부·검색엔진 비공개)</li><li>목적: 동문과 교수님 사이의 연락과 교류</li><li>보유 기간: 동의를 철회하실 때까지</li><li>동의하지 않으셔도 불이익이 없으며, 동의 전에는 게시되지 않습니다.</li></ul>
<p><a href="${esc(link)}" style="display:inline-block;background:#16161D;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none">내용 확인하고 답하기</a></p>
<p style="font-size:13px;color:#666">링크는 14일 동안 유효합니다. 동의하신 뒤에도 같은 링크에서 언제든 철회하실 수 있습니다. 문의: ${esc(contact ?? '')}</p></div>`

    const transport = nodemailer.createTransport({
      host: 'smtp.gmail.com', port: 465, secure: true,
      auth: { user: Deno.env.get('GMAIL_USER'), pass: Deno.env.get('GMAIL_APP_PASSWORD') },
    })
    await transport.sendMail({
      from: `${site} <${Deno.env.get('GMAIL_USER')}>`, to: f.email, replyTo: contact,
      subject: `[${site}] 교수진 프로필 게시 동의 요청`, text, html,
    })
    return json({ sent: true })
  } catch (e) {
    console.error(e)
    return json({ error: '메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요' }, 500)
  }
})
