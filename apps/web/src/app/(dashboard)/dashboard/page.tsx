import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import { ProjectGrid } from '@/components/dashboard/ProjectGrid'
import { NewProjectDialog } from '@/components/dashboard/NewProjectDialog'

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const projects = await prisma.project.findMany({
    where: { ownerId: session.user.id },
    orderBy: { createdAt: 'desc' },
    include: { owner: { select: { name: true, image: true } } },
  })

  return (
    <main className="px-6 lg:px-12 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">My Projects</h1>
        <NewProjectDialog />
      </div>
      <div className="mt-6">
        <ProjectGrid projects={projects} user={session.user} />
      </div>
    </main>
  )
}
