import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'

import { IncidentsService, UsersService } from '@/client'
import type { IncidentSeverity, IncidentUpdate } from '@/client'

export const Route = createFileRoute('/_layout/incidents/$incidentId')({
  component: IncidentDetail,
})

function IncidentDetail() {
  const { incidentId } = Route.useParams()
  const queryClient = useQueryClient()

  const [comment, setComment] = useState('')
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState<IncidentSeverity>('Medium')
  const [affectedServices, setAffectedServices] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [investigationNotes, setInvestigationNotes] = useState('')
  const [resolutionNotes, setResolutionNotes] = useState('')

  const incidentQuery = useQuery({
    queryKey: ['incidents', incidentId],
    queryFn: () => IncidentsService.readIncident({ id: incidentId }),
  })

  const commentsQuery = useQuery({
    queryKey: ['incident-comments', incidentId],
    queryFn: () => IncidentsService.readIncidentComments({ id: incidentId }),
  })

  const activityQuery = useQuery({
    queryKey: ['incident-activity', incidentId],
    queryFn: () => IncidentsService.readIncidentActivity({ id: incidentId }),
  })

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => UsersService.readUsers({ limit: 100 }),
    enabled: incidentQuery.data?.can_edit === true,
  })

  const incident = incidentQuery.data

  useEffect(() => {
    if (!incident) return
    setTitle(incident.title)
    setDescription(incident.description || '')
    setSeverity(incident.severity || 'Medium')
    setAffectedServices(incident.affected_services || '')
    setDueDate(incident.due_date || '')
    setAssigneeId(incident.assignee_id || '')
    setInvestigationNotes(incident.investigation_notes || '')
    setResolutionNotes(incident.resolution_notes || '')
  }, [incident])

  const updateMutation = useMutation({
    mutationFn: (data: IncidentUpdate) =>
      IncidentsService.updateIncident({
        id: incidentId,
        requestBody: data,
      }),
    onSuccess: async () => {
      setEditing(false)
      await queryClient.invalidateQueries({ queryKey: ['incidents', incidentId] })
      await queryClient.invalidateQueries({ queryKey: ['incidents'] })
      await queryClient.invalidateQueries({ queryKey: ['incident-activity', incidentId] })
    },
  })

  const statusMutation = useMutation({
    mutationFn: (status: 'Open' | 'Investigating' | 'Resolved' | 'Closed') =>
      IncidentsService.updateIncident({
        id: incidentId,
        requestBody: { status },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['incidents', incidentId] })
      await queryClient.invalidateQueries({ queryKey: ['incidents'] })
      await queryClient.invalidateQueries({ queryKey: ['incident-activity', incidentId] })
    },
  })

  const commentMutation = useMutation({
    mutationFn: (content: string) =>
      IncidentsService.createIncidentComment({
        id: incidentId,
        requestBody: { content },
      }),
    onSuccess: async () => {
      setComment('')
      await queryClient.invalidateQueries({
        queryKey: ['incident-comments', incidentId],
      })
      await queryClient.invalidateQueries({
        queryKey: ['incident-activity', incidentId],
      })
    },
  })

  function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const data: IncidentUpdate = {
      title: title.trim(),
      description: description.trim() || null,
      severity,
      affected_services: affectedServices.trim() || null,
      due_date: dueDate || null,
      assignee_id: assigneeId || null,
      investigation_notes: investigationNotes.trim() || null,
      resolution_notes: resolutionNotes.trim() || null,
    }

    updateMutation.mutate(data)
  }

  function handleComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (comment.trim()) commentMutation.mutate(comment.trim())
  }

  if (incidentQuery.isLoading) {
    return <p className="p-4">Loading incident details...</p>
  }

  if (incidentQuery.isError || !incident) {
    return (
      <div className="flex flex-col gap-4">
        <Link to="/incidents" className="text-sm text-muted-foreground hover:underline">
          ← Back to incidents
        </Link>
        <p className="text-destructive">Unable to load this incident.</p>
      </div>
    )
  }

  const comments = commentsQuery.data?.data ?? []
  const activities = activityQuery.data?.data ?? []
  const users = (usersQuery.data?.data ?? []).filter(user => user.is_active !== false)

  return (
    <div className="flex flex-col gap-6">
      <Link to="/incidents" className="text-sm text-muted-foreground hover:underline">
        ← Back to incidents
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{incident.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Reported by {incident.reporter_email}
            {incident.created_at &&
              ` on ${new Date(incident.created_at).toLocaleString()}`}
          </p>
        </div>

        {incident.can_edit && !editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="h-10 rounded-md border px-4 text-sm font-medium hover:bg-muted"
          >
            Edit Incident
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={handleUpdate} className="flex flex-col gap-4 rounded-lg border p-4">
          <h2 className="text-lg font-semibold">Edit Incident</h2>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Title
            <input
              required
              maxLength={255}
              value={title}
              onChange={event => setTitle(event.target.value)}
              className="h-10 rounded-md border bg-background px-3 font-normal"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Description
            <textarea
              rows={4}
              maxLength={2000}
              value={description}
              onChange={event => setDescription(event.target.value)}
              className="rounded-md border bg-background p-3 font-normal"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Severity
            <select
              value={severity}
              onChange={event => setSeverity(event.target.value as IncidentSeverity)}
              className="h-10 rounded-md border bg-background px-3 font-normal"
            >
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Affected services
            <input
              maxLength={500}
              value={affectedServices}
              onChange={event => setAffectedServices(event.target.value)}
              placeholder="e.g. API, Database, Authentication"
              className="h-10 rounded-md border bg-background px-3 font-normal"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Due date
            <input type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} className="h-10 rounded-md border bg-background px-3 font-normal" />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Assign to
            <select
              value={assigneeId}
              onChange={event => setAssigneeId(event.target.value)}
              className="h-10 rounded-md border bg-background px-3 font-normal"
            >
              <option value="">Unassigned</option>
              {users.map(user => (
                <option key={user.id} value={user.id}>
                  {user.full_name || user.email} ({user.email})
                </option>
              ))}
            </select>
            {usersQuery.isError && (
              <span className="text-xs text-destructive">Could not load users.</span>
            )}
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Investigation notes
            <textarea
              rows={4}
              value={investigationNotes}
              onChange={event => setInvestigationNotes(event.target.value)}
              className="rounded-md border bg-background p-3 font-normal"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Resolution notes
            <textarea
              rows={4}
              value={resolutionNotes}
              onChange={event => setResolutionNotes(event.target.value)}
              className="rounded-md border bg-background p-3 font-normal"
            />
          </label>

          {updateMutation.isError && (
            <p className="text-sm text-destructive">
              Could not update the incident. Check your permissions and try again.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={updateMutation.isPending || !title.trim()}
              className="h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={updateMutation.isPending}
              className="h-10 rounded-md border px-4 text-sm font-medium"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <section className="rounded-lg border p-4">
            <h2 className="mb-2 font-semibold">Description</h2>
            <p className="whitespace-pre-wrap text-sm">
              {incident.description || 'No description provided.'}
            </p>
          </section>

          <section className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
            <div>
              <p className="text-sm font-medium">Severity</p>
              <p className="mt-1 text-sm">{incident.severity || 'Medium'}</p>
            </div>

            <div>
              <p className="text-sm font-medium">Status</p>
              {incident.can_update_status ? (
                <select
                  value={incident.status || 'Open'}
                  disabled={statusMutation.isPending}
                  onChange={event =>
                    statusMutation.mutate(
                      event.target.value as 'Open' | 'Investigating' | 'Resolved' | 'Closed'
                    )
                  }
                  className="mt-1 h-10 rounded-md border bg-background px-3 text-sm"
                >
                  <option value="Open">Open</option>
                  <option value="Investigating">Investigating</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Closed">Closed</option>
                </select>
              ) : (
                <p className="mt-1 text-sm">{incident.status || 'Open'}</p>
              )}
              {statusMutation.isError && (
                <p className="mt-1 text-xs text-destructive">Could not update status.</p>
              )}
            </div>

            <div>
              <p className="text-sm font-medium">Affected services</p>
              <p className="mt-1 text-sm">{incident.affected_services || 'Not specified'}</p>
            </div>

            <div>
              <p className="text-sm font-medium">Due date</p>
              <p className="mt-1 text-sm">{incident.due_date ? new Date(incident.due_date + 'T00:00:00').toLocaleDateString() : 'Not set'}</p>
            </div>

            <div>
              <p className="text-sm font-medium">Assigned to</p>
              <p className="mt-1 text-sm">{incident.assignee_email || 'Unassigned'}</p>
            </div>

            <div>
              <p className="text-sm font-medium">Last updated</p>
              <p className="mt-1 text-sm">
                {incident.updated_at
                  ? new Date(incident.updated_at).toLocaleString()
                  : 'Not available'}
              </p>
            </div>

            <div>
              <p className="text-sm font-medium">Resolved at</p>
              <p className="mt-1 text-sm">
                {incident.resolved_at
                  ? new Date(incident.resolved_at).toLocaleString()
                  : 'Not resolved'}
              </p>
            </div>
          </section>

          <section className="flex flex-col gap-2 rounded-lg border p-4">
            <h2 className="font-semibold">Investigation notes</h2>
            <p className="whitespace-pre-wrap text-sm">
              {incident.investigation_notes || 'No investigation notes yet.'}
            </p>
          </section>

          <section className="flex flex-col gap-2 rounded-lg border p-4">
            <h2 className="font-semibold">Resolution notes</h2>
            <p className="whitespace-pre-wrap text-sm">
              {incident.resolution_notes || 'No resolution notes yet.'}
            </p>
          </section>
        </>
      )}

      <section className="flex flex-col gap-4 rounded-lg border p-4">
        <h2 className="font-semibold">Comments ({comments.length})</h2>

        <form onSubmit={handleComment} className="flex flex-col gap-2">
          <textarea
            rows={3}
            maxLength={2000}
            required
            value={comment}
            onChange={event => setComment(event.target.value)}
            placeholder="Write a comment..."
            className="rounded-md border bg-background p-3 text-sm"
          />
          <button
            type="submit"
            disabled={commentMutation.isPending || !comment.trim()}
            className="h-10 self-start rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {commentMutation.isPending ? 'Posting...' : 'Add Comment'}
          </button>
          {commentMutation.isError && (
            <p className="text-sm text-destructive">Could not post comment.</p>
          )}
        </form>

        {commentsQuery.isError && (
          <p className="text-sm text-destructive">Could not load comments.</p>
        )}

        {comments.map(item => (
          <div key={item.id} className="border-t pt-3">
            <p className="text-xs text-muted-foreground">
              {item.author_email}
              {item.created_at && ` · ${new Date(item.created_at).toLocaleString()}`}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{item.content}</p>
          </div>
        ))}

        {!commentsQuery.isLoading && comments.length === 0 && (
          <p className="text-sm text-muted-foreground">No comments yet.</p>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-lg border p-4">
        <h2 className="font-semibold">Activity history</h2>

        {activityQuery.isError && (
          <p className="text-sm text-destructive">Could not load activity.</p>
        )}

        {activities.map(item => (
          <div key={item.id} className="border-l-2 pl-3">
            <p className="text-sm font-medium">{item.action}</p>
            {item.detail && <p className="text-sm">{item.detail}</p>}
            <p className="text-xs text-muted-foreground">
              {item.actor_email}
              {item.created_at && ` · ${new Date(item.created_at).toLocaleString()}`}
            </p>
          </div>
        ))}

        {!activityQuery.isLoading && activities.length === 0 && (
          <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
        )}
      </section>
    </div>
  )
}
