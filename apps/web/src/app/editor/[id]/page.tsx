import { Suspense } from 'react'
import dynamic from 'next/dynamic'

const EditorShell = dynamic(
  () => import('@/components/editor/EditorShell'),
  { ssr: false }
)

export default async function EditorPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center text-muted-foreground">
          Loading editor...
        </div>
      }
    >
      <EditorShell projectId={id} />
    </Suspense>
  )
}
