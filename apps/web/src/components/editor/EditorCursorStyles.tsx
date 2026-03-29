'use client'

import { useEffect, useRef } from 'react'
import type { Awareness } from 'y-protocols/awareness'

interface AwarenessUser {
  name: string
  color: string
  image?: string | null
}

export function EditorCursorStyles({ awareness }: { awareness: Awareness }) {
  const styleRef = useRef<HTMLStyleElement | null>(null)

  useEffect(() => {
    const style = document.createElement('style')
    style.setAttribute('data-editor-cursors', 'true')
    document.head.appendChild(style)
    styleRef.current = style

    function updateStyles() {
      const rules: string[] = []
      awareness.getStates().forEach((state, clientId) => {
        if (clientId === awareness.clientID) return
        const user = state.user as AwarenessUser | undefined
        if (!user) return
        const color = user.color
        const name = CSS.escape(user.name)
        rules.push(`
          .yRemoteSelection-${clientId} {
            background-color: ${color}33;
          }
          .yRemoteSelectionHead-${clientId} {
            position: relative;
            border-left: 2px solid ${color};
            border-bottom: 2px solid ${color};
            height: 100%;
          }
          .yRemoteSelectionHead-${clientId}::after {
            content: "${name}";
            background-color: ${color};
            color: #fff;
            font-size: 11px;
            font-family: var(--font-geist-sans), sans-serif;
            padding: 1px 4px;
            border-radius: 2px;
            position: absolute;
            top: -18px;
            left: -2px;
            white-space: nowrap;
            pointer-events: none;
          }
        `)
      })
      style.textContent = rules.join('\n')
    }

    awareness.on('change', updateStyles)
    updateStyles()

    return () => {
      awareness.off('change', updateStyles)
      style.remove()
      styleRef.current = null
    }
  }, [awareness])

  return null
}
