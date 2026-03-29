import { Suspense } from 'react'
import EditorLoader from './EditorLoader'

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
      <EditorLoader projectId={id} />
    </Suspense>
  )
}
