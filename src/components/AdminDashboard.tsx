import { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  FileSpreadsheet,
  MessageSquarePlus,
  RotateCcw,
  Search,
  ShieldCheck,
  UserX,
  X,
} from 'lucide-react';
import type {
  ActivityEvent,
  AttendanceRecord,
  AttendanceStatus,
  Member,
  Session,
} from '../types/attendance';
import { MemberAvatar } from './MemberAvatar';

interface AdminDashboardProps {
  activeSession: Session;
  members: Member[];
  recordsByKey: Record<string, AttendanceRecord>;
  activityEvents: ActivityEvent[];
  onUpdateStatus: (memberId: string, status: AttendanceStatus) => void;
  onUpdateNote: (memberId: string, notes: string) => void;
  onBulkUpdateStatus: (memberIds: string[], status: AttendanceStatus) => void;
  onRequestResetRecords: (memberIds?: string[]) => void;
  onOpenSheetsPanel: () => void;
  onDownloadCsv: () => void;
}

const STATUS_CONFIG: Record<
  AttendanceStatus,
  {
    label: string;
    activeClass: string;
    textClass: string;
    icon: typeof Check;
  }
> = {
  present: {
    label: 'Present',
    activeClass: 'bg-emerald-600 text-white border-emerald-600',
    textClass: 'text-emerald-700',
    icon: Check,
  },
  late: {
    label: 'Late',
    activeClass: 'bg-amber-600 text-white border-amber-600',
    textClass: 'text-amber-700',
    icon: Clock,
  },
  excused: {
    label: 'Excused',
    activeClass: 'bg-sky-600 text-white border-sky-600',
    textClass: 'text-sky-700',
    icon: ShieldCheck,
  },
  absent: {
    label: 'Absent',
    activeClass: 'bg-red-600 text-white border-red-600',
    textClass: 'text-red-700',
    icon: UserX,
  },
};

const METHOD_LABELS: Record<string, string> = {
  kiosk_qr: 'QR Scan',
  kiosk_pin: 'PIN Keypad',
  kiosk_search: 'Kiosk Search',
  admin_manual: 'Admin Edit',
  admin_bulk: 'Bulk Update',
  system_default: 'Unrecorded',
};

export function AdminDashboard({
  activeSession,
  members,
  recordsByKey,
  activityEvents,
  onUpdateStatus,
  onUpdateNote,
  onBulkUpdateStatus,
  onRequestResetRecords,
  onOpenSheetsPanel,
  onDownloadCsv,
}: AdminDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | AttendanceStatus>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingNoteMember, setEditingNoteMember] = useState<Member | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const departments = useMemo(() => {
    const set = new Set(members.map((m) => m.department));
    return ['All', ...Array.from(set).sort()];
  }, [members]);

  const metrics = useMemo(() => {
    let present = 0;
    let late = 0;
    let excused = 0;
    let absent = 0;

    members.forEach((m) => {
      const rec = recordsByKey[`${activeSession.id}::${m.id}`];
      const status = rec?.status || 'absent';
      if (status === 'present') present++;
      else if (status === 'late') late++;
      else if (status === 'excused') excused++;
      else absent++;
    });

    const total = members.length;
    const attended = present + late;
    const turnoutRate = total > 0 ? Math.round((attended / total) * 100) : 0;
    const punctualityRate = attended > 0 ? Math.round((present / attended) * 100) : 0;

    return { total, present, late, excused, absent, turnoutRate, punctualityRate };
  }, [members, recordsByKey, activeSession.id]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      const rec = recordsByKey[`${activeSession.id}::${m.id}`];
      const status: AttendanceStatus = rec?.status || 'absent';

      if (departmentFilter !== 'All' && m.department !== departmentFilter) return false;
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (q) {
        const hay = `${m.name} ${m.email} ${m.id} ${m.department}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [members, recordsByKey, activeSession.id, departmentFilter, statusFilter, searchQuery]);

  const sessionEvents = useMemo(() => {
    return activityEvents.filter((e) => e.sessionId === activeSession.id).slice(0, 25);
  }, [activityEvents, activeSession.id]);

  const allFilteredSelected =
    filteredMembers.length > 0 && filteredMembers.every((m) => selectedIds.includes(m.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredMembers.map((m) => m.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filteredMembers.map((m) => m.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleSelectOne = (memberId: string) => {
    setSelectedIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const openNoteModal = (member: Member) => {
    const rec = recordsByKey[`${activeSession.id}::${member.id}`];
    setEditingNoteMember(member);
    setNoteDraft(rec?.notes || '');
  };

  const saveNote = () => {
    if (editingNoteMember) {
      onUpdateNote(editingNoteMember.id, noteDraft.trim());
      setEditingNoteMember(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Metric KPI Strip */}
      <section aria-label="Live attendance summary" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Total Roster</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.total}
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {activeSession.name}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-emerald-700">Present (On-Time)</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.present}
          </div>
          <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${metrics.total ? (metrics.present / metrics.total) * 100 : 0}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-amber-700">Late (Past Grace)</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.late}
          </div>
          <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-500 transition-all duration-300"
              style={{ width: `${metrics.total ? (metrics.late / metrics.total) * 100 : 0}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-sky-700">Excused Leave</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.excused}
          </div>
          <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-sky-600 transition-all duration-300"
              style={{ width: `${metrics.total ? (metrics.excused / metrics.total) * 100 : 0}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-red-700">Absent</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.absent}
          </div>
          <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-red-600 transition-all duration-300"
              style={{ width: `${metrics.total ? (metrics.absent / metrics.total) * 100 : 0}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-blue-700">Turnout Rate</span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {metrics.punctualityRate}% on-time
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.turnoutRate}%
          </div>
          <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 transition-all duration-300"
              style={{ width: `${metrics.turnoutRate}%` }}
            />
          </div>
        </div>
      </section>

      {/* Main Content Split: Attendance Table + Live Activity Stream */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Interactive Attendance Table */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Attendance Roster</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeSession.date} · Starts {activeSession.startTime} · {activeSession.gracePeriodMinutes}m grace · {activeSession.location}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onDownloadCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={onOpenSheetsPanel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  Sheets Export
                </button>
                <button
                  type="button"
                  onClick={() => onRequestResetRecords()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Session
                </button>
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-1 items-center gap-2.5">
                <div className="relative flex-1 max-w-xs">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, email, or ID..."
                    aria-label="Search roster"
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  aria-label="Filter by department"
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                >
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept === 'All' ? 'All Departments' : dept}
                    </option>
                  ))}
                </select>
              </div>

              {/* Segmented Status Filter */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                {(['all', 'present', 'late', 'excused', 'absent'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 capitalize ${
                      statusFilter === st
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Bulk Selection Bar */}
            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-900 text-white rounded-lg">
                <span className="text-xs font-medium font-mono tabular-nums">
                  {selectedIds.length} {selectedIds.length === 1 ? 'member' : 'members'} selected
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['present', 'late', 'excused', 'absent'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => {
                        onBulkUpdateStatus(selectedIds, status);
                        setSelectedIds([]);
                      }}
                      className="px-2.5 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 rounded-md transition-colors capitalize whitespace-nowrap shrink-0"
                    >
                      Mark {status}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      onRequestResetRecords(selectedIds);
                      setSelectedIds([]);
                    }}
                    className="px-2.5 py-1 text-xs font-medium bg-red-600 hover:bg-red-700 rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    Reset Selected
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="px-2 py-1 text-xs text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all visible members"
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                    />
                  </th>
                  <th className="py-2.5 px-3">Member</th>
                  <th className="py-2.5 px-3">Check-In</th>
                  <th className="py-2.5 px-3">Status Controls</th>
                  <th className="py-2.5 pl-3 pr-4 text-right">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 px-4 text-center text-sm text-slate-500">
                      No members match your current search or filters.
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((member) => {
                    const rec = recordsByKey[`${activeSession.id}::${member.id}`];
                    const status: AttendanceStatus = rec?.status || 'absent';
                    const isChecked = selectedIds.includes(member.id);

                    return (
                      <tr
                        key={member.id}
                        className={`transition-colors hover:bg-slate-50/90 ${
                          isChecked ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2 align-middle">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectOne(member.id)}
                            aria-label={`Select ${member.name}`}
                            className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                          />
                        </td>
                        <td className="py-2.5 px-3 align-middle">
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size="sm" />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">
                                {member.name}
                              </div>
                              <div className="text-xs text-slate-500 truncate">
                                <span className="font-mono">{member.id}</span>
                                <span aria-hidden="true"> · </span>
                                <span>{member.department}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                          <div className="text-xs font-mono tabular-nums text-slate-900">
                            {rec?.checkInTime || '--:--:--'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {METHOD_LABELS[rec?.method || 'system_default']}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-middle">
                          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                            {(['present', 'late', 'excused', 'absent'] as const).map((opt) => {
                              const cfg = STATUS_CONFIG[opt];
                              const Icon = cfg.icon;
                              const isActive = status === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => onUpdateStatus(member.id, opt)}
                                  className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                                    isActive
                                      ? cfg.activeClass
                                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                                  }`}
                                >
                                  <Icon className="h-3 w-3" />
                                  <span>{cfg.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-2.5 pl-3 pr-4 align-middle text-right">
                          <button
                            type="button"
                            onClick={() => openNoteModal(member)}
                            title={rec?.notes || 'Add administrative note'}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                              rec?.notes
                                ? 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                            <span>{rec?.notes ? 'Edit Note' : 'Note'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Live Activity Stream */}
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Live Activity Stream</h2>
              <p className="text-xs text-slate-500 mt-0.5">Recent check-ins & status changes</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {sessionEvents.length} events
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            {sessionEvents.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No check-ins or edits recorded for this session yet.
              </div>
            ) : (
              sessionEvents.map((event) => {
                const cfg = STATUS_CONFIG[event.status];
                return (
                  <div key={event.id} className="p-3.5 flex items-start gap-3">
                    <MemberAvatar name={event.memberName} avatarUrl={event.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {event.memberName}
                        </span>
                        <time className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                          {new Date(event.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </time>
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        <span className={`font-medium ${cfg.textClass}`}>{event.action}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{METHOD_LABELS[event.method] || event.method}</span>
                      </div>
                      {event.notes && (
                        <div className="mt-1 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded px-2 py-1">
                          {event.notes}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>

      {/* Administrative Note Modal */}
      {editingNoteMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="note-modal-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 id="note-modal-title" className="text-sm font-semibold text-slate-900">
                  Administrative Note
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingNoteMember.name} · {editingNoteMember.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingNoteMember(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <textarea
                rows={3}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="e.g., Approved remote attendance, transit delay, medical appointment..."
                className="w-full p-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Remote attendance approved',
                  'Transit delay',
                  'Medical leave',
                  'Client meeting conflict',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNoteDraft(preset)}
                    className="px-2.5 py-1 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditingNoteMember(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveNote}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
              >
                Save Note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
