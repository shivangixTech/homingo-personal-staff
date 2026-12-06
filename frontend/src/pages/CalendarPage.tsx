import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, MapPin, Users, AlertTriangle, Sparkles, Plus, CalendarCheck } from 'lucide-react';
import { apiService } from '../services/api';
import type { CalendarEvent } from '../types';
import { DEMO_TODAY } from '../data/mockData';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Card } from '../components/common/Card';
import { Modal } from '../components/common/Modal';
import { useToast } from '../context/ToastContext';
import { formatDate, formatTime } from '../utils/formatters';

const inputClass =
  'w-full rounded-xl border px-3 py-2 text-xs text-slate-900 dark:text-white bg-slate-50 border-slate-300 dark:bg-slate-950 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500';

/** Calendar day (YYYY-MM-DD) of an ISO timestamp, in India time. */
function istDay(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(iso));
}

export const CalendarPage: React.FC = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    date: DEMO_TODAY,
    time: '15:00',
    durationMinutes: 30,
    notes: '',
  });

  const loadEvents = useCallback(async () => {
    try {
      setEvents(await apiService.getCalendarEvents());
    } catch (err) {
      console.error('Failed to load calendar events', err);
      toast({ title: 'Could not load the calendar', type: 'critical' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    // Load after the effect returns (async), so no setState runs during the effect itself.
    void Promise.resolve().then(loadEvents);
  }, [loadEvents]);

  const byDay = useMemo(() => {
    const groups = new Map<string, CalendarEvent[]>();
    [...events]
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .forEach((evt) => {
        const day = istDay(evt.startTime);
        groups.set(day, [...(groups.get(day) ?? []), evt]);
      });
    return [...groups.entries()];
  }, [events]);

  const clashes = events.filter((e) => e.conflict);

  // Booking never happens here: the event is queued as a pending approval.
  const handleRequestEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setIsSubmitting(true);
    try {
      const approval = await apiService.requestCalendarEvent({ ...form, title: form.title.trim() });
      setIsModalOpen(false);
      setForm((f) => ({ ...f, title: '', notes: '' }));
      toast({
        title: `Event queued for approval — ${approval.id}`,
        description: approval.aiReasoning,
        type: approval.urgency === 'high' ? 'warning' : 'info',
      });
      navigate('/approvals');
    } catch (err) {
      console.error('Failed to queue event', err);
      toast({
        title: 'Could not queue the event',
        description: err instanceof Error ? err.message : undefined,
        type: 'critical',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-xs text-slate-400">Loading calendar…</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Calendar</h2>
            <Badge variant="indigo" size="sm">
              Today: {formatDate(DEMO_TODAY)}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Meetings, deliveries and calls. New appointments are booked only after your approval.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setIsModalOpen(true)} leftIcon={<Plus className="w-3.5 h-3.5" />}>
          Add appointment
        </Button>
      </div>

      {/* Clash banner */}
      <div
        role="status"
        className={`rounded-2xl border p-4 ${
          clashes.length
            ? 'border-rose-300 bg-rose-50/60 dark:border-rose-500/40 dark:bg-rose-950/20'
            : 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-950/20'
        }`}
      >
        <div className="flex items-start gap-3">
          {clashes.length ? (
            <AlertTriangle className="w-4 h-4 text-rose-600 mt-0.5" />
          ) : (
            <CalendarCheck className="w-4 h-4 text-emerald-600 mt-0.5" />
          )}
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              {clashes.length ? `${clashes.length} events overlap` : 'No clashes'}
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
              {clashes.length
                ? `Check: ${clashes.map((c) => c.title).join(', ')}.`
                : `${events.length} event${events.length === 1 ? '' : 's'} planned, none overlap.`}
            </p>
          </div>
        </div>
      </div>

      {/* Timeline grouped by day */}
      {byDay.length === 0 && (
        <div className="text-center py-16 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400 text-xs">
          Nothing is planned.
        </div>
      )}
      {byDay.map(([day, dayEvents]) => (
        <section key={day} className="space-y-3" aria-label={`Events on ${formatDate(day)}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {day === DEMO_TODAY ? 'Today · ' : ''}
              {formatDate(day)}
            </h3>
            <span className="text-xs text-slate-400 font-mono">{dayEvents.length} events</span>
          </div>
          {dayEvents.map((evt) => (
            <Card
              key={evt.id}
              className={`p-4 sm:p-5 ${
                evt.conflict ? 'border-rose-400 bg-rose-50/40 dark:bg-rose-950/20 dark:border-rose-500/40' : ''
              }`}
            >
              <div className="flex items-start gap-4">
                <div className="flex flex-col items-center justify-center p-3 rounded-xl border shrink-0 w-24 text-center bg-slate-50 border-slate-200 text-slate-800 dark:bg-slate-950 dark:border-slate-800 dark:text-white">
                  <Clock className="w-4 h-4 text-indigo-500 mb-1" />
                  <span className="text-xs font-mono font-bold leading-tight">{formatTime(evt.startTime)}</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                    to {formatTime(evt.endTime)}
                  </span>
                </div>
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">{evt.title}</h4>
                    <Badge variant="neutral" size="sm">
                      {evt.category}
                    </Badge>
                    {evt.conflict && (
                      <Badge variant="critical" size="sm">
                        clash
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                    {evt.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {evt.location}
                      </span>
                    )}
                    {evt.attendees.length > 0 && (
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        {evt.attendees.map((a) => a.name).join(', ')}
                      </span>
                    )}
                  </div>
                  {evt.prepNotes && (
                    <div className="mt-2 p-2.5 rounded-xl border text-xs leading-relaxed flex items-start gap-2 bg-slate-50 border-slate-200 text-slate-700 dark:bg-slate-950/80 dark:border-slate-800 dark:text-slate-300">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                      <span>{evt.prepNotes}</span>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </section>
      ))}

      {/* New appointment */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add appointment"
        description="Homingo checks for clashes and queues the booking for your approval. Nothing is booked yet."
      >
        <form onSubmit={handleRequestEvent} className="space-y-4">
          <div>
            <label htmlFor="evt-title" className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Title
            </label>
            <input
              id="evt-title"
              type="text"
              required
              maxLength={120}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Call with the bank"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="evt-date" className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Date
              </label>
              <input id="evt-date" type="date" required value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="evt-time" className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Time
              </label>
              <input id="evt-time" type="time" required value={form.time}
                onChange={(e) => setForm({ ...form, time: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="evt-duration" className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Minutes
              </label>
              <select id="evt-duration" value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })} className={inputClass}>
                {[15, 30, 45, 60, 90, 120].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="evt-notes" className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Notes (optional)
            </label>
            <textarea id="evt-notes" rows={2} maxLength={500} value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={`${inputClass} resize-none`} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
              Queue for approval
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
