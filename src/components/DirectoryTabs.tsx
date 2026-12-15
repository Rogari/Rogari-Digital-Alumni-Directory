import { NavLink } from 'react-router-dom'

/** 명부 위의 동문 / 교수진 전환 */
export function DirectoryTabs() {
  const cls = ({ isActive }: { isActive: boolean }) =>
    `no-underline px-6 h-10 inline-flex items-center justify-center rounded-[10px] text-[15px] ${isActive ? 'bg-navy text-white font-bold hover:text-white' : 'text-ink-soft hover:bg-sand'}`
  return (
    <nav aria-label="명부 종류" className="inline-flex self-start gap-1 p-1 bg-paper shadow-card rounded-[14px]">
      <NavLink to="/directory" className={cls}>동문</NavLink>
      <NavLink to="/faculty" className={cls}>교수진</NavLink>
    </nav>
  )
}
