// 서버(Supabase)가 영어로 돌려주는 오류를 한국어 안내로 바꿉니다.
// 우리 SQL 함수가 보낸 한국어 문구는 그대로 둡니다.

type ServerError = { message: string; code?: string }

const RULES: [RegExp, string][] = [
  [/token has expired or is invalid|otp.*(expired|invalid)/i, '코드가 맞지 않거나 시간이 지났어요. 다시 확인하거나 코드를 새로 받아 주세요'],
  [/only request this after|rate limit|too many requests/i, '요청이 너무 잦아요. 잠시 뒤 다시 시도해 주세요'],
  [/invalid login credentials/i, '이메일 또는 비밀번호가 맞지 않아요. 비밀번호를 정하지 않았거나 잊었다면 로그인 코드를 받아 주세요'],
  [/email address.*invalid|unable to validate email|invalid.*email/i, '이메일 주소를 다시 확인해 주세요'],
  [/error sending.*(mail|email)/i, '메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요'],
  [/failed to fetch|networkerror|load failed|failed to send a request/i, '인터넷 연결을 확인하고 다시 시도해 주세요'],
  [/jwt expired|invalid.*jwt|session.*(missing|not found)|refresh token/i, '로그인이 풀렸어요. 다시 로그인해 주세요'],
  [/row-level security|permission denied/i, '이 작업을 할 권한이 없어요'],
  [/exceeded the maximum allowed size/i, '사진 파일이 너무 커요'],
  [/mime type.*not supported/i, '이 사진 형식은 올릴 수 없어요'],
  [/violates check constraint|value too long/i, '넣은 값이 너무 길거나 형식이 맞지 않아요'],
]

export function koError(e: ServerError): string {
  if (/[가-힣]/.test(e.message)) return e.message
  if (/roster_email_uniq/.test(e.message)) return '명단에 이미 있는 이메일이에요. 확인해 주세요'
  if (e.code === '23505' || /duplicate key/i.test(e.message)) return '이미 등록된 내용이에요'
  const hit = RULES.find(([re]) => re.test(e.message))
  // 모르는 오류는 원문을 함께 보여 줘야 운영진이 원인을 찾을 수 있어요.
  return hit ? hit[1] : `처리하지 못했어요. 잠시 뒤 다시 시도해 주세요 (${e.message})`
}
