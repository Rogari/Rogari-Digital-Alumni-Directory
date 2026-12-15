import { useEffect } from 'react'
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom'
import { syncPush } from '../lib/notify'
import { useMe } from '../lib/session'
import { Avatar } from './ui'
import { LegalFooter } from './LegalPage'

const nav = [
  { to: '/', label: '홈', icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { to: '/directory', also: '/faculty', label: '동문 찾기', icon: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-3.5-3.5' },
  { to: '/board', label: '이야기', icon: 'M4 5h16v11H8l-4 4z' },
  { to: '/calendar', label: '모임 일정', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  { to: '/groups', label: '소모임', icon: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 3-5 6-5s6 2 6 5M14 15c3 0 8 1 8 5' },
]

function Icon({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

export function Layout() {
  const me = useMe()
  const { pathname } = useLocation()
  useEffect(() => { void syncPush() }, [me.id])
  // 교수진 화면도 '동문 찾기' 메뉴에 속해요.
  const on = (n: (typeof nav)[number], isActive: boolean) => isActive || (!!n.also && pathname.startsWith(n.also))
  return (
    <div className="min-h-dvh bg-cream pb-28 md:pb-10">
      <header className="sticky top-0 z-30 bg-cream/90 backdrop-blur">
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-3 md:py-4 flex items-center gap-4">
          <Link to="/" className="flex items-center gap-2.5 font-extrabold text-[17px] md:text-[19px] text-ink hover:text-ink no-underline tracking-tight">
            <img src={`${import.meta.env.BASE_URL}deu-emblem.png`} alt="동의대학교" width={36} height={37} className="w-9 h-9 object-contain" />
            인공지능학과 동문
          </Link>
          <nav className="hidden md:flex mx-auto gap-1 p-1.5 bg-paper rounded-full text-[15px]" aria-label="주 메뉴">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'}
                className={({ isActive }) => `px-[18px] py-2 rounded-full no-underline ${on(n, isActive) ? 'bg-night text-white font-bold hover:text-white' : 'text-ink-soft hover:bg-sand hover:text-ink'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2 ml-auto md:ml-0">
            {me.role === 'admin' && (
              <NavLink to="/admin" className={({ isActive }) => `px-3.5 py-2 rounded-full text-sm font-bold no-underline ${isActive ? 'bg-clay text-white hover:text-white' : 'bg-lilac text-ink hover:text-ink hover:brightness-95'}`}>
                관리자
              </NavLink>
            )}
            <Link to="/me" aria-label="내 프로필" className="rounded-full">
              <Avatar name={me.name || '나'} path={me.photo_path} size={42} />
            </Link>
          </div>
        </div>
      </header>
      <main className="max-w-[1200px] mx-auto px-4 md:px-6 pt-1 md:pt-2">
        <Outlet />
        <LegalFooter className="mt-10 pb-2 justify-center" />
      </main>
      <nav aria-label="하단 메뉴" className="md:hidden fixed bottom-3 inset-x-3 z-30 bg-night rounded-[22px] shadow-[0_8px_30px_rgba(22,22,29,0.25)] mb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}
              className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2.5 text-[11px] no-underline ${on(n, isActive) ? 'text-white font-bold hover:text-white' : 'text-[#A8A8B8] hover:text-white'}`}>
              <Icon d={n.icon} />
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
