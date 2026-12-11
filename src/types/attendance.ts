export type AttendanceStatus = 'present' | 'late' | 'excused' | 'absent';

export type CheckInMethod =
  | 'kiosk_search'
  | 'kiosk_pin'
  | 'kiosk_qr'
  | 'admin_manual'
  | 'admin_bulk'
  | 'system_default';

export interface Member {
  id: string;
  name: string;
  email: string;
  department: string;
  role: string;
  pin: string;
  avatarUrl?: string;
}

export interface Session {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM (24h)
  gracePeriodMinutes: number;
  location: string;
  isActive: boolean;
}

export interface AttendanceRecord {
  key: string; // `${sessionId}::${memberId}`
  sessionId: string;
  memberId: string;
  status: AttendanceStatus;
  checkInTime: string | null; // HH:MM:SS or null
  method: CheckInMethod;
  notes: string;
  updatedAt: string; // ISO string
}

export interface ActivityEvent {
  id: string;
  timestamp: string; // ISO string
  sessionId: string;
  memberId: string;
  memberName: string;
  avatarUrl?: string;
  action: string;
  status: AttendanceStatus;
  method: CheckInMethod;
  notes?: string;
}

export interface SyncConfirmationRequest {
  title: string;
  description: string;
  details: string[];
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => Promise<void>;
}

export interface SheetDatabaseInfo {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  lastSyncedAt: string | null;
}

export type AppView =
  | 'dashboard'
  | 'roster'
  | 'sessions'
  | 'badges'
  | 'analytics';
