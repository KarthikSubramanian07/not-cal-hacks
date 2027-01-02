import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import type { AdminApplicationDetail } from '@shared/api'
import {
  DECISION_STATUSES,
  MAX_TOTAL_SCORE,
  STATUS_META,
  type ApplicationStatus,
  type RubricCriterion,
} from '@shared/constants'
import { ApplicationView } from '@/components/admin/application-view'
import { EMPTY_SCORES, Rubric, type Scores } from '@/components/admin/rubric'
import { DocumentTitle } from '@/components/document-title'
import { StatusBadge, TypeBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/surface'
import { api, ApiClientError } from '@/lib/api'
import { useLocalStorage } from '@/lib/hooks'
import { cn, formatDateTime } from '@/lib/utils'

/**
 * One application, in full.
 *
 * This is the deliberate view: reached from the table when someone wants to
 * look at a specific person rather than whatever the queue hands them. It is
 * the only place a decision can be changed alongside the whole text.
 */
export function AdminApplication() {
  const { id } = useParams()
  const [blind, setBlind] = useLocalStorage('nch:blind', true)
  const [application, setApplication] = useState<AdminApplicationDetail | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [scores, setScores] = useState<Scores>(EMPTY_SCORES)
  const [comment, setComment] = useState('')
  const [focused, setFocused] = useState<RubricCriterion>('technical')
  const [saving, setSaving] = useState(false)
  const [deciding, setDeciding] = useState(false)

  // Guards against an out-of-order response overwriting a newer one.
  const requestId = useRef(0)

  const load = useCallback(async () => {
    if (!id) return
    const request = ++requestId.current
    try {
      const res = await api.get<{ application: AdminApplicationDetail }>(
        `/admin/applications/${id}?blind=${blind ? '1' : '0'}`,
      )
      if (request !== requestId.current) return
      setApplication(res.application)
      setProblem(null)
    } catch (error) {
      if (request !== requestId.current) return
      const missing = error instanceof ApiClientError && error.status === 404
      const message = missing ? 'No such application' : 'Could not load that application'
      setProblem(message)
      if (missing) setApplication(null)
      else toast.error(`${message}. Try again.`)
    }
  }, [id, blind])

  // Blind may be toggled while a review or decision is being saved, and the
  // reload that follows has to ask for what the toggle says by then.
  const latestLoad = useRef(load)
  useEffect(() => {
    latestLoad.current = load
    void load()
  }, [load])

  // Seeded once per application, as in the review queue, so a refetch keeps
  // scores and notes that have not been saved yet.
  useEffect(() => {
    const review = application?.myReview
    setScores(
      review
        ? { technical: review.technical, passion: review.passion, fit: review.fit }
        : EMPTY_SCORES,
    )
    setComment(review?.comment ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [application?.id])

  const saveReview = async () => {
    if (!application) return
    setSaving(true)
    try {
      await api.post('/admin/reviews', {
        applicationId: application.id,
        technical: scores.technical,
        passion: scores.passion,
        fit: scores.fit,
        comment: comment.trim() || undefined,
      })
      toast.success('Review saved.')
      await latestLoad.current()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Could not save that review.')
    } finally {
      setSaving(false)
    }
  }

  const decide = async (status: ApplicationStatus) => {
    if (!application) return
    setDeciding(true)
    try {
      await api.patch(`/admin/applications/${application.id}/status`, { status })
      toast.success(`Marked ${STATUS_META[status].label.toLowerCase()}.`)
      await latestLoad.current()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Could not save that decision.')
    } finally {
      setDeciding(false)
    }
  }

  // A failed refresh leaves what is already on screen.
  if (problem && application === null) {
    return (
      <div className="px-5 py-16 text-center sm:px-8">
        <DocumentTitle title={`${problem} — not-cal-hacks`} />
        <h1 className="text-2xl">{problem}</h1>
        <Button asChild className="mt-6">
          <Link to="/admin">Back to applications</Link>
        </Button>
      </div>
    )
  }

  // What is on screen may still be the answer from before the toggle.
  const withheld = application !== null && blind && !application.blinded

  return (
    <div className="px-5 py-10 sm:px-8">
      <DocumentTitle title="Application detail — not-cal-hacks" />
      <Link
        to="/admin"
        className="text-fg-muted hover:text-fg inline-flex items-center gap-2 text-[13px] transition-colors"
      >
        <ArrowLeft className="size-4" aria-hidden />
        All applications
      </Link>

      {application === null ? (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl tracking-[-0.035em]">
                {(withheld ? null : application.applicantName) ?? `Applicant #${application.alias}`}
              </h1>
              <TypeBadge type={application.type} />
              <StatusBadge status={application.status} size="sm" />
            </div>

            <button
              type="button"
              onClick={() => setBlind(!blind)}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3.5 py-2 font-mono text-[11px] tracking-[0.08em] uppercase transition-colors',
                blind
                  ? 'border-status-accepted/40 text-status-accepted'
                  : 'border-line-strong text-fg-muted hover:text-fg',
              )}
            >
              {blind ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              {blind ? 'Blind on' : 'Identity shown'}
            </button>
          </div>

          {application.applicantEmail && !withheld ? (
            <p className="text-fg-dim mt-1 font-mono text-[12px]">{application.applicantEmail}</p>
          ) : null}

          <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
            {withheld ? (
              <Skeleton className="h-96" />
            ) : (
              <ApplicationView application={application} />
            )}

            <div className="space-y-6 lg:sticky lg:top-6">
              {application.status !== 'draft' ? (
                <div className="panel p-6">
                  <h2 className="text-[15px] font-medium">
                    {application.myReview ? 'Your review' : 'Score this application'}
                  </h2>
                  <div className="mt-5">
                    <Rubric
                      scores={scores}
                      onChange={setScores}
                      focused={focused}
                      onFocusChange={setFocused}
                      disabled={saving}
                    />
                  </div>
                  <Textarea
                    className="mt-5 min-h-24"
                    maxLength={1000}
                    placeholder="Optional comment for the other reviewers"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                  <Button
                    className="mt-4 w-full"
                    loading={saving}
                    onClick={() => void saveReview()}
                  >
                    {application.myReview ? 'Update review' : 'Save review'}
                  </Button>
                </div>
              ) : null}

              {application.status !== 'draft' ? (
                <div className="panel p-6">
                  <h2 className="text-[15px] font-medium">Decision</h2>
                  <p className="text-fg-dim mt-1 text-[12px]">
                    Reversible. A waitlist that cannot be promoted is not a waitlist.
                  </p>
                  <div className="mt-4 grid gap-2">
                    {DECISION_STATUSES.map((decision) => (
                      <button
                        key={decision}
                        type="button"
                        disabled={deciding || application.status === decision}
                        onClick={() => void decide(decision)}
                        className={cn(
                          'rounded-xl border px-4 py-2.5 text-left text-[14px] transition-colors',
                          application.status === decision
                            ? 'border-line-strong text-fg bg-white/[0.07]'
                            : 'border-line text-fg-muted hover:border-line-strong hover:text-fg',
                        )}
                      >
                        {STATUS_META[decision].label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {application.reviews.length > 0 ? (
                <div className="panel p-6">
                  <p className="telemetry mb-4">
                    {application.reviews.length} review
                    {application.reviews.length === 1 ? '' : 's'}
                  </p>
                  <ul className="space-y-4">
                    {application.reviews.map((review) => (
                      <li
                        key={review.id}
                        className="border-line/60 border-b pb-4 last:border-0 last:pb-0"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-fg text-[14px]">{review.reviewerName}</span>
                          <span className="text-fg font-mono text-[14px] tabular-nums">
                            {review.total}/{MAX_TOTAL_SCORE}
                          </span>
                        </div>
                        <p className="text-fg-dim mt-1 font-mono text-[11px]">
                          T {review.technical} &middot; P {review.passion} &middot; F {review.fit}
                          {' · '}
                          {formatDateTime(review.createdAt)}
                        </p>
                        {review.comment ? (
                          <p className="text-fg-muted mt-2 text-[13px] leading-relaxed text-pretty">
                            {review.comment}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
