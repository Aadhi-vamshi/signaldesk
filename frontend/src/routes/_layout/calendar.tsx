import { useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import type { IncidentPublic } from '@/client'
import { IncidentsService } from '@/client'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

export const Route = createFileRoute('/_layout/calendar')({
  component: CalendarPage,
  head: () => ({
    meta: [{ title: 'Calendar - SignalDesk' }],
  }),
})

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MAX_INCIDENTS_PER_DAY = 3

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function buildCalendarDays(monthAnchor: Date): Date[] {
  const gridStart = startOfMonth(monthAnchor)
  gridStart.setDate(gridStart.getDate() - gridStart.getDay())

  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(gridStart)
    day.setDate(gridStart.getDate() + index)
    return day
  })
}

function toISODate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return year + '-' + month + '-' + day
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function severityClass(severity?: IncidentPublic['severity']): string {
  switch (severity) {
    case 'Critical':
      return 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'
    case 'High':
      return 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200'
    case 'Medium':
      return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200'
    case 'Low':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200'
    default:
      return 'bg-muted text-muted-foreground'
  }
}

function CalendarPage() {
  const [monthAnchor, setMonthAnchor] = useState(() =>
    startOfMonth(new Date()),
  )
  const days = useMemo(() => buildCalendarDays(monthAnchor), [monthAnchor])

  const { data, isLoading, isError } = useQuery({
    queryKey: ['incidents', 'calendar'],
    queryFn: () => IncidentsService.readIncidents({ limit: 100 }),
  })

  const incidentsByDate = useMemo(() => {
    const map = new Map<string, IncidentPublic[]>()
    for (const incident of data?.data ?? []) {
      if (!incident.due_date) continue
      const dueDate = new Date(incident.due_date + 'T00:00:00')
      if (Number.isNaN(dueDate.getTime())) continue
      const dateKey = toISODate(dueDate)
      const list = map.get(dateKey) ?? []
      list.push(incident)
      map.set(dateKey, list)
    }
    return map
  }, [data])

  const today = new Date()

  return (
    <div className='flex flex-col gap-6'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-bold tracking-tight'>Calendar</h1>
          <p className='text-muted-foreground'>Incidents grouped by due date</p>
        </div>
        <div className='flex items-center gap-2'>
          <Button
            variant='outline'
            size='icon'
            aria-label='Previous month'
            onClick={() =>
              setMonthAnchor((prev) =>
                new Date(prev.getFullYear(), prev.getMonth() - 1, 1),
              )
            }
          >
            <ChevronLeft className='size-4' />
          </Button>
          <span className='min-w-36 text-center text-sm font-medium'>
            {monthAnchor.toLocaleDateString(undefined, {
              month: 'long',
              year: 'numeric',
            })}
          </span>
          <Button
            variant='outline'
            size='icon'
            aria-label='Next month'
            onClick={() =>
              setMonthAnchor((prev) =>
                new Date(prev.getFullYear(), prev.getMonth() + 1, 1),
              )
            }
          >
            <ChevronRight className='size-4' />
          </Button>
          <Button
            variant='outline'
            size='sm'
            onClick={() => setMonthAnchor(startOfMonth(new Date()))}
          >
            Today
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Skeleton className='h-[600px] w-full' />
      ) : isError ? (
        <p className='text-sm text-destructive'>Could not load incidents. Please refresh and try again.</p>
      ) : (
        <div className='overflow-x-auto rounded-lg border'>
          <div className='min-w-[640px]'>
            <div className='grid grid-cols-7 border-b bg-muted/40'>
              {WEEKDAY_LABELS.map((label) => (
                <div
                  key={label}
                  className='p-2 text-center text-xs font-medium text-muted-foreground'
                >
                  {label}
                </div>
              ))}
            </div>
            <div className='grid grid-cols-7'>
              {days.map((day) => {
                const isCurrentMonth =
                  day.getMonth() === monthAnchor.getMonth()
                const isToday = isSameDay(day, today)
                const dayIncidents = incidentsByDate.get(toISODate(day)) ?? []

                return (
                  <div
                    key={day.toISOString()}
                    className={'flex min-h-28 flex-col gap-1 border-b border-r p-1.5 ' + (isCurrentMonth ? '' : 'bg-muted/20')}
                  >
                    <span
                      className={'inline-flex size-6 items-center justify-center rounded-full text-xs ' + (isToday
                        ? 'bg-primary font-semibold text-primary-foreground'
                        : isCurrentMonth
                          ? ''
                          : 'text-muted-foreground')}
                    >
                      {day.getDate()}
                    </span>
                    <div className='flex flex-col gap-1 overflow-hidden'>
                      {dayIncidents.slice(0, MAX_INCIDENTS_PER_DAY).map((incident) => (
                        <Link
                          key={incident.id}
                          to='/incidents/$incidentId'
                          params={{ incidentId: incident.id }}
                          title={incident.title + ' - ' + (incident.severity || 'Medium') + ' / ' + (incident.status || 'Open')}
                          className={'truncate rounded px-1.5 py-0.5 text-xs hover:underline ' + severityClass(incident.severity)}
                        >
                          {incident.title}
                        </Link>
                      ))}
                      {dayIncidents.length > MAX_INCIDENTS_PER_DAY && (
                        <span className='text-xs text-muted-foreground'>
                          +{dayIncidents.length - MAX_INCIDENTS_PER_DAY} more
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
