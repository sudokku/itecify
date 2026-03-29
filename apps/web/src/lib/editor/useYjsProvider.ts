'use client'

import { useEffect, useRef, useState } from 'react'
import * as Y from 'yjs'
import { HocuspocusProvider } from '@hocuspocus/provider'

interface UseYjsProviderOptions {
  projectId: string
  userName: string
  userColor: string
  userImage?: string
}

interface UseYjsProviderReturn {
  ydoc: Y.Doc
  provider: HocuspocusProvider | null
  connected: boolean
  synced: boolean
}

export function useYjsProvider({
  projectId,
  userName,
  userColor,
  userImage,
}: UseYjsProviderOptions): UseYjsProviderReturn {
  const ydocRef = useRef<Y.Doc>(new Y.Doc())
  const providerRef = useRef<HocuspocusProvider | null>(null)
  const [connected, setConnected] = useState(false)
  const [synced, setSynced] = useState(false)

  useEffect(() => {
    const ydoc = ydocRef.current
    let destroyed = false

    const provider = new HocuspocusProvider({
      url: `ws://localhost:3001`,
      name: projectId,
      document: ydoc,
      // Token as function — called on every (re)connect for fresh JWT
      token: async () => {
        const res = await fetch('/api/auth/ws-token')
        if (!res.ok) throw new Error('Failed to fetch WS token')
        const { token } = await res.json()
        return token
      },
      onAuthenticated() {
        if (destroyed) return
        // Set awareness fields after auth succeeds
        provider.setAwarenessField('user', {
          name: userName,
          color: userColor,
          image: userImage ?? null,
        })
      },
      onAuthenticationFailed({ reason }) {
        console.error('[editor] WS auth failed:', reason)
      },
      onConnect() {
        if (!destroyed) setConnected(true)
      },
      onDisconnect() {
        if (!destroyed) setConnected(false)
      },
      onSynced({ state }) {
        if (!destroyed) setSynced(state)
      },
    })

    providerRef.current = provider

    // PRES-03: clear awareness on tab close (use 'unload', not 'beforeunload')
    const handleUnload = () => {
      provider.awareness?.setLocalState(null)
    }
    window.addEventListener('unload', handleUnload)

    return () => {
      destroyed = true
      window.removeEventListener('unload', handleUnload)
      provider.awareness?.setLocalState(null)
      provider.destroy()
      providerRef.current = null
    }
  }, [projectId, userName, userColor, userImage])

  return {
    ydoc: ydocRef.current,
    provider: providerRef.current,
    connected,
    synced,
  }
}
