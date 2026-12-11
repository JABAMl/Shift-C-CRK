import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { Member } from '../types/attendance';
import { MemberAvatar } from './MemberAvatar';

interface QrBadgesViewProps {
  members: Member[];
}

export function QrBadgesView({ members }: QrBadgesViewProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [showPinOnBadge, setShowPinOnBadge] = useState(true);

  const departments = useMemo(() => {
    const set = new Set(members.map((m) => m.department));
    return ['All', ...Array.from(set).sort()];
  }, [members]);

  const visibleMembers = useMemo(() => {
    if (selectedMemberId !== 'ALL') {
      return members.filter((m) => m.id === selectedMemberId);
    }
    if (departmentFilter !== 'All') {
      return members.filter((m) => m.department === departmentFilter);
    }
    return members;
  }, [members, selectedMemberId, departmentFilter]);

  return (
    <div className="space-y-6">
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Digital QR ID Badges</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Print individual or full-team scannable QR badges for Kiosk Check-In
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedMemberId}
            onChange={(e) => setSelectedMemberId(e.target.value)}
            aria-label="Filter badge by member"
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          >
            <option value="ALL">All Team Badges ({members.length})</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.id})
              </option>
            ))}
          </select>

          {selectedMemberId === 'ALL' && (
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              aria-label="Filter badges by department"
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d === 'All' ? 'All Departments' : d}
                </option>
              ))}
            </select>
          )}

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showPinOnBadge}
              onChange={(e) => setShowPinOnBadge(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
            Show PIN on card
          </label>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Badges
          </button>
        </div>
      </div>

      {/* Printable Badge Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {visibleMembers.map((member) => (
          <div
            key={member.id}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden break-inside-avoid flex flex-col justify-between"
          >
            <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide">AttendEase ID</span>
              <span className="text-xs font-mono text-slate-300">{member.id}</span>
            </div>

            <div className="p-5 flex items-center justify-between gap-4">
              <div className="space-y-3 min-w-0 flex-1">
                <div className="flex items-center gap-3">
                  <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size="md" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{member.name}</div>
                    <div className="text-xs text-slate-600 truncate">{member.role}</div>
                  </div>
                </div>

                <div className="text-xs text-slate-500 space-y-1 pt-1">
                  <div>
                    Department: <span className="font-medium text-slate-800">{member.department}</span>
                  </div>
                  {showPinOnBadge && (
                    <div>
                      Kiosk PIN:{' '}
                      <span className="font-mono font-semibold text-slate-800">{member.pin}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-2 bg-white border border-slate-200 rounded-lg shrink-0">
                <QRCodeSVG
                  value={`ATTENDEASE:${member.id}`}
                  size={88}
                  level="M"
                  bgColor="#ffffff"
                  fgColor="#0f172a"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
