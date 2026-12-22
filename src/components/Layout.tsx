import { useEffect, type ComponentType } from 'react'
import { IconCalendarEvent, IconHome, IconMessages, IconSearch, IconUsersGroup, type IconProps } from '@tabler/icons-react'
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom'
import { syncPush } from '../lib/notify'
import { useMe } from '../lib/session'
import { Avatar } from './ui'
import { LegalFooter } from './LegalPage'

const nav: { to: string; also?: string; label: string; icon: ComponentType<IconProps> }[] = [
  { to: '/', label: '홈', icon: IconHome },
  { to: '/directory', also: '/faculty', label: '동문 찾기', icon: IconSearch },
  { to: '/board', label: '이야기', icon: IconMessages },
  { to: '/calendar', label: '모임 일정', icon: IconCalendarEvent },
  { to: '/groups', also: '/cohorts', label: '소모임', icon: IconUsersGroup },
]

export function Layout() {
  const me = useMe()
  const { pathname } = useLocation()
  useEffect(() => { void syncPush() }, [me.id])
  // 교수진 화면은 '동문 찾기', 기수 방은 '소모임' 메뉴에 속해요.
  const on = (n: (typeof nav)[number], isActive: boolean) => isActive || (!!n.also && pathname.startsWith(n.also))
  return (
    <div className="min-h-dvh bg-cream pb-24 md:pb-10">
      <header className="sticky top-0 z-30 bg-cream/90 backdrop-blur">
        <div className="max-w-[1240px] mx-auto px-4 md:px-8 py-3 md:py-4 flex items-center gap-4">
          <Link to="/" className="flex items-center gap-2.5 font-display font-bold text-[17px] md:text-[19px] text-ink hover:text-ink no-underline tracking-[-0.02em]">
            <img src={`${import.meta.env.BASE_URL}deu-emblem.png`} alt="동의대학교" width={36} height={37} className="w-9 h-9 object-contain" />
            인공지능학과 동문
          </Link>
          <nav className="hidden md:flex mx-auto gap-1 text-[15px]" aria-label="주 메뉴">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'}
                className={({ isActive }) => `px-4 h-11 inline-flex items-center rounded-[12px] no-underline ${on(n, isActive) ? 'bg-clay-soft text-clay-dark font-bold hover:text-clay-dark' : 'text-ink-soft hover:bg-sand hover:text-ink'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2 ml-auto md:ml-0">
            {me.role === 'admin' && (
              <NavLink to="/admin" className={({ isActive }) => `px-3.5 h-11 inline-flex items-center rounded-[12px] text-sm font-bold no-underline ${isActive ? 'bg-clay-soft text-clay-dark hover:text-clay-dark' : 'bg-sand text-ink hover:text-ink'}`}>
                관리자
              </NavLink>
            )}
            <Link to="/me" aria-label="내 프로필" className="rounded-full">
              <Avatar name={me.name || '나'} path={me.photo_path} size={42} />
            </Link>
          </div>
        </div>
      </header>
      <main className="max-w-[1240px] mx-auto px-4 md:px-8 pt-1 md:pt-2">
        <Outlet />
        <LegalFooter className="mt-10 pb-2 justify-center" />
      </main>
      <nav aria-label="하단 메뉴" className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-paper border-t border-line pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}
              className={({ isActive }) => `flex flex-col items-center gap-0.5 pt-2 pb-2.5 min-h-14 text-xs no-underline ${on(n, isActive) ? 'text-clay-dark font-bold hover:text-clay-dark' : 'text-muted hover:text-ink'}`}>
              <n.icon size={22} stroke={2} aria-hidden="true" />
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
