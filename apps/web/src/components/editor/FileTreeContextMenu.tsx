'use client'

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { Copy, File, Folder, Pencil, Trash2 } from 'lucide-react'

interface FileTreeContextMenuProps {
  children: React.ReactNode
  onNewFile: () => void
  onNewFolder: () => void
  onRename: () => void
  onDelete: () => void
  onDuplicate: () => void
  isFile: boolean
}

export function FileTreeContextMenu({
  children,
  onNewFile,
  onNewFolder,
  onRename,
  onDelete,
  onDuplicate,
  isFile,
}: FileTreeContextMenuProps) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-48">
        <ContextMenuItem onClick={onNewFile}>
          <File className="mr-2 h-4 w-4" />
          New File
        </ContextMenuItem>
        <ContextMenuItem onClick={onNewFolder}>
          <Folder className="mr-2 h-4 w-4" />
          New Folder
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={onRename}>
          <Pencil className="mr-2 h-4 w-4" />
          Rename File
        </ContextMenuItem>
        {isFile && (
          <ContextMenuItem onClick={onDuplicate}>
            <Copy className="mr-2 h-4 w-4" />
            Duplicate File
          </ContextMenuItem>
        )}
        <ContextMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
          <Trash2 className="mr-2 h-4 w-4" />
          Delete {isFile ? 'File' : 'Folder'}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
