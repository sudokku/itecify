'use client'

import { useEffect, useState } from 'react'
import type { Awareness } from 'y-protocols/awareness'

interface ConnectedUser {
  clientId: number
  name: string
  color: string
  image?: string | null
}

interface PresenceBarProps {
  awareness: Awareness
  currentUserName: string
}

export function PresenceBar({ awareness, currentUserName }: PresenceBarProps) {
  const [users, setUsers] = useState<ConnectedUser[]>([])

  useEffect(() => {
    function updateUsers() {
      const result: ConnectedUser[] = []
      awareness.getStates().forEach((state, clientId) => {
        const user = state.user as { name: string; color: string; image?: string | null } | undefined
        if (!user) return
        result.push({ clientId, name: user.name, color: user.color, image: user.image })
      })
      setUsers(result)
    }

    awareness.on('change', updateUsers)
    updateUsers()
    return () => awareness.off('change', updateUsers)
  }, [awareness])

  // Sort: current user first
  const sorted = [...users].sort((a, b) => {
    if (a.name === currentUserName) return -1
    if (b.name === currentUserName) return 1
    return 0
  })

  const visible = sorted.slice(0, 6)
  const overflow = sorted.length - 6

  return (
    <div className="flex items-end gap-0">
      {visible.map((user, i) => {
        const isMe = user.name === currentUserName
        return (
          <div
            key={user.clientId}
            className={`flex flex-col items-center ${i > 0 ? '-ml-1.5' : ''}`}
          >
            {user.image ? (
              <img
                src={user.image}
                alt={user.name}
                className="w-7 h-7 rounded-full ring-2 object-cover"
                style={{ '--tw-ring-color': user.color } as React.CSSProperties}
              />
            ) : (
              <div
                className="w-7 h-7 rounded-full ring-2 flex items-center justify-center text-white text-xs font-semibold"
                style={
                  { backgroundColor: user.color, '--tw-ring-color': user.color } as React.CSSProperties
                }
              >
                {user.name.charAt(0).toUpperCase()}
              </div>
            )}
            {isMe && (
              <span className="text-[10px] text-muted-foreground leading-none mt-0.5">You</span>
            )}
          </div>
        )
      })}
      {overflow > 0 && (
        <div className="-ml-1.5 w-7 h-7 rounded-full bg-muted flex items-center justify-center text-xs text-muted-foreground font-medium">
          +{overflow}
        </div>
      )}
    </div>
  )
}
