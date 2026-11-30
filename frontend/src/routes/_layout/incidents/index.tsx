import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { FormEvent } from 'react'

import { IncidentsService } from '@/client'

export const Route = createFileRoute('/_layout/incidents/')({
  component: Incidents,
})

function Incidents() {
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [severity, setSeverity] = useState('all')
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [newSeverity, setNewSeverity] = useState('Medium')
  const [affectedServices, setAffectedServices] = useState('')
  const [dueDate, setDueDate] = useState('')

  const incidentsQuery = useQuery({
    queryKey: ['incidents', query, status, severity],
    queryFn: () => IncidentsService.readIncidents({
      limit: 100,
      q: query || undefined,
      status: status === 'all' ? undefined : status as 'Open' | 'Investigating' | 'Resolved' | 'Closed',
      severity: severity === 'all' ? undefined : severity as 'Critical' | 'High' | 'Medium' | 'Low',
    }),
  })

  const createMutation = useMutation({
    mutationFn: () => IncidentsService.createIncident({
      requestBody: {
        title: title.trim(),
        description: description.trim() || null,
        severity: newSeverity as 'Critical' | 'High' | 'Medium' | 'Low',
        affected_services: affectedServices.trim() || null,
        due_date: dueDate || null,
      },
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['incidents'] })
      setTitle('')
      setDescription('')
      setNewSeverity('Medium')
      setAffectedServices('')
      setDueDate('')
      setShowForm(false)
    },
  })

  const incidents = incidentsQuery.data?.data ?? []

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (title.trim()) createMutation.mutate()
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Incidents</h1>
          <p className="text-muted-foreground">Monitor, investigate, and resolve service incidents.</p>
        </div>
        <button type="button" onClick={() => setShowForm(!showForm)}
          className="h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
          {showForm ? 'Cancel' : '+ Create Incident'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="flex flex-col gap-4 rounded-lg border p-5">
          <h2 className="text-lg font-semibold">Create New Incident</h2>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Incident title *
            <input required maxLength={255} value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Payment service unavailable"
              className="h-10 rounded-md border bg-background px-3 font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Description
            <textarea maxLength={2000} rows={4} value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Describe the incident and its impact..."
              className="rounded-md border bg-background p-3 font-normal" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Severity
              <select value={newSeverity} onChange={e => setNewSeverity(e.target.value)}
                className="h-10 rounded-md border bg-background px-3 font-normal">
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Affected services
              <input maxLength={500} value={affectedServices}
                onChange={e => setAffectedServices(e.target.value)}
                placeholder="e.g. API, Payments"
                className="h-10 rounded-md border bg-background px-3 font-normal" />
            </label>
          </div>
          <label className='flex flex-col gap-1 text-sm font-medium'>
            Due date (optional)
            <input type='date' value={dueDate} onChange={e => setDueDate(e.target.value)} className='h-10 rounded-md border bg-background px-3 font-normal' />
          </label>
          {createMutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              Could not create incident. Please try again.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={createMutation.isPending || !title.trim()}
              className="h-10 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-50">
              {createMutation.isPending ? 'Creating...' : 'Create Incident'}
            </button>
            <button type="button" onClick={() => setShowForm(false)}
              className="h-10 rounded-md border px-4 text-sm">Cancel</button>
            <span className="text-xs text-muted-foreground">New incidents start with Open status.</span>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-3">
        <input className="h-10 min-w-52 flex-1 rounded-md border bg-background px-3 text-sm"
          placeholder="Search incidents..." value={query}
          onChange={e => setQuery(e.target.value)} />
        <select className="h-10 rounded-md border bg-background px-3 text-sm"
          value={status} onChange={e => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          <option>Open</option><option>Investigating</option>
          <option>Resolved</option><option>Closed</option>
        </select>
        <select className="h-10 rounded-md border bg-background px-3 text-sm"
          value={severity} onChange={e => setSeverity(e.target.value)}>
          <option value="all">All severities</option>
          <option>Critical</option><option>High</option>
          <option>Medium</option><option>Low</option>
        </select>
      </div>

      {incidentsQuery.isLoading && <p className="text-sm text-muted-foreground">Loading incidents...</p>}
      {incidentsQuery.isError && <p className="text-sm text-destructive">Unable to load incidents. Please refresh and try again.</p>}

      {!incidentsQuery.isLoading && !incidentsQuery.isError && incidents.length === 0 && (
        <div className="rounded-lg border border-dashed p-10 text-center">
          <h2 className="font-semibold">No incidents found</h2>
          <p className="mt-1 text-sm text-muted-foreground">Incidents will appear here when they are reported.</p>
        </div>
      )}

      <div className="grid gap-3">
        {incidents.map(incident => (
          <div key={incident.id} className="rounded-lg border p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold"><Link to="/incidents/$incidentId" params={{ incidentId: incident.id }} className="hover:underline">{incident.title}</Link></h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {incident.description || 'No description provided'}
                </p>
              </div>
              <div className="flex gap-2 text-xs">
                <span className="rounded-full bg-muted px-2.5 py-1">{incident.severity}</span>
                <span className="rounded-full bg-muted px-2.5 py-1">{incident.status}</span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
              <span>Reported by {incident.reporter_email}</span>
              <span>Assigned to {incident.assignee_email || 'Unassigned'}</span>
              <span>{incident.created_at ? new Date(incident.created_at).toLocaleString() : 'Date unavailable'}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
