# 설정 안내서 (처음 한 번)

이 순서대로 하면 약 40분 걸려요. 비밀번호나 키는 채팅이나 저장소에 올리지 말고, 아래에 적힌 설정 화면에만 넣어 주세요.

> 브라우저에 공개돼도 되는 값은 **Project URL** 과 **anon(또는 publishable) 키** 두 개뿐이에요. `service_role`(secret) 키와 Gmail 앱 비밀번호는 Supabase 안에만 둡니다.

## 1. Supabase 프로젝트 만들기

1. [supabase.com](https://supabase.com) 에 가입하고 **New project** 를 누릅니다.
2. 이름은 자유, 지역은 **Northeast Asia (Seoul)**, 요금제는 **Free** 를 고릅니다.
3. 데이터베이스 비밀번호는 비밀번호 관리자에 저장해 둡니다(백업할 때 씁니다).

## 2. 데이터베이스 만들기

1. 대시보드 왼쪽 **SQL Editor** → **New query**.
2. 저장소의 `supabase/migrations/0001_init.sql` 내용을 전부 붙여 넣고 **Run**.
3. "Success" 가 나오면 표 15개, 보안 규칙, 사진 저장소(`photos`, 비공개)가 만들어진 거예요.

### 2-1. 교수진 기능 (0002)

`supabase/migrations/0002_faculty.sql` 도 같은 방법으로 한 번 실행합니다. 교수진 표와 사진 규칙이 생겨요. 여러 번 실행해도 괜찮아요.

### 2-2. 동의 기록과 법적 고지 (0003)

`supabase/migrations/0003_legal.sql` 도 한 번 실행합니다. **새 화면을 배포하기 전에 먼저** 실행해야 해요(안 하면 동의 저장이 실패해 아무도 들어오지 못해요). 실행하면 다음이 생겨요.

- 동의 기록 표(`consent_log`): 약관 버전, 필수·선택 동의, 시각
- 선택 동의 없이는 사진·전화·직장 등을 저장하지 못하는 규칙
- 교수진 이메일 동의: 교수님이 메일 링크에서 동의하신 뒤에만 동문에게 보여요
- 프로필 변경 이력 1년 보관

기존 회원은 다음 접속 때 한 번 다시 동의해요. 선택 항목에 동의하지 않으면 입력해 둔 사진·연락처가 지워진다고 화면에 안내돼요. 기존 교수진은 실행 즉시 동문에게 안 보이게 바뀌어요. **관리자 → 교수진**에서 교수님마다 **동의 메일 보내기**를 눌러 주세요(아래 4-1 함수가 먼저 배포돼 있어야 해요).

약관이나 처리방침을 고치면 `src/lib/legal.ts` 의 `TERMS_VERSION` 과 SQL 의 `current_terms_version()` 을 같은 새 날짜로 바꿔요.

### 2-3. 소모임 초대와 가입 승인 (0005)

`supabase/migrations/0005_group_invites.sql` 도 한 번 실행합니다. **새 화면을 배포하기 전에 먼저** 실행해야 해요(안 하면 가입 승인·초대 버튼이 실패해요). 여러 번 실행해도 괜찮아요.

- 모임장이 동문을 초대하고, 받은 사람이 수락하면 승인 없이 바로 멤버가 돼요
- 가입 신청 승인·거절은 서버 함수로만 해요(모임장이 신청 행을 다른 사람으로 바꾸지 못하게)
- 모임장을 넘기면 새 모임장이 그 소모임 일정을 고치고 지울 수 있어요
- 알림(0004)이 깔려 있으면 초대, 가입 신청, 승인·거절을 알려 줘요. 0004보다 먼저 실행해도 괜찮고, 그때는 알림만 빠져요

## 3. 로그인 설정

### 3-1. 사이트 주소

**Authentication → URL Configuration**

- Site URL: `https://ai-alumni.github.io/`
- Redirect URLs 에 같은 주소와 `http://localhost:5173/` 를 추가합니다.

### 3-2. 메일 발송(Gmail) 연결

Supabase 기본 메일은 시간당 몇 통만 보낼 수 있어서 Gmail 을 연결해야 해요.

1. 사이트용 Gmail 계정에서 [2단계 인증](https://myaccount.google.com/security)을 켜고 [앱 비밀번호](https://myaccount.google.com/apppasswords)를 만듭니다(16자리).
2. **Authentication → Emails → SMTP Settings** 에서 Custom SMTP 를 켭니다.
   - Host `smtp.gmail.com`, Port `465`, Username 은 Gmail 주소, Password 는 앱 비밀번호
   - Sender email 은 같은 Gmail 주소, Sender name 은 `인공지능학과 동문`
3. **Authentication → Rate Limits** 에서 시간당 메일 수를 `100` 정도로 올립니다(Gmail 은 하루 500통까지 무료).

### 3-3. 메일에 6자리 코드가 보이게 하기

**Authentication → Emails → Templates** 에서 **Magic Link** 와 **Confirm signup** 두 개의 본문을 `supabase/templates/magic_link.html` 내용으로 바꿉니다. 제목은 `로그인 코드` 로 바꿉니다. 이 템플릿에 들어 있는 `{{ .Token }}` 자리에 6자리 코드가 들어가요.

### 3-4. 구글 로그인

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) 에서 프로젝트를 만들고 **OAuth 동의 화면**을 "외부"로 설정합니다(앱 이름, 지원 이메일만 넣으면 됩니다).
2. **사용자 인증 정보 → OAuth 클라이언트 ID → 웹 애플리케이션**.
   - 승인된 리디렉션 URI: Supabase 의 **Authentication → Sign In / Providers → Google** 화면에 보이는 Callback URL(`https://<프로젝트>.supabase.co/auth/v1/callback`)
3. 만들어진 Client ID 와 Client Secret 을 Supabase 의 Google 공급자 화면에 넣고 켭니다.
- 켠 뒤 GitHub **Settings → Secrets and variables → Actions → Variables** 에 `GOOGLE_LOGIN` = `true` 를 추가해야 로그인 화면에 구글 버튼이 보여요.

### 3-5. 비밀번호 로그인

동문은 처음에 메일 코드로 로그인하고, 홈 화면이나 **내 프로필 → 비밀번호**에서 비밀번호를 정하면 다음부터 이메일과 비밀번호로 들어와요. 비밀번호를 비워 두면 언제든 코드로 로그인할 수 있어요.
- **Authentication → Sign In / Providers → Email** 에서 *Minimum password length* 를 8 로 맞춰 주세요(화면 안내와 같게).

## 4. 명단 이메일 인증 코드 함수(Edge Function)

구글 로그인 주소가 명단 이메일과 다를 때, 명단 이메일로 6자리 코드를 보내는 함수예요.

1. **Edge Functions → Secrets** 에 세 개를 추가합니다.
   - `GMAIL_USER` 사이트용 Gmail 주소
   - `GMAIL_APP_PASSWORD` 3-2 에서 만든 앱 비밀번호
   - `SITE_NAME` `인공지능학과 동문`
2. **Edge Functions → Deploy a new function → Via Editor**, 이름을 정확히 `send-roster-code` 로 하고 `supabase/functions/send-roster-code/index.ts` 내용을 붙여 넣어 배포합니다.
   - 터미널을 쓴다면: `npx supabase login` → `npx supabase link --project-ref <프로젝트ID>` → `npx supabase functions deploy send-roster-code`

### 4-1. 교수님 동의 메일 함수

1. **Edge Functions → Secrets** 에 두 개를 더 넣습니다.
   - `SITE_URL` `https://ai-alumni.github.io/`
   - `CONTACT_EMAIL` 교수님 문의를 받을 운영진 이메일(없으면 `GMAIL_USER` 로 답장이 가요)
2. 4번과 같은 방법으로 이름을 정확히 `send-faculty-consent` 로 하고 `supabase/functions/send-faculty-consent/index.ts` 를 배포합니다.
   - 터미널: `npx supabase functions deploy send-faculty-consent`

### 4-2. 알림 (휴대폰·PC 푸시, 이메일)

새 공지·일정·소모임 소식, 내 글의 댓글, 가입 결과는 회원에게, 새 가입 신청·신고·교수님 동의 결과는 관리자에게만 알림이 가요. 회원은 **내 프로필 → 알림**에서 종류마다 푸시와 이메일을 켜고 꺼요. 비용은 들지 않아요.

1. `supabase/migrations/0004_notifications.sql` 을 SQL Editor 에서 한 번 실행합니다(여러 번 실행해도 괜찮아요). 서버 함수를 깨우는 `pg_net` 확장도 함께 켜져요. 다른 Supabase 프로젝트를 쓰면 파일 끝의 함수 주소에서 프로젝트 ID 를 바꿔 주세요.
2. 이름을 정확히 `send-notifications` 로 하고 `supabase/functions/send-notifications/index.ts` 를 배포합니다. 배포 화면에서 **Verify JWT(로그인 확인)를 꺼 주세요**. DB 가 로그인 없이 이 함수를 깨우고, 함수는 대기열에 쌓인 알림만 보내요.
   - 터미널: `npx supabase functions deploy send-notifications --no-verify-jwt`
   - 처음 실행될 때 푸시 키(VAPID) 한 쌍을 스스로 만들어 `app_config` 표에 저장해요(회원은 읽을 수 없는 표). 키를 지우거나 바꾸면 모든 기기가 알림을 다시 켜야 하니 그대로 두세요.
   - 메일은 4번의 `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `SITE_URL` 을 그대로 써요. 알림 메일은 하루 400통까지 보내요(`NOTIFY_EMAIL_DAILY_LIMIT` 로 바꿀 수 있어요).
3. 배포한 함수를 한 번 깨워 키를 만들어요: **Edge Functions → send-notifications → Test** 로 빈 POST 를 보내거나, 사이트에서 아무 공지를 하나 올리면 돼요.
4. 사이트에서 **내 프로필 → 알림 → 이 기기에서 알림 켜기** 를 누르고 **시험 알림 보내기** 로 확인합니다. 아이폰은 홈 화면에 추가한 앱에서만 켤 수 있어요(iOS 16.4 이상).

## 5. GitHub Pages 배포

1. 저장소 **Settings → Pages → Build and deployment → Source** 를 **GitHub Actions** 로 바꿉니다.
2. 저장소 **Settings → Secrets and variables → Actions → Variables** 탭에서 두 개를 추가합니다(공개돼도 되는 값이라 Variables 에 둡니다).
   - `SUPABASE_URL` Supabase 의 **Project Settings → API → Project URL**
   - `SUPABASE_ANON_KEY` 같은 화면의 **anon public**(또는 publishable) 키
   - `SITE_OPERATOR` 약관에 적힐 운영 주체. 예: `OO대학교 인공지능대학원 동문 디렉터리 운영진`
   - `PRIVACY_OFFICER` 개인정보 보호책임자 이름(또는 직책). 예: `홍길동(운영진 대표)`
   - `CONTACT_EMAIL` 문의·권리침해 신고를 받는 이메일(쉼표로 여러 개). 처리방침과 화면 아래에 공개돼요
3. `main` 에 합쳐지면 자동으로 배포됩니다. **Actions → Deploy to GitHub Pages** 를 직접 돌려도 됩니다.
4. 같은 변수를 쓰는 **Supabase keep-alive** 가 3일마다 돌아 무료 프로젝트가 잠들지 않게 합니다. 처음 한 번은 Actions 화면에서 직접 눌러 성공하는지 확인해 주세요.

## 6. 첫 관리자 정하기

1. 관리자가 될 분이 사이트에서 먼저 로그인하고 동의까지 마칩니다(명단에 없으면 "관리자에게 승인 요청" 화면에서 멈춰도 괜찮아요).
2. Supabase **SQL Editor** 에서 실행합니다. 이메일만 바꿔 주세요.

```sql
update public.members
   set role = 'admin', status = 'approved', verified_via = coalesce(verified_via, 'manual')
 where email = '관리자@example.com';
```

3. 두 번째 관리자부터는 사이트의 **관리자 → 회원** 화면에서 역할을 바꾸면 돼요. 관리자는 최소 2명을 권해요.

## 7. 명단 넣기

**관리자 → 명단·초대** 에 엑셀에서 `이름, 기수, 이메일` 세 열을 복사해 붙여 넣습니다.

- 명단 이메일로 로그인한 동문은 바로 승인돼요.
- 다른 이메일로 로그인한 동문은 "명단 이메일로 코드 받기"를 눌러 확인해요.
- 명단 이메일을 못 쓰는 동문은 명단 행의 **초대 코드** 버튼으로 1회용 코드(7일 유효)를 만들어 카카오톡으로 보내 주세요.
- 명단에 없는 사람은 **가입 승인** 탭에 나타나고, 관리자가 승인하거나 거절해요.

## 7-2. 자기소개 자료 정리본 넣기 (0006)

1. `supabase/migrations/0006_roster_prefill.sql` 을 SQL Editor 에서 한 번 실행합니다. 관리자 전용 보관 표(`roster_prefill`)와 `photos/import/…` 사진 규칙이 생겨요.
2. 정리본(`people.json`, `profiles/` 사진 폴더)을 내 컴퓨터에 받아 두고, 저장소 폴더에서 먼저 미리 보기로 실행합니다.
   ```
   node scripts/import-roster.mjs ~/alumni-import/people.json ~/alumni-import
   ```
3. 숫자가 맞으면 Supabase **Project Settings → API** 의 URL 과 `service_role` 키를 넣고 `--run` 을 붙여 실행합니다. 키는 저장소에 넣지 마세요.
   ```
   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=… node scripts/import-roster.mjs ~/alumni-import/people.json ~/alumni-import --run
   ```

명단(이름·기수·이메일)은 바로 본인 확인에 쓰이고, 나머지는 아무에게도 안 보여요. 동문이 가입해 승인되면 홈과 **내 프로필**에 "자기소개 자료에서 정리해 둔 내용" 카드가 뜨고, 선택 동의 후 고른 항목만 가져오거나 지울 수 있어요. 가져온 직장·직함·소개·링크는 **같은 기수만**, 전화는 **비공개**로 시작해요.

### 가입 전 동문 미리 보기 (0007)

`supabase/migrations/0007_roster_preview.sql` 을 SQL Editor 에서 한 번 실행하면, 아직 가입하지 않은 동문의 **이름·기수·사진만** 모든 승인 회원의 **동문 찾기** 아래 "아직 가입 전인 동문"에 보여요. 전화, 회사, 이력은 그대로 관리자와 본인만 봐요. 누가 숨겨 달라고 하면 **관리자 → 명단·초대**에서 그 사람 줄의 **미리 보기 숨김**을 누르세요. 처리방침이 바뀌어 회원은 다음 접속 때 한 번 다시 동의해요.

### 동문 카드에 공개 범위 표시 (0008)

`supabase/migrations/0008_directory_scope.sql` 을 SQL Editor 에서 한 번 실행하면, 동문 찾기 카드의 이메일·전화 옆에 "전체 동문 공개", "같은 기수만"이 보여요. 값이 보이는 항목에만 범위가 나오고, 숨긴 항목은 값도 범위도 보이지 않아요. 실행하기 전에도 사이트는 그대로 돌아가요(범위 표시만 빠져요).

### 석사·박사 과정과 여러 기수 (0009)

`supabase/migrations/0009_enrollments.sql` 을 SQL Editor 에서 한 번 실행합니다. **새 화면을 배포하기 전에 먼저** 실행해야 해요(안 하면 가입 첫 화면의 저장과 기수 탭이 실패해요). 여러 번 실행해도 괜찮아요.

- 한 사람이 석사 2기, 박사 4기처럼 과정을 여러 개 가질 수 있어요. 카드에는 "석사 2기 · 박사 4기"로 보이고, 2기 탭과 4기 탭 양쪽에 나와요. 동문 찾기 필터에서 석사·박사를 골라 볼 수 있어요.
- "같은 기수만" 공개, 기수 일정, 기수 알림은 그 사람의 모든 기수를 기준으로 해요.
- 지금 명단은 자기소개 자료의 과정과 학번(5~6번째 자리 65면 박사)으로 석사·박사를 채우고, 자료에 없으면 석사로 둬요.
- 두 기수 자료에 나온 7명(석사 뒤 박사)의 박사 과정도 함께 넣어요.
- 고치기: **관리자 → 명단·초대**의 과정 칸에서 과정을 누르면 석사·박사가 바뀌고, **+ 과정**으로 기수를 더하고, ×로 지워요. "처음 들어온 기수"(명단·회원의 기수)는 가장 이른 과정으로 자동으로 맞춰져요.
- 가입할 때 석사·박사를 고르고, 석사 뒤 박사를 한 동문은 박사 기수로 적어도 명단 이메일 코드가 찾아져요.

### 점검에서 찾은 오류 고치기 (0010)

`supabase/migrations/0010_fixes.sql` 을 SQL Editor 에서 한 번 실행합니다. 여러 번 실행해도 괜찮아요.

- 회원이 탈퇴해도 명단의 석사·박사 과정이 남아요. 이미 지워진 줄은 다시 채우고, **관리자 → 명단·초대**에 "확인 필요"로 보여요. 탈퇴한 뒤 이미 다시 가입한 사람은 자동으로 찾을 수 없으니 과정을 직접 확인해 주세요.
- 신고로 숨긴 글과 댓글을 관리자가 원문 화면의 **다시 보이기**로 되돌릴 수 있어요(실행 전에는 이 버튼이 실패해요).
- 모임장이 소모임 글을 지우면 첨부 사진 파일도 지워져요.

### 기수 방 (0011)

`supabase/migrations/0011_cohort_rooms.sql` 을 SQL Editor 에서 한 번 실행합니다. **새 화면을 배포하기 전에 먼저** 실행해야 해요(안 하면 홈과 이야기의 글 목록이 실패해요). 여러 번 실행해도 괜찮아요.

- 승인된 회원은 자기 기수 방에 바로 들어가요. 석사와 박사 기수가 다르면 두 방 모두예요. 과정을 고치면 들어갈 수 있는 방도 바로 바뀌어요.
- 방의 글, 사진, 댓글, 기수 일정은 그 기수와 관리자만 봐요. 관리자는 신고 처리를 위해 모든 방을 볼 수 있지만, 글은 자기 기수 방에만 쓸 수 있어요.
- 기수 일정은 홈과 **모임 일정**에서도 그 기수에게만 보여요. 예전에 등록한 기수 일정도 같아요.
- 새 글 알림은 그 기수에게만 가요. 회원은 **내 프로필 → 알림**의 "기수 방·소모임 소식"에서 끌 수 있어요.
- 소모임 글의 사진 파일도 이제 그 소모임 멤버만 열 수 있어요.

### 탈퇴와 정보 삭제 요청 (0012)

`supabase/migrations/0012_withdraw.sql` 을 SQL Editor 에서 한 번 실행합니다. **새 화면을 배포하기 전에 먼저** 실행해야 해요(안 하면 새 화면에서 탈퇴와 명단 삭제가 실패해요). 여러 번 실행해도 괜찮아요.

- 탈퇴하면 프로필, 사진, 계정은 지워지고 명단의 이름, 기수, 석사·박사 과정, 이메일만 남아요. 명단에는 "탈퇴"로 보이고, 동문 찾기의 "아직 가입 전인 동문"에는 다시 나오지 않아요.
- 명단 없이 승인한 회원은 남는 정보가 없어요.
- 탈퇴하면서 "명단에 남는 정보도 지워 달라"고 고르면 관리자에게 알림이 가고, **관리자 → 명단·초대** 맨 위에 요청이 떠요. **명단에서 지우기**를 누르면 완전히 지워져요.
- 탈퇴한 뒤나 가입한 적 없는 분이 이메일로 요청하면, 본인인지 확인하고 같은 화면의 명단에서 **삭제**를 눌러 주세요.

### 소모임 닫기와 삭제 (0013)

`supabase/migrations/0013_group_close.sql` 을 SQL Editor 에서 한 번 실행합니다. **새 화면을 배포하기 전에 먼저** 실행해야 해요(안 하면 소모임 닫기·삭제 버튼이 실패해요). 0011 뒤면 되고, 여러 번 실행해도 괜찮아요.

- 닫기: 모임장이나 관리자가 소모임 화면의 **관리 → 소모임 닫기**에서 해요. 관리자는 **관리자 → 소모임**에서도 할 수 있어요. 목록에서 빠지고, 멤버는 지난 글을 계속 봐요.
- 다시 열기: 관리자만 할 수 있어요.
- 완전히 삭제: 관리자만, 닫거나 거절한 소모임에만 할 수 있어요. 글, 댓글, 사진 파일, 일정이 모두 지워지고 되돌릴 수 없어요.

## 7-1. 교수진 올리기

**관리자 → 교수진 → 교수진 추가**에서 이름, 직위, 연구실, 연구 분야, 소개, 이메일, 홈페이지, 사진을 넣고 **동의 메일 보내기**를 눌러요. 교수님은 로그인하지 않고 메일 링크에서 게시될 내용을 확인한 뒤 동의, 거절, 나중에 철회를 할 수 있어요. 동의하신 교수님만 승인된 동문에게 **동문 찾기 → 교수진** 탭에서 보여요. 동의 뒤 내용을 고치면 다시 동의 메일을 보내야 해요.

## 8. 주 1회 백업 (무료 플랜에는 자동 백업이 없어요)

개인정보가 들어 있으니 결과 파일은 암호화해서 관리자만 접근하는 곳에 두고, 저장소에는 절대 올리지 마세요.

```sh
# Project Settings → Database → Connection string(Session pooler) 의 주소를 씁니다
pg_dump "postgresql://postgres.<프로젝트ID>:<DB비밀번호>@<호스트>:5432/postgres" -n public -Fc -f alumni-$(date +%F).dump
gpg -c alumni-$(date +%F).dump   # 암호를 걸고 원본 .dump 는 지웁니다
```

## 9. 시범 운영 체크리스트 (동문 5~10명)

- [ ] 명단 이메일로 로그인 → 바로 승인
- [ ] 다른 이메일(구글)로 로그인 → 명단 이메일 코드로 승인
- [ ] 초대 코드로 승인, 7일 뒤 만료 확인
- [ ] 명단에 없는 사람 → 관리자 승인
- [ ] 사진 올리기와 바꾸기, 변경 이력 보기
- [ ] 전화번호를 "같은 기수만"으로 두고 다른 기수 동문에게 안 보이는지 확인
- [ ] 게시판 글, 사진, 댓글, 신고 → 관리자가 숨기기
- [ ] 일정 등록, 참석 응답, "내 캘린더에 추가"
- [ ] 소모임 개설 신청 → 관리자 승인 → 가입, 소모임 글
- [ ] 소모임 닫기 → 지난 글 보기 → 관리자가 다시 열기, 시험용 소모임 완전히 삭제
- [ ] 휴대폰에서 "홈 화면에 추가" 후 앱처럼 열기
- [ ] 알림 켜기 → 시험 알림, 공지 올리면 알림, 내 글에 댓글 달리면 알림, 관리자에게 가입 신청 알림
- [ ] 관리자 → 사용량 화면 확인

## 10. 나중에 유료로 옮길 때

- Supabase Pro 로 바꾸는 것은 대시보드에서 요금제만 바꾸면 되고 코드는 그대로예요.
- 서버를 옮겨야 하면 `src/lib/api.ts` 한 파일만 고치면 돼요. 화면 코드는 이 파일만 통해 데이터를 읽고 써요.
- 표 구조는 `supabase/migrations/` 의 SQL 파일이 원본이라 어떤 PostgreSQL 에도 다시 만들 수 있어요.
