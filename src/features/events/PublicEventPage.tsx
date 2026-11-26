import { useState } from 'react'
import { CalendarDays, Globe, Mail, MapPin, Phone, Users } from 'lucide-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { getPublicEvent, registerForPublicEvent } from './events-api'
import { Button } from '../../shared/components/Button'
import { LoadingIndicator, ErrorState } from '../../shared/components/Feedback'

function formatPublicEventDate(value: string): string {
  const parsed = new Date(value.replace(' ', 'T'))
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'short' }).format(parsed)
}

function safeWebsite(value: string): string | null {
  try {
    const url = new URL(value.startsWith('http') ? value : 'https://' + value)
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null
  } catch {
    return null
  }
}

export function PublicEventPage() {
  const { eventId = '' } = useParams()
  const [form, setForm] = useState({ name: '', email: '', phone: '', date_of_birth: '' })
  const [message, setMessage] = useState('')
  const eventQuery = useQuery({ queryKey: ['public-event', eventId], queryFn: () => getPublicEvent(eventId), enabled: Boolean(eventId) })
  const registration = useMutation({
    mutationFn: () => registerForPublicEvent(eventId, form),
    onSuccess: () => setMessage('Your registration has been received. We look forward to seeing you!'),
    onError: (error) => setMessage(error instanceof Error ? error.message : 'Registration could not be completed. Please try again.'),
  })
  const event = eventQuery.data
  const organizationName = event?.organization_name?.trim() || 'The hosting church'
  const website = event?.organization_website ? safeWebsite(event.organization_website) : null

  return (
    <main className="public-event-page">
      {eventQuery.isLoading ? <LoadingIndicator label="Loading event" /> : null}
      {eventQuery.error ? <ErrorState title="Event unavailable" message={eventQuery.error instanceof Error ? eventQuery.error.message : 'This event could not be found.'} /> : null}
      {event ? (
        <article className="public-event-shell">
          <header className="public-event-organization">
            <span className="public-event-organization__mark" aria-hidden="true">{organizationName.charAt(0).toUpperCase()}</span>
            <div>
              <span className="public-event-organization__eyebrow">An event hosted by</span>
              <h2>{organizationName}</h2>
              {event.organization_location ? <p><MapPin size={14} aria-hidden="true" />{event.organization_location}</p> : null}
            </div>
            {website ? <a className="public-event-organization__website" href={website} target="_blank" rel="noreferrer"><Globe size={16} />Visit church</a> : null}
          </header>
          {event.image_url ? <img className="public-event-flyer" src={event.image_url} alt={event.title + ' event flyer'} /> : null}
          <div className="public-event-content">
            <span className="public-event-eyebrow">{event.type || 'Church event'}</span>
            <h1>{event.title}</h1>
            <div className="public-event-meta">
              <span><CalendarDays size={17} aria-hidden="true" />{formatPublicEventDate(event.event_date)}</span>
              {event.location ? <span><MapPin size={17} aria-hidden="true" />{event.location}</span> : null}
              {event.max_attendees ? <span><Users size={17} aria-hidden="true" />Limited to {event.max_attendees} attendees</span> : null}
            </div>
            <section className="public-event-overview">
              <h2>About this event</h2>
              <p className="public-event-description">{event.description || 'Join ' + organizationName + ' for this event. Register below to reserve your place.'}</p>
            </section>
            {(event.organization_contact_email || event.organization_contact_phone) ? (
              <section className="public-event-contact" aria-label={'Contact ' + organizationName}>
                <h2>Connect with {organizationName}</h2>
                {event.organization_contact_email ? <a href={'mailto:' + event.organization_contact_email}><Mail size={16} />{event.organization_contact_email}</a> : null}
                {event.organization_contact_phone ? <a href={'tel:' + event.organization_contact_phone}><Phone size={16} />{event.organization_contact_phone}</a> : null}
              </section>
            ) : null}
            <section className="public-event-register">
              <h2>Register for this event</h2>
              <p>Complete the form below to register your attendance with {organizationName}.</p>
              {message ? <div className={registration.isSuccess ? 'gatherly-notice' : 'gatherly-error'} role="status">{message}</div> : null}
              {registration.isSuccess ? null : (
                <form className="gatherly-form" onSubmit={(e) => { e.preventDefault(); setMessage(''); registration.mutate() }}>
                  <label className="form-control"><span>Full name</span><input className="form-control__input" required maxLength={255} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                  <label className="form-control"><span>Email address</span><input className="form-control__input" type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
                  <label className="form-control"><span>Phone number</span><input className="form-control__input" type="tel" required autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
                  <label className="form-control"><span>Date of birth</span><input className="form-control__input" type="date" required value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} /></label>
                  <Button disabled={registration.isPending} type="submit">{registration.isPending ? 'Submitting…' : 'Complete registration'}</Button>
                </form>
              )}
            </section>
          </div>
          <footer className="public-event-footer">A gathering by {organizationName}</footer>
        </article>
      ) : null}
    </main>
  )
}
