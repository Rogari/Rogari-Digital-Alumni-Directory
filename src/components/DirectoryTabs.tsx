import { NavLink } from 'react-router-dom'

/** 명부 위의 동문 / 교수진 전환 (Segmented control 모양) */
export function DirectoryTabs() {
  const cls = ({ isActive }: { isActive: boolean }) =>
    `no-underline px-5 h-11 inline-flex items-center justify-center rounded-[10px] text-[15px] ${isActive ? 'bg-paper text-ink font-bold hover:text-ink' : 'text-ink-soft hover:text-ink'}`
  return (
    <nav aria-label="명부 종류" className="inline-flex self-start gap-1 p-1 bg-segment rounded-[12px]">
      <NavLink to="/directory" className={cls}>동문</NavLink>
      <NavLink to="/faculty" className={cls}>교수진</NavLink>
    </nav>
  )
}
