'use client'

import { useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { toast } from 'sonner'
import * as Y from 'yjs'
import { YDOC_KEYS, type FileNode } from '@itecify/shared'
import { useYjsProvider } from '@/lib/editor/useYjsProvider'
import { useMonacoTabs } from '@/lib/editor/useMonacoTabs'
import { useFileTree, getDescendantIds } from '@/lib/editor/useFileTree'
import { getColorForIndex } from '@/lib/editor/colors'
import Link from 'next/link'
import { Button, buttonVariants } from '@/components/ui/button'
import { Home, Link as LinkIcon, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EditorCursorStyles } from './EditorCursorStyles'
import CollaborativeEditor from './CollaborativeEditor'
import { FileTree } from './FileTree'
import { TabBar } from './TabBar'
import { PresenceBar } from './PresenceBar'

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

  // Stable color derived from user identity — consistent across sessions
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

  // Track node IDs deleted locally so the observer doesn't toast for them
  const localDeletesRef = useRef<Set<string>>(new Set())

  // Handle files deleted or renamed by any peer — update or close tabs accordingly
  useEffect(() => {
    const yFileTree = ydoc.getArray<FileNode>(YDOC_KEYS.FILE_TREE)
    const handler = () => {
      const currentNodes = yFileTree.toArray()
      const nodeById = new Map(currentNodes.map(n => [n.id, n]))
      for (const tab of openTabs) {
        const node = nodeById.get(tab.nodeId)
        if (node) {
          // Node still exists — check if path changed (rename)
          if (node.path !== tab.filePath) {
            renameTab(tab.nodeId, node.path, node.name)
          }
        } else {
          // Node gone — close tab, but only toast for remote deletions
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

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Top Bar */}
      <div className="h-12 flex items-center justify-between px-4 bg-card border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          {/* Home button */}
          <Link
            href="/dashboard"
            aria-label="Back to dashboard"
            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'h-8 w-8')}
          >
            <Home className="h-4 w-4" />
          </Link>
          {/* Sidebar toggle */}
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
              // Mark all open tabs for this node + descendants as local deletes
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
