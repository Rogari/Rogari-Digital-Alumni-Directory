import { NavLink, Link, Outlet, useLocation } from 'react-router-dom'
import { useMe } from '../lib/session'
import { Avatar } from './ui'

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
  // 교수진 화면도 '동문 찾기' 메뉴에 속해요.
  const on = (n: (typeof nav)[number], isActive: boolean) => isActive || (!!n.also && pathname.startsWith(n.also))
  return (
    <div className="min-h-dvh bg-cream pb-24 md:pb-10 overflow-x-clip">
      <header className="sticky top-0 z-30 navy-band">
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-3 md:py-4 flex items-center gap-4">
          <Link to="/" className="flex items-center gap-2.5 font-display font-extrabold text-[18px] md:text-[21px] text-white hover:text-white no-underline">
            <svg width="32" height="32" viewBox="0 0 34 34" aria-hidden="true"><path d="M17 3 L31 10 L17 17 L3 10 Z" fill="#D4AF5A" /><path d="M8 14 V22 C8 25 26 25 26 22 V14" fill="none" stroke="#D4AF5A" strokeWidth="2.4" /></svg>
            우리 AI대학원 동문
          </Link>
          <nav className="hidden md:flex flex-1 justify-center gap-1 text-base" aria-label="주 메뉴">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'}
                className={({ isActive }) => `px-4 py-2.5 rounded-[10px] no-underline ${on(n, isActive) ? 'bg-white/15 text-white font-bold hover:text-white' : 'text-navy-text hover:bg-white/10 hover:text-white'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2 ml-auto md:ml-0">
            {me.role === 'admin' && (
              <NavLink to="/admin" className={({ isActive }) => `px-3 py-2 rounded-[10px] text-sm no-underline ${isActive ? 'bg-gold text-navy font-bold hover:text-navy' : 'text-gold border border-gold/60 hover:bg-white/10 hover:text-gold'}`}>
                관리자
              </NavLink>
            )}
            <Link to="/me" aria-label="내 프로필" className="rounded-full ring-2 ring-gold ring-offset-2 ring-offset-navy">
              <Avatar name={me.name || '나'} path={me.photo_path} size={40} />
            </Link>
          </div>
        </div>
      </header>
      <main className={`max-w-[1200px] mx-auto px-4 md:px-6 ${pathname === '/' ? '' : 'pt-5 md:pt-7'}`}>
        <Outlet />
      </main>
      <nav aria-label="하단 메뉴" className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-paper border-t border-line pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}
              className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] no-underline ${on(n, isActive) ? 'text-clay font-bold' : 'text-muted'}`}>
              <Icon d={n.icon} />
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
