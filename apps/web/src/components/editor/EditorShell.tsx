'use client'

import { useSession } from 'next-auth/react'
import { useYjsProvider } from '@/lib/editor/useYjsProvider'
import { getColorForIndex } from '@/lib/editor/colors'
import { EditorCursorStyles } from './EditorCursorStyles'
import CollaborativeEditor from './CollaborativeEditor'
import { useMonacoTabs } from '@/lib/editor/useMonacoTabs'

interface EditorShellProps {
  projectId: string
}

export default function EditorShell({ projectId }: EditorShellProps) {
  const { data: session } = useSession()

  const userName = session?.user?.name ?? 'Anonymous'
  const userImage = session?.user?.image ?? undefined

  // Derive a stable color from session user email hash or fallback to index 0
  // We use a simple stable approach: pick index 0 until awareness clientID is available
  // Color will be re-derived after provider connects via clientID
  const tempColorIndex = 0
  const userColor = getColorForIndex(tempColorIndex)

  const { ydoc, provider, connected, synced } = useYjsProvider({
    projectId,
    userName,
    userColor,
    userImage,
  })

  // Use clientID from awareness for stable per-connection color
  const clientID = provider?.awareness?.clientID ?? 0
  const stableColor = getColorForIndex(clientID)

  // Update awareness user color once we have a stable clientID
  // (provider sets awareness after onAuthenticated, so this is fine)

  const awareness = provider?.awareness ?? null

  const {
    openTabs,
    activeFilePath,
    setActiveFilePath,
    openTab,
    closeTab,
    viewStateCache,
    getOrCreateModel,
  } = useMonacoTabs()

  const connectionStatus = !provider
    ? 'Connecting...'
    : !connected
      ? 'Reconnecting...'
      : synced
        ? 'Connected'
        : 'Syncing...'

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Top bar */}
      <div className="h-12 flex items-center px-4 bg-card border-b border-border shrink-0 justify-between">
        <span className="text-sm font-medium text-foreground truncate">
          Project: {projectId}
        </span>
        <div className="flex items-center gap-3">
          {/* Presence bar placeholder — Plan 04 fills this */}
          <div className="text-xs text-muted-foreground">
            {!connected && provider ? (
              <span className="text-amber-500">Reconnecting...</span>
            ) : (
              <span
                className={
                  connected
                    ? synced
                      ? 'text-emerald-500'
                      : 'text-amber-500'
                    : 'text-muted-foreground'
                }
              >
                {connectionStatus}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Content row */}
      <div className="flex flex-1 overflow-hidden">
        {/* File tree area — Plan 03 fills this */}
        <div className="w-[240px] shrink-0 bg-card border-r border-border flex items-center justify-center">
          <span className="text-xs text-muted-foreground tracking-widest">FILES</span>
        </div>

        {/* Center column */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Tab bar area — Plan 03 fills this */}
          <div className="h-9 border-b border-border shrink-0 bg-background flex items-center px-2">
            {openTabs.length === 0 ? (
              <span className="text-xs text-muted-foreground">No files open</span>
            ) : (
              openTabs.map((tab) => (
                <div
                  key={tab.filePath}
                  className={`flex items-center gap-1 px-3 h-full text-xs cursor-pointer border-r border-border ${
                    activeFilePath === tab.filePath
                      ? 'bg-background text-foreground'
                      : 'bg-card text-muted-foreground hover:text-foreground'
                  }`}
                  onClick={() => setActiveFilePath(tab.filePath)}
                >
                  <span>{tab.fileName}</span>
                  <button
                    className="ml-1 text-muted-foreground hover:text-foreground"
                    onClick={(e) => {
                      e.stopPropagation()
                      closeTab(tab.filePath)
                    }}
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Editor area */}
          <div className="flex-1 overflow-hidden">
            {awareness ? (
              <>
                <EditorCursorStyles awareness={awareness} />
                <CollaborativeEditor
                  ydoc={ydoc}
                  awareness={awareness}
                  activeFilePath={activeFilePath}
                  viewStateCache={viewStateCache}
                  getOrCreateModel={getOrCreateModel}
                />
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm h-full">
                Connecting to collaboration server...
              </div>
            )}
          </div>
        </div>

        {/* Right panel */}
        <div className="w-[280px] shrink-0 border-l border-border flex flex-col">
          {/* AI Peer half */}
          <div className="flex-1 flex flex-col items-center justify-center border-b border-border">
            <span className="text-sm font-medium text-foreground">AI Peer</span>
            <span className="text-xs text-muted-foreground mt-1">(coming soon)</span>
          </div>
          {/* Terminal half */}
          <div className="flex-1 flex flex-col items-center justify-center">
            <span className="text-sm font-medium text-foreground">Terminal</span>
            <span className="text-xs text-muted-foreground mt-1">(coming soon)</span>
          </div>
        </div>
      </div>
    </div>
  )
}
