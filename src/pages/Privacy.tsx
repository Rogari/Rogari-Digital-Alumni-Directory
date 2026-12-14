import { Link } from 'react-router-dom'

export function Privacy() {
  return (
    <div className="max-w-2xl mx-auto p-6 leading-relaxed">
      <Link to="/">← 돌아가기</Link>
      <h1 className="font-display text-2xl mt-4">개인정보 수집과 이용 안내</h1>
      <h2 className="font-display text-lg mt-6">수집 항목</h2>
      <p>필수: 이름, 기수, 로그인 이메일. 선택: 사진, 연락처(전화, 이메일), 직장, 직함, 연구·관심 분야, 소개, 외부 링크.</p>
      <h2 className="font-display text-lg mt-6">이용 목적</h2>
      <p>동문 확인, 동문 명부 제공, 커뮤니티(게시판, 일정, 소모임) 운영. 다른 목적으로 쓰거나 외부에 제공하지 않아요.</p>
      <h2 className="font-display text-lg mt-6">공개 범위</h2>
      <p>승인된 동문만 명부를 볼 수 있어요. 연락처는 기본 비공개이고, 항목마다 전체 동문, 같은 기수만, 비공개 중에서 직접 고를 수 있어요. 사진은 로그인한 동문에게만 잠시 유효한 주소로 보여 줘요.</p>
      <h2 className="font-display text-lg mt-6">보관 기간</h2>
      <p>탈퇴하면 프로필과 사진을 바로 지워요. 프로필 변경 이력은 분쟁 대응을 위해 관리자만 볼 수 있는 상태로 30일 보관한 뒤 지워요.</p>
      <h2 className="font-display text-lg mt-6">탈퇴</h2>
      <p>내 프로필 화면 맨 아래에서 언제든 탈퇴할 수 있어요.</p>
    </div>
  )
}
