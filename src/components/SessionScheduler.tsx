import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Session } from '../types/attendance';

interface SessionSchedulerProps {
  sessions: Session[];
  activeSessionId: string;
  onSelectSession: (sessionId: string) => void;
  onSaveSession: (session: Session, isNew: boolean) => void;
  onRequestDeleteSession: (session: Session) => void;
}

export function SessionScheduler({
  sessions,
  activeSessionId,
  onSelectSession,
  onSaveSession,
  onRequestDeleteSession,
}: SessionSchedulerProps) {
  const [editing, setEditing] = useState<Session | null>(null);
  const [isNew, setIsNew] = useState(false);

  const openNew = () => {
    setIsNew(true);
    setEditing({
      id: `SES-${Date.now().toString().slice(-5)}`,
      name: '',
      date: new Date().toISOString().slice(0, 10),
      startTime: '09:00',
      gracePeriodMinutes: 10,
      location: 'Main Conference Room',
      isActive: false,
    });
  };

  const openEdit = (session: Session) => {
    setIsNew(false);
    setEditing({ ...session });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    onSaveSession(
      {
        ...editing,
        name: editing.name.trim(),
        location: editing.location.trim() || 'Main Hall',
        gracePeriodMinutes: Math.max(0, Number(editing.gracePeriodMinutes) || 0),
      },
      isNew
    );
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Session & Event Scheduler</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure attendance windows, start times, and late grace periods per session
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          New Session
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {sessions.map((session) => {
          const isActive = session.id === activeSessionId;

          return (
            <div
              key={session.id}
              className={`bg-white rounded-xl p-5 border flex flex-col justify-between gap-4 transition-colors ${
                isActive ? 'border-blue-700 ring-1 ring-blue-700' : 'border-slate-200'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-slate-500">{session.id}</div>
                    <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                      {session.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(session)}
                      aria-label={`Edit ${session.name}`}
                      className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {sessions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRequestDeleteSession(session)}
                        aria-label={`Delete ${session.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <span className="font-mono tabular-nums">{session.date}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <span className="font-mono tabular-nums">
                      Starts {session.startTime} · {session.gracePeriodMinutes}m grace period
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>{session.location}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100">
                {isActive ? (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Active Dashboard & Kiosk Session
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectSession(session.id)}
                    className="w-full py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                  >
                    Switch to This Session
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                {isNew ? 'Schedule New Session' : 'Edit Session'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Session Name
                </label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="e.g., Weekly Operations Standup"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={editing.date}
                    onChange={(e) => setEditing({ ...editing, date: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    required
                    value={editing.startTime}
                    onChange={(e) => setEditing({ ...editing, startTime: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Late Grace Period (min)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    required
                    value={editing.gracePeriodMinutes}
                    onChange={(e) =>
                      setEditing({ ...editing, gracePeriodMinutes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
                  <input
                    type="text"
                    required
                    value={editing.location}
                    onChange={(e) => setEditing({ ...editing, location: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                >
                  {isNew ? 'Create Session' : 'Save Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
