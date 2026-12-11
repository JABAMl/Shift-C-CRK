import type { AttendanceRecord, Member, Session } from '../types/attendance';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportAttendanceCsv(
  session: Session,
  members: Member[],
  recordsByKey: Record<string, AttendanceRecord>
): void {
  const headers = [
    'Date',
    'Session',
    'Member ID',
    'Full Name',
    'Email',
    'Department',
    'Status',
    'Check-In Time',
    'Method',
    'Notes',
  ];

  const rows = members.map((member) => {
    const record = recordsByKey[`${session.id}::${member.id}`];
    return [
      session.date,
      session.name,
      member.id,
      member.name,
      member.email,
      member.department,
      record ? record.status.toUpperCase() : 'ABSENT',
      record?.checkInTime ?? '--',
      record?.method ?? 'system_default',
      record?.notes ?? '',
    ].map(escapeCsvCell);
  });

  const csvContent = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  const safeName = session.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  anchor.href = url;
  anchor.download = `attendease-${safeName}-${session.date}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function parseMembersCsv(rawCsv: string): { members: Member[]; errors: string[] } {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { members: [], errors: ['CSV input is empty.'] };
  }

  const parsed: Member[] = [];
  const errors: string[] = [];

  lines.forEach((line, index) => {
    const delimiter = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const cells = line.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
    // Skip header line if detected
    if (
      index === 0 &&
      cells[0]?.toLowerCase().includes('id') &&
      cells[1]?.toLowerCase().includes('name')
    ) {
      return;
    }

    if (cells.length < 2) {
      errors.push(`Line ${index + 1}: expected at least ID and Name columns.`);
      return;
    }

    const [id, name, email = '', department = 'General', role = 'Team Member', pin = ''] = cells;
    if (!id || !name) {
      errors.push(`Line ${index + 1}: Member ID and Name are required.`);
      return;
    }

    const normalizedPin = /^\d{4,6}$/.test(pin)
      ? pin
      : String(1000 + ((index * 37 + id.length * 13) % 8999));

    parsed.push({
      id,
      name,
      email: email || `${id.toLowerCase()}@northstar.io`,
      department: department || 'General',
      role: role || 'Team Member',
      pin: normalizedPin,
    });
  });

  return { members: parsed, errors };
}
