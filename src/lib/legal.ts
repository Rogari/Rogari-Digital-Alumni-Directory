import type { ConsentChoice } from './types'

// =====================================================================
// 법적 고지 설정
// 약관이나 처리방침 내용을 바꾸면 TERMS_VERSION 을 새 날짜로 올리고,
// supabase 의 current_terms_version() 도 같은 값으로 바꿔 주세요.
// 버전이 바뀌면 모든 회원이 다음 접속 때 다시 동의해요.
// =====================================================================
export const TERMS_VERSION = '2026-12-15'
export const EFFECTIVE_DATE = '2026년 12월 15일'

const env = import.meta.env
/** 운영 주체 이름. 예: "OO대학교 인공지능대학원 동문회 운영진" */
export const OPERATOR = (env.VITE_SITE_OPERATOR as string | undefined) || '우리 AI대학원 동문 디렉터리 운영진'
/** 개인정보 보호책임자 이름(또는 직책) */
export const PRIVACY_OFFICER = (env.VITE_PRIVACY_OFFICER as string | undefined) || '노재환, 김배진 (운영진 관리자)'
/** 문의와 권리침해 신고를 받는 이메일. 쉼표로 여러 개. 로그인하지 않은 사람도 쓸 수 있어야 해요. */
export const CONTACT_EMAIL = (env.VITE_CONTACT_EMAIL as string | undefined) || 'rojaehwan@gmail.com, stabeki@naver.com'

export const SITE_NAME = '우리 AI대학원 동문'

export const requiredOk = (c: ConsentChoice) => c.terms && c.privacy && c.age14
export const NO_CONSENT: ConsentChoice = { terms: false, privacy: false, age14: false, optional: false }
