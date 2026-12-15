import { NavLink } from 'react-router-dom'

/** 명부 위의 동문 / 교수진 전환 */
export function DirectoryTabs() {
  const cls = ({ isActive }: { isActive: boolean }) =>
    `no-underline px-5 h-11 inline-flex items-center rounded-full text-[15px] ${isActive ? 'bg-ink text-cream' : 'bg-paper text-ink-soft hover:bg-sand'}`
  return (
    <nav aria-label="명부 종류" className="flex gap-2">
      <NavLink to="/directory" className={cls}>동문</NavLink>
      <NavLink to="/faculty" className={cls}>교수진</NavLink>
    </nav>
  )
}
