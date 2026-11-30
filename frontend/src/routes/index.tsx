import { createFileRoute, redirect } from '@tanstack/react-router'
import { isLoggedIn } from '@/hooks/useAuth'

export const Route = createFileRoute('/')({
  beforeLoad: () => {
    throw redirect({ to: isLoggedIn() ? '/dashboard' : '/login' })
  },
})

