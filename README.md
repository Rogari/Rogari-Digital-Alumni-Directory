# 인공지능학과 동문 디렉터리

인공지능학과 동문(8기, 약 240명)을 위한 명부와 커뮤니티 사이트예요. 월 0원으로 돌아가도록 Supabase 무료 플랜과 GitHub Pages 만 씁니다.

- 가입: 구글 또는 이메일 코드 로그인 → 명단 이메일 자동 승인, 명단 이메일 6자리 코드, 1회용 초대 코드(7일), 관리자 수동 승인
- 보안: 승인된 회원만 명부, 사진, 글을 볼 수 있고 이 규칙은 데이터베이스(RLS)가 직접 지켜요. 연락처는 기본 비공개, 항목마다 전체 동문, 같은 기수만, 비공개
- 프로필: 사진 업로드(브라우저에서 512px 로 자동 축소), 변경 이력 자동 기록, 탈퇴(명단의 기본 정보는 남고, 본인이 요청하면 관리자가 지움)
- 커뮤니티: 게시판(공지, 자유, 모임 후기, 협업·구인, 경조사, 사진 10장), 일정(달력, 참석 응답, 캘린더 파일), 소모임(개설 승인, 가입 방식, 전용 게시판과 일정), 기수 방(같은 기수만 보는 글, 사진, 댓글과 기수 일정. 가입 절차 없이 자동)
- 홈 화면 앱(PWA): 안드로이드는 설치 버튼, 아이폰은 Safari 공유 → 홈 화면에 추가. 서비스 워커는 공개 파일(화면, 아이콘, 글꼴)만 저장하고 Supabase 요청(로그인, 명부, 사진)은 저장하지 않아요. 나중에 Capacitor 로 스토어 앱을 만들어도 `dist/` 를 그대로 쓰면 돼요
- 관리자: 가입 승인, 명단과 초대 코드, 역할, 신고 처리, 소모임 승인, 무료 사용량(70%, 90% 경고), 관리 기록

처음 설정은 [docs/SETUP.md](docs/SETUP.md) 를 따라 해 주세요.

- 법적 고지: 이용약관(`#/terms`), 개인정보 처리방침(`#/privacy`), 가입 때 필수·선택 동의를 나눠 받고 버전과 시각을 기록해요. 점검 내용은 [docs/LEGAL_REVIEW.md](docs/LEGAL_REVIEW.md)

## 구조

| 위치 | 내용 |
| --- | --- |
| `src/lib/api.ts` | 데이터 접근 모듈. Supabase 를 부르는 코드는 여기에만 있어요 |
| `src/pages/` | 화면 (B형 "따뜻한 커뮤니티" 디자인, 휴대폰과 PC) |
| `supabase/migrations/0001_init.sql` | 표, 보안 규칙(RLS), 서버 함수, 사진 저장소 |
| `supabase/migrations/0003_legal.sql` | 동의 기록, 선택 항목 보호, 교수진 게시 근거 |
| `supabase/migrations/0005_group_invites.sql` | 소모임 초대, 가입 승인·거절, 소모임 일정 권한 |
| `supabase/migrations/0009_enrollments.sql` | 석사·박사 과정, 한 사람의 여러 기수, 기수 공개 범위 |
| `supabase/migrations/0010_fixes.sql` | 탈퇴 때 명단 과정 보존, 숨긴 글 다시 보이기, 모임장의 사진 삭제 |
| `supabase/migrations/0011_cohort_rooms.sql` | 기수 방 글, 글 사진 파일의 열람 범위 |
| `supabase/migrations/0012_withdraw.sql` | 탈퇴 뒤 남는 정보, 정보 삭제 요청, 관리자의 명단 삭제 |
| `supabase/migrations/0013_group_close.sql` | 소모임 닫기(모임장·관리자), 다시 열기와 완전 삭제(관리자) |
| `src/lib/legal.ts` | 약관 버전, 운영 주체, 보호책임자, 연락 이메일 |
| `supabase/functions/send-roster-code/` | 명단 이메일로 인증 코드를 보내는 함수 |
| `supabase/tests/` | 보안 규칙 시험 (`sh supabase/tests/run.sh`, PostgreSQL 16 필요) |
| `.github/workflows/` | 배포, 3일마다 깨우기, PR 시험 |

## 개발

```sh
cp .env.example .env.local   # 값 채우기
npm install
npm run dev                  # http://localhost:5173/
```

2차로 미룬 것: SNS 연동(GitHub, ORCID 등), AI 기능, 후원과 운영비 장부.
