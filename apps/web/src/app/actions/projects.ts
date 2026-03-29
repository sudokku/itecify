'use server'

import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { revalidatePath } from 'next/cache'

export async function createProject(
  name: string
): Promise<{ id: string } | { error: string }> {
  const session = await auth()
  if (!session?.user?.id) return { error: 'Unauthorized' }

  const trimmed = name.trim()
  if (!trimmed) return { error: 'Project name is required' }
  if (trimmed.length > 100) return { error: 'Project name too long' }

  try {
    const project = await prisma.project.create({
      data: { name: trimmed, ownerId: session.user.id },
    })
    revalidatePath('/dashboard')
    return { id: project.id }
  } catch {
    return { error: 'Failed to create project. Please try again.' }
  }
}
