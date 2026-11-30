import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  CircleDot,
  Clock,
  ShieldAlert,
} from "lucide-react"

import type { IncidentPublic } from "@/client"
import { IncidentsService } from "@/client"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import useAuth from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout/dashboard")({
  component: Dashboard,
  head: () => ({
    meta: [{ title: "Dashboard - SignalDesk" }],
  }),
})

const PREVIEW_SIZE = 5

function useDashboardData() {
  return useQuery({
    queryKey: ["incidents", "dashboard"],
    queryFn: () => IncidentsService.readIncidents({ limit: 100 }),
  })
}

function StatCard({
  title,
  value,
  icon: Icon,
  accent,
  loading,
}: {
  title: string
  value: number
  icon: typeof CircleDot
  accent: string
  loading: boolean
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          {loading ? (
            <Skeleton className="mt-2 h-8 w-12" />
          ) : (
            <p className="text-3xl font-bold tracking-tight">{value}</p>
          )}
        </div>
        <div className={`flex size-10 items-center justify-center rounded-full ${accent}`}>
          <Icon className="size-5" />
        </div>
      </CardContent>
    </Card>
  )
}

function IncidentList({
  incidents,
  loading,
}: {
  incidents: IncidentPublic[]
  loading: boolean
}) {
  if (loading) {
    return (
      <div className="flex flex-col gap-3">
        {[1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-12 w-full" />
        ))}
      </div>
    )
  }

  if (incidents.length === 0) {
    return <p className="text-sm text-muted-foreground">No incidents to display.</p>
  }

  return (
    <div className="flex flex-col divide-y">
      {incidents.map((incident) => (
        <Link
          key={incident.id}
          to="/incidents/$incidentId"
          params={{ incidentId: incident.id }}
          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 hover:bg-muted/40"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{incident.title}</p>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {incident.affected_services || "No affected service specified"}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <Badge variant="outline">{incident.severity || "Medium"}</Badge>
            <span className="text-xs text-muted-foreground">
              {incident.status || "Open"}
            </span>
          </div>
        </Link>
      ))}
    </div>
  )
}

function Dashboard() {
  const { user: currentUser } = useAuth()
  const incidentsQuery = useDashboardData()
  const incidents = incidentsQuery.data?.data ?? []
  const loading = incidentsQuery.isLoading

  const openCount = incidents.filter((item) => item.status === "Open").length
  const investigatingCount = incidents.filter(
    (item) => item.status === "Investigating",
  ).length
  const resolvedCount = incidents.filter(
    (item) => item.status === "Resolved",
  ).length
  const closedCount = incidents.filter((item) => item.status === "Closed").length

  const activeIncidents = incidents
    .filter((item) => item.status === "Open" || item.status === "Investigating")
    .sort((a, b) => {
      const severityOrder = { Critical: 0, High: 1, Medium: 2, Low: 3 }
      return (
        (severityOrder[a.severity ?? "Low"] ?? 4) -
        (severityOrder[b.severity ?? "Low"] ?? 4)
      )
    })
    .slice(0, PREVIEW_SIZE)

  const recentIncidents = [...incidents]
    .sort((a, b) =>
      (b.updated_at ?? b.created_at ?? "").localeCompare(
        a.updated_at ?? a.created_at ?? "",
      ),
    )
    .slice(0, PREVIEW_SIZE)

  const criticalCount = incidents.filter(
    (item) =>
      item.severity === "Critical" &&
      (item.status === "Open" || item.status === "Investigating"),
  ).length

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome, {currentUser?.full_name || currentUser?.email || "User"}
          </h1>
          <p className="text-muted-foreground">
            Here's an overview of your service incidents.
          </p>
        </div>
        <Link
          to="/incidents"
          className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          View all incidents
        </Link>
      </div>

      {incidentsQuery.isError && (
        <div className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
          Unable to load incidents. Please refresh and try again.
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          title="Open"
          value={openCount}
          icon={CircleDot}
          accent="bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-400"
          loading={loading}
        />
        <StatCard
          title="Investigating"
          value={investigatingCount}
          icon={Activity}
          accent="bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400"
          loading={loading}
        />
        <StatCard
          title="Resolved"
          value={resolvedCount}
          icon={CheckCircle2}
          accent="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
          loading={loading}
        />
        <StatCard
          title="Closed"
          value={closedCount}
          icon={ShieldAlert}
          accent="bg-muted text-muted-foreground"
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertCircle className="size-4 text-destructive" />
              Active incidents
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!loading && !incidentsQuery.isError && criticalCount > 0 && (
              <p className="mb-3 text-sm font-medium text-destructive">
                {criticalCount} critical active {criticalCount === 1 ? "incident" : "incidents"}
              </p>
            )}
            <IncidentList incidents={activeIncidents} loading={loading} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="size-4" />
              Recently updated
            </CardTitle>
          </CardHeader>
          <CardContent>
            <IncidentList incidents={recentIncidents} loading={loading} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4" />
              Incident overview
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Total incidents</span>
                  <span className="font-semibold">{incidents.length}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Active</span>
                  <span className="font-semibold">{openCount + investigatingCount}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Resolved or closed</span>
                  <span className="font-semibold">{resolvedCount + closedCount}</span>
                </div>
                <div className="border-t pt-3">
                  <Link
                    to="/incidents"
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Manage incidents →
                  </Link>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {!loading && !incidentsQuery.isError && incidents.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <CircleDot className="size-8 text-muted-foreground" />
            <h2 className="font-semibold">No incidents yet</h2>
            <p className="text-sm text-muted-foreground">
              Create your first incident to start monitoring service health.
            </p>
            <Link
              to="/incidents"
              className="text-sm font-medium text-primary hover:underline"
            >
              Go to Incidents
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
