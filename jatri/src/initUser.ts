'use client'

import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import useGetMe from '@/shared/hooks/useGetMe'
import { useEffect, useRef } from 'react'
import { getSocket, fetchSocketToken } from './lib/socket'

function InitUser() {
  const { data: session, status, update } = useSession()
  const accountId = session?.user?.id
  const sessionRole = session?.user?.role
  const { userData, refetch } = useGetMe(status === 'authenticated')
  const router = useRouter()
  const updatingRole = useRef(false)
  const lastRoleAttemptAt = useRef(0)

  useEffect(() => {
    if (status !== 'authenticated' || !accountId) return
    // Reuse the current account's server-loaded profile. Never accept a role
    // supplied to the Auth.js client update as an authorization decision.
    const profileRole = userData?.role
    if (!profileRole || String(userData?._id) !== accountId || profileRole === sessionRole ||
        updatingRole.current || Date.now() - lastRoleAttemptAt.current < 3_000) return
    updatingRole.current = true
    lastRoleAttemptAt.current = Date.now()
    void update({ refreshRole: true }).then((refreshed) => {
      if (refreshed?.user?.id === accountId && refreshed.user.role === profileRole) router.refresh()
    }).catch(() => {
      // A later focus or page load can retry; the server still enforces roles.
    }).finally(() => {
      updatingRole.current = false
    })
  }, [accountId, router, sessionRole, status, update, userData])

  useEffect(() => {
    if (status !== 'authenticated' || !accountId) return
    const onReturn = () => {
      if (document.visibilityState === 'visible') void refetch()
    }
    document.addEventListener('visibilitychange', onReturn)
    return () => document.removeEventListener('visibilitychange', onReturn)
  }, [accountId, refetch, status])

  useEffect(() => {
    if (status === 'authenticated' && accountId) {
      getSocket({ userId: accountId })
      void fetchSocketToken()
    }
  }, [accountId, sessionRole, status])

  return null
}

export default InitUser
