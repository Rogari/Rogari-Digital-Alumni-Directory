import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { auth, signup, type Session } from './api'
import type { Member } from './types'

interface Ctx {
  session: Session | null
  member: Member | null
  loading: boolean
  refresh: () => Promise<void>
}

const SessionContext = createContext<Ctx>({ session: null, member: null, loading: true, refresh: async () => {} })

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [member, setMember] = useState<Member | null>(null)
  const [loading, setLoading] = useState(true)
  const currentUser = useRef<string | undefined>(undefined)

  const load = useCallback(async (s: Session | null, silent = false) => {
    if (!s) { setSession(null); setMember(null); setLoading(false); return }
    if (!silent) setLoading(true)
    setSession(s)
    try {
      setMember(await signup.bootstrap())
    } catch (e) {
      console.error(e)
      setMember(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    auth.session().then((s) => { currentUser.current = s?.user.id; return load(s) }).catch(() => setLoading(false))
    return auth.onChange((s) => {
      // 토큰 갱신마다 다시 부르지 않도록 사용자가 바뀔 때만 새로 읽습니다.
      if (s?.user.id !== currentUser.current) {
        currentUser.current = s?.user.id
        setTimeout(() => load(s), 0)
      } else {
        setSession(s)
      }
    })
  }, [load])

  const refresh = useCallback(async () => {
    const s = await auth.session()
    await load(s, true)
  }, [load])

  return <SessionContext.Provider value={{ session, member, loading, refresh }}>{children}</SessionContext.Provider>
}

export function useSession() {
  return useContext(SessionContext)
}

export function useMe(): Member {
  const { member } = useContext(SessionContext)
  if (!member) throw new Error('로그인이 필요해요')
  return member
}

/** 비밀번호를 정했는지. 비밀번호를 저장할 때 로그인 정보(user_metadata)에 표시해 둡니다. */
export function useHasPassword() {
  const { session } = useContext(SessionContext)
  return session?.user.user_metadata?.has_password === true
}
