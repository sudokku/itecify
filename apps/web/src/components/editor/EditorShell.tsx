'use client'

import { useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { toast } from 'sonner'
import * as Y from 'yjs'
import { YDOC_KEYS, type FileNode } from '@itecify/shared'
import { getCurrentFileContent } from '@itecify/shared'
import { useYjsProvider } from '@/lib/editor/useYjsProvider'
import { useMonacoTabs } from '@/lib/editor/useMonacoTabs'
import { useFileTree, getDescendantIds } from '@/lib/editor/useFileTree'
import { getColorForIndex } from '@/lib/editor/colors'
import { io, Socket } from 'socket.io-client'
import type { ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { Button, buttonVariants } from '@/components/ui/button'
import { Home, Link as LinkIcon, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EditorCursorStyles } from './EditorCursorStyles'
import CollaborativeEditor from './CollaborativeEditor'
import { FileTree } from './FileTree'
import { TabBar } from './TabBar'
import { PresenceBar } from './PresenceBar'
import { RunButton } from './RunButton'

// SSR-safe dynamic import for TerminalPanel (xterm.js requires browser APIs)
const TerminalPanel = dynamic(
  () => import('./TerminalPanel').then((m) => ({ default: m.TerminalPanel })),
  { ssr: false },
)

// SSR-safe dynamic import for AIPanelTabs (uses Y.js browser APIs)
const AIPanelTabs = dynamic(
  () => import('./AIPanelTabs').then((m) => ({ default: m.AIPanelTabs })),
  { ssr: false },
)

interface EditorShellProps {
  projectId: string
}

function hashCode(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

export default function EditorShell({ projectId }: EditorShellProps) {
  const { data: session } = useSession()

  const userName = session?.user?.name ?? 'Anonymous'
  const userImage = session?.user?.image ?? undefined

  const userColor = getColorForIndex(
    hashCode(session?.user?.email ?? session?.user?.name ?? 'anon')
  )

  const { ydoc, provider, connected, synced } = useYjsProvider({
    projectId,
    userName,
    userColor,
    userImage,
  })

  const {
    openTabs,
    activeFilePath,
    setActiveFilePath,
    openTab,
    closeTab,
    closeTabByPath,
    renameTab,
    viewStateCache,
    getOrCreateModel,
  } = useMonacoTabs()

  const { nodes, addFile, renameFile, deleteFile, duplicateFile } = useFileTree(ydoc)

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const localDeletesRef = useRef<Set<string>>(new Set())

  // Socket.io connection to Express server (port 3002) for sandbox/terminal events
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null)
  const [socket, setSocket] = useState<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null)

  useEffect(() => {
    const s = io('http://localhost:3002', {
      query: { projectId },
    }) as Socket<ServerToClientEvents, ClientToServerEvents>

    socketRef.current = s
    setSocket(s)

    const handleConnect = () => setSocket(s)
    const handleDisconnect = () => setSocket(null)

    s.on('connect', handleConnect)
    s.on('disconnect', handleDisconnect)

    return () => {
      s.off('connect', handleConnect)
      s.off('disconnect', handleDisconnect)
      s.disconnect()
      socketRef.current = null
    }
  }, [projectId])

  // Handle files deleted or renamed by any peer
  useEffect(() => {
    const yFileTree = ydoc.getArray<FileNode>(YDOC_KEYS.FILE_TREE)
    const handler = () => {
      const currentNodes = yFileTree.toArray()
      const nodeById = new Map(currentNodes.map(n => [n.id, n]))
      for (const tab of openTabs) {
        const node = nodeById.get(tab.nodeId)
        if (node) {
          if (node.path !== tab.filePath) {
            renameTab(tab.nodeId, node.path, node.name)
          }
        } else {
          closeTabByPath(tab.filePath)
          if (localDeletesRef.current.has(tab.nodeId)) {
            localDeletesRef.current.delete(tab.nodeId)
          } else {
            toast.info(`${tab.fileName} was deleted by another user`)
          }
        }
      }
    }
    yFileTree.observe(handler)
    return () => yFileTree.unobserve(handler)
  }, [ydoc, openTabs, closeTabByPath, renameTab])

  const awareness = provider?.awareness ?? null

  // Derive activeFile for RunButton from the active Monaco tab + Y.Text content
  const activeFileForRun = activeFilePath
    ? {
        name: activeFilePath.split('/').pop()!,
        content: getCurrentFileContent(ydoc, activeFilePath) ?? '',
      }
    : null

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Top Bar */}
      <div className="h-12 flex items-center justify-between px-4 bg-card border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard"
            aria-label="Back to dashboard"
            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'h-8 w-8')}
          >
            <Home className="h-4 w-4" />
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setSidebarCollapsed(prev => !prev)}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </Button>
          <span className="text-base font-semibold truncate">{projectId}</span>
          {!connected && provider && (
            <span className="text-xs text-amber-500">Reconnecting...</span>
          )}
          {connected && !synced && (
            <span className="text-xs text-muted-foreground">Syncing...</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {socket && activeFileForRun && (
            <RunButton projectId={projectId} activeFile={activeFileForRun} socket={socket} />
          )}
          {awareness && (
            <PresenceBar
              awareness={awareness}
              currentUserName={session?.user?.name ?? 'Anonymous'}
            />
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-label="Copy editor link"
            onClick={() => {
              navigator.clipboard.writeText(window.location.href)
              toast.success('Link copied')
            }}
          >
            <LinkIcon className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* File Tree Sidebar */}
        <div
          className={`shrink-0 bg-card border-r border-border transition-all duration-200 ease-in-out overflow-hidden ${
            sidebarCollapsed ? 'w-0' : 'w-[240px]'
          }`}
        >
          <FileTree
            nodes={nodes}
            selectedFilePath={activeFilePath}
            onFileSelect={openTab}
            onAddFile={addFile}
            onRenameFile={renameFile}
            onDeleteFile={id => {
              const idsToDelete = new Set([id, ...getDescendantIds(id, nodes)])
              for (const tab of openTabs) {
                if (idsToDelete.has(tab.nodeId)) {
                  localDeletesRef.current.add(tab.nodeId)
                }
              }
              const result = deleteFile(id)
              return result
            }}
            onDuplicateFile={duplicateFile}
          />
        </div>

        {/* Center: Tab Bar + Editor */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <TabBar
            tabs={openTabs}
            activeFilePath={activeFilePath}
            onSelectTab={setActiveFilePath}
            onCloseTab={closeTab}
          />
          <div className="flex-1 overflow-hidden relative">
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

        {/* Right Panel */}
        <div className="w-[280px] shrink-0 border-l border-border flex flex-col">
          <div className="flex-1 min-h-0 border-b border-border">
            {socket && ydoc ? (
              <AIPanelTabs
                ydoc={ydoc}
                socket={socket}
                projectId={projectId}
                activeFilePath={activeFilePath}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center">
                <span className="text-sm font-medium text-foreground">AI Peer</span>
                <span className="text-xs text-muted-foreground mt-1">Connecting...</span>
              </div>
            )}
          </div>
          {/* Terminal Panel — wired to Express Socket.io server (port 3002) */}
          <div className="flex-1 min-h-0">
            {socket ? (
              <TerminalPanel projectId={projectId} socket={socket} />
            ) : (
              <div className="flex h-full flex-col items-center justify-center">
                <span className="text-sm font-medium text-foreground">Terminal</span>
                <span className="text-xs text-muted-foreground mt-1">Connecting...</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
