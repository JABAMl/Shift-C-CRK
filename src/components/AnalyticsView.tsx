import { useMemo } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, Member, Session } from '../types/attendance';
import { MemberAvatar } from './MemberAvatar';

interface AnalyticsViewProps {
  activeSession: Session;
  sessions: Session[];
  members: Member[];
  recordsByKey: Record<string, AttendanceRecord>;
  onQuickUpdateStatus: (memberId: string, status: AttendanceStatus) => void;
}

export function AnalyticsView({
  activeSession,
  sessions,
  members,
  recordsByKey,
  onQuickUpdateStatus,
}: AnalyticsViewProps) {
  const sessionBreakdown = useMemo(() => {
    let present = 0;
    let late = 0;
    let excused = 0;
    let absent = 0;

    const deptMap = new Map<
      string,
      { total: number; present: number; late: number; excused: number; absent: number }
    >();

    const absentMembers: Member[] = [];

    members.forEach((m) => {
      const rec = recordsByKey[`${activeSession.id}::${m.id}`];
      const status: AttendanceStatus = rec?.status || 'absent';
      if (status === 'present') present++;
      else if (status === 'late') late++;
      else if (status === 'excused') excused++;
      else {
        absent++;
        absentMembers.push(m);
      }

      const d = deptMap.get(m.department) || {
        total: 0,
        present: 0,
        late: 0,
        excused: 0,
        absent: 0,
      };
      d.total++;
      d[status]++;
      deptMap.set(m.department, d);
    });

    const total = members.length;
    const attended = present + late;
    const turnoutPct = total > 0 ? Math.round((attended / total) * 1000) / 10 : 0;
    const punctualityPct = attended > 0 ? Math.round((present / attended) * 1000) / 10 : 0;

    const departments = Array.from(deptMap.entries())
      .map(([name, stats]) => ({
        name,
        ...stats,
        turnoutPct:
          stats.total > 0 ? Math.round(((stats.present + stats.late) / stats.total) * 100) : 0,
      }))
      .sort((a, b) => b.turnoutPct - a.turnoutPct);

    return {
      total,
      present,
      late,
      excused,
      absent,
      turnoutPct,
      punctualityPct,
      departments,
      absentMembers,
    };
  }, [members, recordsByKey, activeSession.id]);

  const sessionHistory = useMemo(() => {
    return sessions.map((s) => {
      let present = 0;
      let late = 0;
      let excused = 0;
      let absent = 0;

      members.forEach((m) => {
        const rec = recordsByKey[`${s.id}::${m.id}`];
        const st = rec?.status || 'absent';
        if (st === 'present') present++;
        else if (st === 'late') late++;
        else if (st === 'excused') excused++;
        else absent++;
      });

      const total = members.length;
      const attended = present + late;
      const turnout = total > 0 ? Math.round((attended / total) * 100) : 0;
      const punctuality = attended > 0 ? Math.round((present / attended) * 100) : 0;

      return { session: s, present, late, excused, absent, turnout, punctuality };
    });
  }, [sessions, members, recordsByKey]);

  return (
    <div className="space-y-6">
      {/* Top Analytical KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Session Turnout</div>
          <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900">
            {sessionBreakdown.turnoutPct}%
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {sessionBreakdown.present + sessionBreakdown.late} of {sessionBreakdown.total} checked in
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Punctuality Score</div>
          <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-emerald-700">
            {sessionBreakdown.punctualityPct}%
          </div>
          <div className="mt-1 text-xs text-slate-500">
            On-time share of checked-in attendees
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Approved Excused</div>
          <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-sky-700">
            {sessionBreakdown.excused}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Scheduled leave or approved remote
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Unexcused Absences</div>
          <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-red-700">
            {sessionBreakdown.absent}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Pending follow-up in active session
          </div>
        </div>
      </div>

      {/* Department Comparison + Absence Follow-Up */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Department Attendance Comparison
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Stacked status distribution for {activeSession.name}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
                Present
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
                Late
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-600" />
                Excused
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
                Absent
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {sessionBreakdown.departments.map((dept) => (
              <div key={dept.name} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">{dept.name}</span>
                  <span className="font-mono tabular-nums text-slate-600">
                    {dept.turnoutPct}% turnout · {dept.present}P / {dept.late}L / {dept.excused}E /{' '}
                    {dept.absent}A
                  </span>
                </div>
                <div className="h-3 w-full bg-slate-100 rounded-md overflow-hidden flex">
                  {dept.present > 0 && (
                    <div
                      className="bg-emerald-600 h-full"
                      style={{ width: `${(dept.present / dept.total) * 100}%` }}
                    />
                  )}
                  {dept.late > 0 && (
                    <div
                      className="bg-amber-500 h-full"
                      style={{ width: `${(dept.late / dept.total) * 100}%` }}
                    />
                  )}
                  {dept.excused > 0 && (
                    <div
                      className="bg-sky-600 h-full"
                      style={{ width: `${(dept.excused / dept.total) * 100}%` }}
                    />
                  )}
                  {dept.absent > 0 && (
                    <div
                      className="bg-red-500 h-full"
                      style={{ width: `${(dept.absent / dept.total) * 100}%` }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Absence Follow-Up List */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Absence Follow-Up List</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Members currently marked absent in {activeSession.name}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-red-700 font-semibold">
              {sessionBreakdown.absentMembers.length} absent
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
            {sessionBreakdown.absentMembers.length === 0 ? (
              <div className="p-8 text-center text-xs text-emerald-700 font-medium">
                Zero unexcused absences in this session.
              </div>
            ) : (
              sessionBreakdown.absentMembers.map((member) => (
                <div key={member.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {member.name}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {member.department} · {member.email}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onQuickUpdateStatus(member.id, 'excused')}
                      title="Mark Excused"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      Excuse
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickUpdateStatus(member.id, 'present')}
                      title="Mark Present"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                    >
                      <Check className="h-3 w-3" />
                      Present
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Cross-Session History */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Session Attendance Trends</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Turnout and punctuality breakdown across all scheduled sessions
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-2.5 pl-5 pr-3">Session</th>
                <th className="py-2.5 px-3">Date & Start</th>
                <th className="py-2.5 px-3 text-right">Present</th>
                <th className="py-2.5 px-3 text-right">Late</th>
                <th className="py-2.5 px-3 text-right">Excused</th>
                <th className="py-2.5 px-3 text-right">Absent</th>
                <th className="py-2.5 px-3 text-right">Turnout</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Punctuality</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {sessionHistory.map((item) => (
                <tr key={item.session.id} className="hover:bg-slate-50">
                  <td className="py-3 pl-5 pr-3 font-semibold text-slate-900">
                    {item.session.name}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-slate-600">
                    {item.session.date} · {item.session.startTime}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                    {item.present}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700 font-semibold">
                    {item.late}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-sky-700 font-semibold">
                    {item.excused}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700 font-semibold">
                    {item.absent}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 font-semibold">
                    {item.turnout}%
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-slate-700">
                    {item.punctuality}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
