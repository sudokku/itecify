import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar'

interface ProjectCardProps {
  project: {
    id: string
    name: string
    createdAt: Date
    owner: {
      name: string | null
      image: string | null
    }
  }
}

function formatRelativeTime(date: Date): string {
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  const now = Date.now()
  const diffMs = date.getTime() - now
  const diffSecs = Math.round(diffMs / 1000)
  const diffMins = Math.round(diffSecs / 60)
  const diffHours = Math.round(diffMins / 60)
  const diffDays = Math.round(diffHours / 24)
  const diffMonths = Math.round(diffDays / 30)
  const diffYears = Math.round(diffDays / 365)

  if (Math.abs(diffSecs) < 60) return rtf.format(diffSecs, 'seconds')
  if (Math.abs(diffMins) < 60) return rtf.format(diffMins, 'minutes')
  if (Math.abs(diffHours) < 24) return rtf.format(diffHours, 'hours')
  if (Math.abs(diffDays) < 30) return rtf.format(diffDays, 'days')
  if (Math.abs(diffMonths) < 12) return rtf.format(diffMonths, 'months')
  return rtf.format(diffYears, 'years')
}

export function ProjectCard({ project }: ProjectCardProps) {
  const ownerInitial = project.owner.name
    ? project.owner.name.charAt(0).toUpperCase()
    : 'U'

  return (
    <Link href={`/editor/${project.id}`}>
      <Card className="border-border/50 hover:border-border hover:shadow-sm transition-colors duration-150 cursor-pointer">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold truncate">
            {project.name}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            <Avatar className="h-5 w-5">
              <AvatarImage
                src={project.owner.image ?? undefined}
                alt={project.owner.name ?? 'Owner'}
              />
              <AvatarFallback className="text-[10px]">
                {ownerInitial}
              </AvatarFallback>
            </Avatar>
            <span className="text-xs text-muted-foreground">
              {project.owner.name} · {formatRelativeTime(project.createdAt)}
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}
