import { useMemo, useState } from 'react';
import { FileUp, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { SAMPLE_BULK_CSV } from '../data/seedData';
import type { Member } from '../types/attendance';
import { parseMembersCsv } from '../utils/csv';
import { MemberAvatar } from './MemberAvatar';

interface RosterManagerProps {
  members: Member[];
  onSaveMember: (member: Member, isNew: boolean) => void;
  onImportMembers: (imported: Member[]) => void;
  onRequestDeleteMember: (member: Member) => void;
}

export function RosterManager({
  members,
  onSaveMember,
  onImportMembers,
  onRequestDeleteMember,
}: RosterManagerProps) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [isNewMember, setIsNewMember] = useState(false);

  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_BULK_CSV);

  const departments = useMemo(() => {
    const set = new Set(members.map((m) => (m.department || 'General').trim() || 'General'));
    return ['All', ...Array.from(set).sort()];
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      const dept = (m.department || 'General').trim() || 'General';
      if (deptFilter !== 'All' && dept !== deptFilter) return false;
      if (!q) return true;
      return `${m.id || ''} ${m.name || ''} ${m.email || ''} ${dept} ${m.role || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [members, search, deptFilter]);

  const parsedPreview = useMemo(() => parseMembersCsv(csvText), [csvText]);

  const openAddModal = () => {
    const maxNum = members.reduce((max, m) => {
      const match = String(m.id || '').match(/(\d+)$/);
      const num = match ? Number(match[1]) : 100;
      return Number.isFinite(num) ? Math.max(max, num) : max;
    }, 100);
    const nextNum = maxNum + 1;
    setIsNewMember(true);
    setEditingMember({
      id: `EMP-${nextNum}`,
      name: '',
      email: '',
      department: 'Engineering',
      role: 'Team Member',
      pin: String(1000 + ((nextNum * 11) % 8999)),
      avatarUrl: '',
    });
  };

  const openEditModal = (member: Member) => {
    setIsNewMember(false);
    setEditingMember({
      ...member,
      email: member.email || '',
      department: member.department || 'General',
      role: member.role || 'Team Member',
      pin: member.pin || '0000',
    });
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || !editingMember.id.trim() || !editingMember.name.trim()) return;
    const cleanedId = editingMember.id.trim().toUpperCase();
    onSaveMember(
      {
        ...editingMember,
        id: cleanedId,
        name: editingMember.name.trim(),
        email: editingMember.email.trim() || `${cleanedId.toLowerCase()}@northstar.io`,
        department: editingMember.department.trim() || 'General',
        role: editingMember.role.trim() || 'Team Member',
        pin: editingMember.pin.trim() || '0000',
        avatarUrl: editingMember.avatarUrl?.trim() || undefined,
      },
      isNewMember
    );
    setEditingMember(null);
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Member Directory</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {members.length} registered members across {Math.max(0, departments.length - 1)} departments
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowCsvModal(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Bulk CSV Import
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Member
          </button>
        </div>
      </div>

      {/* Filters + Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search directory..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                {d === 'All' ? 'All Departments' : d}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-2.5 pl-4 pr-3">Member</th>
                <th className="py-2.5 px-3">ID</th>
                <th className="py-2.5 px-3">Department & Role</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3">Kiosk PIN</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredMembers.map((member) => (
                <tr key={member.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 pl-4 pr-3">
                    <div className="flex items-center gap-3">
                      <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size="sm" />
                      <span className="font-semibold text-slate-900 whitespace-nowrap">
                        {member.name}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                    {member.id}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600">
                    <span className="font-medium text-slate-900">{member.department}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{member.role}</span>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600">{member.email}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-700 tabular-nums">
                    {member.pin}
                  </td>
                  <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(member)}
                        aria-label={`Edit ${member.name}`}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteMember(member)}
                        aria-label={`Remove ${member.name}`}
                        className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Member Modal */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                {isNewMember ? 'Add Team Member' : `Edit ${editingMember.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveForm} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Member ID
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!isNewMember}
                    value={editingMember.id}
                    onChange={(e) => setEditingMember({ ...editingMember, id: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    4-Digit Kiosk PIN
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={editingMember.pin}
                    onChange={(e) => setEditingMember({ ...editingMember, pin: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editingMember.name}
                  onChange={(e) => setEditingMember({ ...editingMember, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={editingMember.email}
                  onChange={(e) => setEditingMember({ ...editingMember, email: e.target.value })}
                  placeholder="name@company.com"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={editingMember.department}
                    onChange={(e) =>
                      setEditingMember({ ...editingMember, department: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                  <input
                    type="text"
                    required
                    value={editingMember.role}
                    onChange={(e) => setEditingMember({ ...editingMember, role: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Avatar URL (optional)
                </label>
                <input
                  type="text"
                  value={editingMember.avatarUrl || ''}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, avatarUrl: e.target.value })
                  }
                  placeholder="Leave blank for automatic initials badge"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                >
                  {isNewMember ? 'Create Member' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {showCsvModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Bulk CSV Roster Import</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Format: ID, Name, Email, Department, Role, PIN
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCsvModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
                  <FileUp className="h-3.5 w-3.5" />
                  <span>Upload .csv file</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvFileUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_BULK_CSV)}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  Load sample CSV records
                </button>
              </div>

              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />

              {parsedPreview.errors.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
                  {parsedPreview.errors.map((err, i) => (
                    <div key={i}>{err}</div>
                  ))}
                </div>
              )}

              <div className="text-xs font-medium text-slate-700">
                Ready to import{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {parsedPreview.members.length}
                </span>{' '}
                members (existing IDs will be updated)
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowCsvModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={parsedPreview.members.length === 0}
                onClick={() => {
                  onImportMembers(parsedPreview.members);
                  setShowCsvModal(false);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                Import {parsedPreview.members.length} Members
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
