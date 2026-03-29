import { auth, signOut } from '@/auth'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import {
  Avatar,
  AvatarImage,
  AvatarFallback,
} from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface UserMenuProps {
  user: {
    name?: string | null
    image?: string | null
  }
}

function UserMenu({ user }: UserMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-1 rounded-md h-8 px-2 hover:bg-muted transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Avatar className="h-8 w-8">
          <AvatarImage
            src={user.image ?? undefined}
            alt={user.name ?? 'User avatar'}
          />
          <AvatarFallback>
            {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
          </AvatarFallback>
        </Avatar>
        <ChevronDown className="h-3 w-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel className="text-sm font-medium">
          {user.name}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <form
          action={async () => {
            'use server'
            await signOut({ redirectTo: '/login' })
          }}
        >
          <DropdownMenuItem asChild>
            <button type="submit" className="w-full cursor-pointer">
              Sign out
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface DashboardHeaderProps {
  user: {
    name?: string | null
    image?: string | null
  }
}

export function DashboardHeader({ user }: DashboardHeaderProps) {
  return (
    <header className="h-12 bg-card border-b border-border px-4 flex items-center justify-between">
      <Link
        href="/dashboard"
        className="text-base font-semibold hover:opacity-80 transition-opacity"
      >
        iTECify
      </Link>
      <UserMenu user={user} />
    </header>
  )
}
