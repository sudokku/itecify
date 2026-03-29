'use client'

import dynamic from 'next/dynamic'

const EditorShell = dynamic(
  () => import('@/components/editor/EditorShell'),
  { ssr: false }
)

export default function EditorLoader({ projectId }: { projectId: string }) {
  return <EditorShell projectId={projectId} />
}
