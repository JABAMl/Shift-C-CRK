import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ShieldCheck,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import { AdminAuthGate } from './components/AdminAuthGate';
import { AdminDashboard } from './components/AdminDashboard';
import { AnalyticsView } from './components/AnalyticsView';
import { AuthorizedAdminsModal } from './components/AuthorizedAdminsModal';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { GoogleSheetsPanel } from './components/GoogleSheetsPanel';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { KioskStation } from './components/KioskStation';
import { QrBadgesView } from './components/QrBadgesView';
import { RosterManager } from './components/RosterManager';
import { SessionScheduler } from './components/SessionScheduler';
import {
  INITIAL_ACTIVITY,
  INITIAL_MEMBERS,
  INITIAL_RECORDS,
  INITIAL_SESSIONS,
} from './data/seedData';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './services/googleAuth';
import {
  createDatabaseSpreadsheet,
  createFormattedExportSpreadsheet,
  extractSpreadsheetIdFromInput,
  findExistingDatabaseSheet,
  loadDatabaseFromSheet,
  syncDatabaseToSheet,
  WorkspaceAuthError,
} from './services/googleSheets';
import type {
  ActivityEvent,
  AppView,
  AttendanceRecord,
  AttendanceStatus,
  CheckInMethod,
  Member,
  Session,
  SheetDatabaseInfo,
  SyncConfirmationRequest,
} from './types/attendance';
import { exportAttendanceCsv } from './utils/csv';

const LOCAL_STORAGE_KEY = 'attendease_workspace_v1';
const DB_ID_STORAGE_KEY = 'attendease_sheet_db_id';
const DB_META_STORAGE_KEY = 'attendease_sheet_db_meta';
const INITIAL_AUTHORIZED_ADMINS = ['cmanansala@sts.partner.rellatrix.com'];

function loadSavedDbInfo(): SheetDatabaseInfo | null {
  try {
    const raw = localStorage.getItem(DB_META_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SheetDatabaseInfo;
      if (parsed && parsed.spreadsheetId && parsed.title) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage parse error
  }
  return null;
}

interface PersistedWorkspace {
  members: Member[];
  sessions: Session[];
  records: AttendanceRecord[];
  activity: ActivityEvent[];
  activeSessionId: string;
  authorizedAdmins?: string[];
}

function detectKioskRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  return path === '/kiosk' || path === '/kiosk/' || hash === '#/kiosk' || params.get('page') === 'kiosk';
}

function loadInitialWorkspace(): PersistedWorkspace {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
      if (Array.isArray(parsed.members) && Array.isArray(parsed.sessions) && parsed.sessions.length > 0) {
        return {
          members: parsed.members,
          sessions: parsed.sessions,
          records: Array.isArray(parsed.records) ? parsed.records : INITIAL_RECORDS,
          activity: Array.isArray(parsed.activity) ? parsed.activity : INITIAL_ACTIVITY,
          activeSessionId: parsed.activeSessionId || parsed.sessions[0].id,
          authorizedAdmins:
            Array.isArray(parsed.authorizedAdmins) && parsed.authorizedAdmins.length > 0
              ? parsed.authorizedAdmins
              : INITIAL_AUTHORIZED_ADMINS,
        };
      }
    }
  } catch {
    // Fallback to seed data
  }
  return {
    members: INITIAL_MEMBERS,
    sessions: INITIAL_SESSIONS,
    records: INITIAL_RECORDS,
    activity: INITIAL_ACTIVITY,
    activeSessionId: INITIAL_SESSIONS[0].id,
    authorizedAdmins: INITIAL_AUTHORIZED_ADMINS,
  };
}

function formatCurrentTime(): string {
  return new Date().toTimeString().slice(0, 8);
}

function evaluateClockStatus(session: Session): AttendanceStatus {
  const [startH, startM] = session.startTime.split(':').map(Number);
  if (Number.isNaN(startH) || Number.isNaN(startM)) return 'present';
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const cutoffMinutes = startH * 60 + startM + session.gracePeriodMinutes;
  return nowMinutes <= cutoffMinutes ? 'present' : 'late';
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'roster', label: 'Roster', icon: Users },
  { id: 'sessions', label: 'Sessions', icon: CalendarClock },
  { id: 'badges', label: 'QR Badges', icon: QrCode },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

export default function App() {
  const initial = useMemo(() => loadInitialWorkspace(), []);

  const [isKioskPage, setIsKioskPage] = useState<boolean>(() => detectKioskRoute());
  const [view, setView] = useState<AppView>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [members, setMembers] = useState<Member[]>(initial.members);
  const [sessions, setSessions] = useState<Session[]>(initial.sessions);
  const [records, setRecords] = useState<AttendanceRecord[]>(initial.records);
  const [activity, setActivity] = useState<ActivityEvent[]>(initial.activity);
  const [activeSessionId, setActiveSessionId] = useState<string>(initial.activeSessionId);
  const [authorizedAdmins, setAuthorizedAdmins] = useState<string[]>(
    initial.authorizedAdmins || INITIAL_AUTHORIZED_ADMINS
  );

  // Firebase Auth & Google Sheets Database state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [hasToken, setHasToken] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [dbInfo, setDbInfo] = useState<SheetDatabaseInfo | null>(() => loadSavedDbInfo());
  const [pendingChangesCount, setPendingChangesCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [sheetsPanelOpen, setSheetsPanelOpen] = useState(false);
  const [adminsModalOpen, setAdminsModalOpen] = useState(false);
  const [sheetsError, setSheetsError] = useState<string | null>(null);
  const [lastExportUrl, setLastExportUrl] = useState<{ url: string; title: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedKioskUrl, setCopiedKioskUrl] = useState(false);

  const [confirmRequest, setConfirmRequest] = useState<SyncConfirmationRequest | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Listen to browser back/forward navigation between /kiosk and /
  useEffect(() => {
    const handlePop = () => setIsKioskPage(detectKioskRoute());
    window.addEventListener('popstate', handlePop);
    window.addEventListener('hashchange', handlePop);
    return () => {
      window.removeEventListener('popstate', handlePop);
      window.removeEventListener('hashchange', handlePop);
    };
  }, []);

  const navigateToKiosk = () => {
    window.history.pushState({}, '', '/kiosk');
    setIsKioskPage(true);
  };

  const navigateToAdmin = () => {
    window.history.pushState({}, '', '/');
    setIsKioskPage(false);
  };

  // Persist working buffer locally
  useEffect(() => {
    try {
      const payload: PersistedWorkspace = {
        members,
        sessions,
        records,
        activity,
        activeSessionId,
        authorizedAdmins,
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [members, sessions, records, activity, activeSessionId, authorizedAdmins]);

  useEffect(() => {
    try {
      if (dbInfo) {
        localStorage.setItem(DB_META_STORAGE_KEY, JSON.stringify(dbInfo));
        localStorage.setItem(DB_ID_STORAGE_KEY, dbInfo.spreadsheetId);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [dbInfo]);

  // Cross-tab synchronization so /kiosk check-ins appear live on Admin Dashboard
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== LOCAL_STORAGE_KEY || !event.newValue) return;
      try {
        const parsed = JSON.parse(event.newValue) as Partial<PersistedWorkspace>;
        if (Array.isArray(parsed.members)) setMembers(parsed.members);
        if (Array.isArray(parsed.sessions) && parsed.sessions.length > 0) {
          setSessions(parsed.sessions);
        }
        if (Array.isArray(parsed.records)) setRecords(parsed.records);
        if (Array.isArray(parsed.activity)) setActivity(parsed.activity);
        if (parsed.activeSessionId) setActiveSessionId(parsed.activeSessionId);
        if (Array.isArray(parsed.authorizedAdmins) && parsed.authorizedAdmins.length > 0) {
          setAuthorizedAdmins(parsed.authorizedAdmins);
        }
      } catch {
        // Ignore malformed storage payload
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const unsub = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setHasToken(Boolean(getAccessToken()));
        setAuthReady(true);
      },
      (maybeUser) => {
        setUser(maybeUser);
        setHasToken(false);
        setAuthReady(true);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 4500);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const isAuthorizedAdmin = useMemo(() => {
    if (!user?.email) return false;
    const emailLower = user.email.toLowerCase();
    return authorizedAdmins.some((allowed) => allowed.toLowerCase() === emailLower);
  }, [user, authorizedAdmins]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );

  const recordsByKey = useMemo(() => {
    const map: Record<string, AttendanceRecord> = {};
    records.forEach((r) => {
      map[r.key] = r;
    });
    return map;
  }, [records]);

  const markDirty = (count = 1) => {
    setPendingChangesCount((c) => c + count);
  };

  const handleWorkspaceError = (err: unknown) => {
    if (err instanceof WorkspaceAuthError) {
      clearAccessToken();
      setHasToken(false);
      setSheetsError('Your Google session expired. Please sign in with Google again.');
      if (isAuthorizedAdmin) setSheetsPanelOpen(true);
    } else {
      const msg = err instanceof Error ? err.message : 'Google Sheets request failed.';
      setSheetsError(msg);
      setToastMessage(msg);
    }
  };

  const handlePullFromSheet = async (targetSheetId?: string, tokenOverride?: string) => {
    const token = tokenOverride || getAccessToken();
    const spreadsheetId = targetSheetId || dbInfo?.spreadsheetId;
    if (!token || !spreadsheetId) return;

    setIsSyncing(true);
    setSheetsError(null);
    try {
      const loaded = await loadDatabaseFromSheet(token, spreadsheetId);
      setDbInfo(loaded.info);
      localStorage.setItem(DB_ID_STORAGE_KEY, loaded.info.spreadsheetId);

      if (!loaded.isEmptySheet) {
        if (loaded.members.length > 0) setMembers(loaded.members);
        if (loaded.sessions.length > 0) {
          setSessions(loaded.sessions);
          const active = loaded.sessions.find((s) => s.isActive) || loaded.sessions[0];
          if (active) setActiveSessionId(active.id);
        }
        setRecords(loaded.records);
        setActivity(loaded.activity);
        if (loaded.authorizedAdmins.length > 0) {
          setAuthorizedAdmins(loaded.authorizedAdmins);
        }
        setPendingChangesCount(0);
        setToastMessage(`Loaded data from "${loaded.info.title}".`);
      } else {
        setToastMessage(`Connected to empty sheet "${loaded.info.title}". Sync to populate tabs.`);
      }
    } catch (err) {
      handleWorkspaceError(err);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSignIn = async () => {
    setIsAuthenticating(true);
    setSheetsError(null);
    try {
      const { user: signedInUser, accessToken } = await googleSignIn();
      setUser(signedInUser);
      setHasToken(true);

      const signedEmail = (signedInUser.email || '').toLowerCase();
      const allowed = authorizedAdmins.some((a) => a.toLowerCase() === signedEmail);

      // Even if signing in from the standalone Kiosk terminal, load the linked Sheet DB if available
      const savedId = localStorage.getItem(DB_ID_STORAGE_KEY);
      if (savedId) {
        try {
          await handlePullFromSheet(savedId, accessToken);
          return;
        } catch {
          localStorage.removeItem(DB_ID_STORAGE_KEY);
        }
      }

      const existing = await findExistingDatabaseSheet(accessToken);
      if (existing) {
        await handlePullFromSheet(existing.spreadsheetId, accessToken);
      } else if (allowed && !isKioskPage) {
        setSheetsPanelOpen(true);
        setToastMessage('Signed in! Initialize your Google Sheet database to begin syncing.');
      }
    } catch (err) {
      handleWorkspaceError(err);
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setHasToken(false);
    setSheetsPanelOpen(false);
    setAdminsModalOpen(false);
    setToastMessage('Signed out of Admin Portal.');
  };

  const handleConnectExistingSheet = async (idOrUrl: string) => {
    const token = getAccessToken();
    if (!token) {
      setSheetsError('Please sign in with Google first.');
      return;
    }
    const id = extractSpreadsheetIdFromInput(idOrUrl);
    if (!id) {
      setSheetsError('Invalid Google Spreadsheet URL or ID.');
      return;
    }
    await handlePullFromSheet(id, token);
  };

  const requestPushToSheet = (
    overrideMembers = members,
    overrideSessions = sessions,
    overrideRecords = records,
    overrideActivity = activity,
    overrideAdmins = authorizedAdmins,
    customDescription?: string
  ) => {
    const token = getAccessToken();
    if (!token || !dbInfo) {
      setSheetsPanelOpen(true);
      return;
    }

    setConfirmRequest({
      title: 'Sync Changes to Google Sheets?',
      description:
        customDescription ||
        `This will update your "${dbInfo.title}" Google Spreadsheet with the current AttendEase workspace state.`,
      details: [
        `Spreadsheet: ${dbInfo.title}`,
        `Members tab: ${overrideMembers.length} rows`,
        `Sessions tab: ${overrideSessions.length} rows`,
        `Attendance tab: ${overrideRecords.length} rows`,
        `ActivityLog tab: ${Math.min(overrideActivity.length, 150)} rows`,
        `Admins tab: ${overrideAdmins.length} rows`,
      ],
      confirmLabel: 'Confirm & Sync',
      tone: 'primary',
      onConfirm: async () => {
        setIsSyncing(true);
        setSheetsError(null);
        try {
          await syncDatabaseToSheet(
            token,
            dbInfo.spreadsheetId,
            overrideMembers,
            overrideSessions,
            overrideRecords,
            overrideActivity,
            overrideAdmins
          );
          setDbInfo((prev) => (prev ? { ...prev, lastSyncedAt: new Date().toISOString() } : prev));
          setPendingChangesCount(0);
          setToastMessage(`Synced all tabs to "${dbInfo.title}".`);
        } catch (err) {
          handleWorkspaceError(err);
        } finally {
          setIsSyncing(false);
        }
      },
    });
  };

  const requestCreateDatabaseSheet = () => {
    const token = getAccessToken();
    if (!token) {
      setSheetsPanelOpen(true);
      return;
    }

    setConfirmRequest({
      title: 'Create AttendEase Database in Google Drive?',
      description:
        'This will create a new formatted Google Spreadsheet named "AttendEase Database" in your Google Drive with Members, Sessions, Attendance, ActivityLog, and Admins tabs.',
      details: [
        `Members: ${members.length} initial records`,
        `Sessions: ${sessions.length} scheduled sessions`,
        `Attendance: ${records.length} recorded entries`,
        `Authorized Admins: ${authorizedAdmins.length}`,
      ],
      confirmLabel: 'Create Database Sheet',
      tone: 'primary',
      onConfirm: async () => {
        setIsSyncing(true);
        setSheetsError(null);
        try {
          const info = await createDatabaseSpreadsheet(
            token,
            members,
            sessions,
            records,
            activity,
            authorizedAdmins
          );
          setDbInfo(info);
          localStorage.setItem(DB_ID_STORAGE_KEY, info.spreadsheetId);
          setPendingChangesCount(0);
          setToastMessage('Created "AttendEase Database" in Google Drive.');
        } catch (err) {
          handleWorkspaceError(err);
        } finally {
          setIsSyncing(false);
        }
      },
    });
  };

  const requestExportReportSheet = () => {
    const token = getAccessToken();
    if (!token) {
      setSheetsPanelOpen(true);
      return;
    }

    setConfirmRequest({
      title: 'Export Formatted Google Sheet Report?',
      description: `Creates a new multi-tab Google Spreadsheet in your Drive for "${activeSession.name}" with styled frozen headers, Attendance Records, and Summary & Metrics.`,
      details: [
        `Session: ${activeSession.name} (${activeSession.date})`,
        `Tab 1: Attendance Records (${members.length} rows)`,
        `Tab 2: Summary & Metrics (Turnout, Punctuality & Department breakdown)`,
      ],
      confirmLabel: 'Create Report Sheet',
      tone: 'primary',
      onConfirm: async () => {
        setIsSyncing(true);
        setSheetsError(null);
        try {
          const exported = await createFormattedExportSpreadsheet(
            token,
            activeSession,
            members,
            recordsByKey
          );
          setLastExportUrl({ url: exported.spreadsheetUrl, title: exported.title });
          setToastMessage('Formatted Google Sheet report created.');
        } catch (err) {
          handleWorkspaceError(err);
        } finally {
          setIsSyncing(false);
        }
      },
    });
  };

  // Attendance Mutations
  const applyStatusUpdate = (
    memberId: string,
    status: AttendanceStatus,
    method: CheckInMethod = 'admin_manual',
    explicitTime?: string
  ) => {
    const member = members.find((m) => m.id === memberId);
    if (!member) return { status, time: '' };

    const time =
      status === 'present' || status === 'late'
        ? explicitTime || formatCurrentTime()
        : null;
    const key = `${activeSession.id}::${memberId}`;
    const existing = recordsByKey[key];
    const nowIso = new Date().toISOString();

    const updatedRecord: AttendanceRecord = {
      key,
      sessionId: activeSession.id,
      memberId,
      status,
      checkInTime: time,
      method,
      notes: existing?.notes || '',
      updatedAt: nowIso,
    };

    setRecords((prev) => {
      const idx = prev.findIndex((r) => r.key === key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updatedRecord;
        return copy;
      }
      return [...prev, updatedRecord];
    });

    const actionText =
      method.startsWith('kiosk')
        ? status === 'late'
          ? 'Checked in Late'
          : 'Checked in On Time'
        : `Marked ${status.charAt(0).toUpperCase() + status.slice(1)}`;

    const newEvent: ActivityEvent = {
      id: `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      sessionId: activeSession.id,
      memberId: member.id,
      memberName: member.name,
      avatarUrl: member.avatarUrl,
      action: actionText,
      status,
      method,
      notes: existing?.notes || undefined,
    };

    setActivity((prev) => [newEvent, ...prev]);
    if (dbInfo) markDirty();

    return { status, time: time || '' };
  };

  const handleKioskCheckIn = async (
    memberId: string,
    method: CheckInMethod
  ): Promise<{ status: AttendanceStatus; time: string; syncedToSheet: boolean; error?: string }> => {
    const member = members.find((m) => m.id === memberId);
    const computedStatus = evaluateClockStatus(activeSession);
    if (!member) {
      return { status: computedStatus, time: '', syncedToSheet: false, error: 'Member not found.' };
    }

    const time = formatCurrentTime();
    const key = `${activeSession.id}::${memberId}`;
    const existing = recordsByKey[key];
    const nowIso = new Date().toISOString();

    const updatedRecord: AttendanceRecord = {
      key,
      sessionId: activeSession.id,
      memberId,
      status: computedStatus,
      checkInTime: time,
      method,
      notes: existing?.notes || '',
      updatedAt: nowIso,
    };

    const nextRecords = (() => {
      const idx = records.findIndex((r) => r.key === key);
      if (idx >= 0) {
        const copy = [...records];
        copy[idx] = updatedRecord;
        return copy;
      }
      return [...records, updatedRecord];
    })();

    const newEvent: ActivityEvent = {
      id: `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      sessionId: activeSession.id,
      memberId: member.id,
      memberName: member.name,
      avatarUrl: member.avatarUrl,
      action: computedStatus === 'late' ? 'Checked in Late' : 'Checked in On Time',
      status: computedStatus,
      method,
      notes: existing?.notes || undefined,
    };

    const nextActivity = [newEvent, ...activity];

    setRecords(nextRecords);
    setActivity(nextActivity);

    const token = getAccessToken();
    if (dbInfo && token) {
      setIsSyncing(true);
      try {
        await syncDatabaseToSheet(
          token,
          dbInfo.spreadsheetId,
          members,
          sessions,
          nextRecords,
          nextActivity,
          authorizedAdmins
        );
        setDbInfo((prev) => (prev ? { ...prev, lastSyncedAt: new Date().toISOString() } : prev));
        setPendingChangesCount(0);
        return { status: computedStatus, time, syncedToSheet: true };
      } catch (err) {
        if (dbInfo) markDirty();
        const msg = err instanceof Error ? err.message : 'Google Sheets sync failed.';
        return { status: computedStatus, time, syncedToSheet: false, error: msg };
      } finally {
        setIsSyncing(false);
      }
    }

    if (dbInfo) markDirty();
    return { status: computedStatus, time, syncedToSheet: false };
  };

  const handleUpdateNote = (memberId: string, notes: string) => {
    const key = `${activeSession.id}::${memberId}`;
    const existing = recordsByKey[key];
    const nowIso = new Date().toISOString();

    const updatedRecord: AttendanceRecord = existing
      ? { ...existing, notes, updatedAt: nowIso }
      : {
          key,
          sessionId: activeSession.id,
          memberId,
          status: 'absent',
          checkInTime: null,
          method: 'admin_manual',
          notes,
          updatedAt: nowIso,
        };

    setRecords((prev) => {
      const idx = prev.findIndex((r) => r.key === key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updatedRecord;
        return copy;
      }
      return [...prev, updatedRecord];
    });

    if (dbInfo) markDirty();
  };

  const handleBulkUpdateStatus = (memberIds: string[], status: AttendanceStatus) => {
    const nowIso = new Date().toISOString();
    const time = status === 'present' || status === 'late' ? formatCurrentTime() : null;
    const memberMap = new Map(members.map((m) => [m.id, m]));

    setRecords((prev) => {
      const map = new Map(prev.map((r) => [r.key, r]));
      memberIds.forEach((memberId) => {
        const key = `${activeSession.id}::${memberId}`;
        const existing = map.get(key);
        map.set(key, {
          key,
          sessionId: activeSession.id,
          memberId,
          status,
          checkInTime: time,
          method: 'admin_bulk',
          notes: existing?.notes || '',
          updatedAt: nowIso,
        });
      });
      return Array.from(map.values());
    });

    const newEvents: ActivityEvent[] = memberIds
      .map((id) => memberMap.get(id))
      .filter((m): m is Member => Boolean(m))
      .map((m, idx) => ({
        id: `EVT-${Date.now()}-${idx}`,
        timestamp: nowIso,
        sessionId: activeSession.id,
        memberId: m.id,
        memberName: m.name,
        avatarUrl: m.avatarUrl,
        action: `Bulk marked ${status.charAt(0).toUpperCase() + status.slice(1)}`,
        status,
        method: 'admin_bulk',
      }));

    setActivity((prev) => [...newEvents, ...prev]);
    if (dbInfo) markDirty(memberIds.length);
  };

  const requestResetRecords = (memberIds?: string[]) => {
    const targetIds = memberIds && memberIds.length > 0 ? memberIds : members.map((m) => m.id);
    const scopeLabel =
      memberIds && memberIds.length > 0
        ? `${memberIds.length} selected member(s)`
        : `all ${members.length} members in "${activeSession.name}"`;

    setConfirmRequest({
      title: 'Reset Attendance Records?',
      description: `This will clear check-in timestamps, notes, and reset status to Absent for ${scopeLabel}.${
        dbInfo && hasToken ? ' Your connected Google Sheet database will also be updated.' : ''
      }`,
      details: [
        `Session: ${activeSession.name} (${activeSession.date})`,
        `Affected records: ${targetIds.length}`,
      ],
      confirmLabel: 'Reset Records',
      tone: 'danger',
      onConfirm: async () => {
        const targetSet = new Set(targetIds);
        const nowIso = new Date().toISOString();

        const nextRecords = records.filter(
          (r) => !(r.sessionId === activeSession.id && targetSet.has(r.memberId))
        );
        const resetEvent: ActivityEvent = {
          id: `EVT-${Date.now()}-RESET`,
          timestamp: nowIso,
          sessionId: activeSession.id,
          memberId: 'SYSTEM',
          memberName: 'Administrator',
          action: `Reset attendance for ${targetIds.length} member(s)`,
          status: 'absent',
          method: 'admin_bulk',
        };
        const nextActivity = [resetEvent, ...activity];

        setRecords(nextRecords);
        setActivity(nextActivity);

        if (dbInfo && hasToken) {
          const token = getAccessToken();
          if (token) {
            await syncDatabaseToSheet(
              token,
              dbInfo.spreadsheetId,
              members,
              sessions,
              nextRecords,
              nextActivity,
              authorizedAdmins
            );
            setDbInfo((prev) => (prev ? { ...prev, lastSyncedAt: new Date().toISOString() } : prev));
            setPendingChangesCount(0);
          }
        } else if (dbInfo) {
          markDirty(targetIds.length);
        }
        setToastMessage(`Reset ${targetIds.length} attendance record(s).`);
      },
    });
  };

  // Roster Mutations
  const handleSaveMember = (member: Member, isNew: boolean) => {
    const nextMembers = (() => {
      if (isNew) {
        const exists = members.some((m) => m.id === member.id);
        return exists
          ? members.map((m) => (m.id === member.id ? member : m))
          : [...members, member];
      }
      return members.map((m) => (m.id === member.id ? member : m));
    })();

    setMembers(nextMembers);
    setToastMessage(isNew ? `Added ${member.name} to roster.` : `Updated ${member.name}.`);

    if (dbInfo && hasToken) {
      requestPushToSheet(
        nextMembers,
        sessions,
        records,
        activity,
        authorizedAdmins,
        isNew
          ? `Save new member "${member.name}" (${member.id}) to the Members tab in Google Sheets?`
          : `Update "${member.name}" (${member.id}) in the Members tab in Google Sheets?`
      );
    } else if (dbInfo) {
      markDirty();
    }
  };

  const handleImportMembers = (imported: Member[]) => {
    const map = new Map(members.map((m) => [m.id, m]));
    imported.forEach((m) => {
      const existing = map.get(m.id);
      map.set(m.id, { ...existing, ...m, avatarUrl: m.avatarUrl || existing?.avatarUrl });
    });
    const nextMembers = Array.from(map.values());

    setMembers(nextMembers);
    setToastMessage(`Imported ${imported.length} members into roster.`);

    if (dbInfo && hasToken) {
      requestPushToSheet(
        nextMembers,
        sessions,
        records,
        activity,
        authorizedAdmins,
        `Sync ${imported.length} imported roster member(s) to the Members tab in Google Sheets?`
      );
    } else if (dbInfo) {
      markDirty(imported.length);
    }
  };

  const requestDeleteMember = (member: Member) => {
    setConfirmRequest({
      title: `Remove ${member.name}?`,
      description: `Removes ${member.name} (${member.id}) from the member directory and clears their attendance records.${
        dbInfo && hasToken ? ' Updates your connected Google Sheet database.' : ''
      }`,
      details: [`Member ID: ${member.id}`, `Department: ${member.department}`],
      confirmLabel: 'Remove Member',
      tone: 'danger',
      onConfirm: async () => {
        const nextMembers = members.filter((m) => m.id !== member.id);
        const nextRecords = records.filter((r) => r.memberId !== member.id);
        setMembers(nextMembers);
        setRecords(nextRecords);

        if (dbInfo && hasToken) {
          const token = getAccessToken();
          if (token) {
            await syncDatabaseToSheet(
              token,
              dbInfo.spreadsheetId,
              nextMembers,
              sessions,
              nextRecords,
              activity,
              authorizedAdmins
            );
            setDbInfo((prev) => (prev ? { ...prev, lastSyncedAt: new Date().toISOString() } : prev));
            setPendingChangesCount(0);
          }
        } else if (dbInfo) {
          markDirty();
        }
        setToastMessage(`Removed ${member.name}.`);
      },
    });
  };

  // Session Mutations
  const handleSelectSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
    setSessions((prev) => prev.map((s) => ({ ...s, isActive: s.id === sessionId })));
    if (dbInfo) markDirty();
  };

  const handleSaveSession = (session: Session, isNew: boolean) => {
    setSessions((prev) => {
      if (isNew) return [...prev, session];
      return prev.map((s) => (s.id === session.id ? session : s));
    });
    if (isNew) setActiveSessionId(session.id);
    if (dbInfo) markDirty();
    setToastMessage(isNew ? `Created session "${session.name}".` : `Updated "${session.name}".`);
  };

  const requestDeleteSession = (session: Session) => {
    setConfirmRequest({
      title: `Delete "${session.name}"?`,
      description: `Deletes this session and its recorded attendance history.${
        dbInfo && hasToken ? ' Updates your connected Google Sheet database.' : ''
      }`,
      details: [`Session ID: ${session.id}`, `Date: ${session.date} · ${session.startTime}`],
      confirmLabel: 'Delete Session',
      tone: 'danger',
      onConfirm: async () => {
        const nextSessions = sessions.filter((s) => s.id !== session.id);
        const nextRecords = records.filter((r) => r.sessionId !== session.id);
        const nextActivity = activity.filter((a) => a.sessionId !== session.id);

        setSessions(nextSessions);
        setRecords(nextRecords);
        setActivity(nextActivity);

        if (activeSessionId === session.id && nextSessions.length > 0) {
          setActiveSessionId(nextSessions[0].id);
        }

        if (dbInfo && hasToken) {
          const token = getAccessToken();
          if (token) {
            await syncDatabaseToSheet(
              token,
              dbInfo.spreadsheetId,
              members,
              nextSessions,
              nextRecords,
              nextActivity,
              authorizedAdmins
            );
            setDbInfo((prev) => (prev ? { ...prev, lastSyncedAt: new Date().toISOString() } : prev));
            setPendingChangesCount(0);
          }
        } else if (dbInfo) {
          markDirty();
        }
        setToastMessage(`Deleted session "${session.name}".`);
      },
    });
  };

  // Authorized Admin Allowlist Mutations
  const handleAddAdmin = (email: string) => {
    setAuthorizedAdmins((prev) => [...prev, email]);
    if (dbInfo) markDirty();
    setToastMessage(`Authorized ${email} for Admin access.`);
  };

  const handleRemoveAdmin = (email: string) => {
    setAuthorizedAdmins((prev) => prev.filter((a) => a.toLowerCase() !== email.toLowerCase()));
    if (dbInfo) markDirty();
    setToastMessage(`Removed ${email} from authorized admins.`);
  };

  const handleConfirmExecute = async () => {
    if (!confirmRequest) return;
    setConfirmBusy(true);
    try {
      await confirmRequest.onConfirm();
      setConfirmRequest(null);
    } catch (err) {
      handleWorkspaceError(err);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleCopyKioskUrl = () => {
    const url = `${window.location.origin}/kiosk`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedKioskUrl(true);
    setTimeout(() => setCopiedKioskUrl(false), 2000);
  };

  // 1. Standalone Employee Clock-In Page (/kiosk)
  if (isKioskPage) {
    return (
      <KioskStation
        activeSession={activeSession}
        members={members}
        dbInfo={dbInfo}
        hasToken={hasToken}
        isConnectingSheets={isAuthenticating}
        isSyncingSheets={isSyncing}
        onConnectSheets={handleSignIn}
        onCheckIn={handleKioskCheckIn}
        onEvaluateStatus={() => ({
          status: evaluateClockStatus(activeSession),
          time: formatCurrentTime(),
        })}
        onNavigateToAdmin={navigateToAdmin}
      />
    );
  }

  // 2. Auth initialization loading frame for Admin Portal
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-500">Verifying authorization...</div>
      </div>
    );
  }

  // 3. Admin Authorization Gate (must be signed in AND listed in authorizedAdmins)
  if (!user || !isAuthorizedAdmin) {
    return (
      <AdminAuthGate
        user={user}
        isAuthenticating={isAuthenticating}
        errorMessage={sheetsError}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onOpenKioskPage={navigateToKiosk}
      />
    );
  }

  const activeNavItem = NAV_ITEMS.find((n) => n.id === view) || NAV_ITEMS[0];

  // 4. Authorized Admin Workspace
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Workspace Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col flex-1 overflow-y-auto">
          {/* Brand */}
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              AttendEase
            </span>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Active Session Switcher */}
          <div className="px-4 py-4 border-b border-slate-100">
            <label
              htmlFor="sidebar-session-select"
              className="block text-xs font-medium text-slate-500 mb-1.5"
            >
              Active Session
            </label>
            <select
              id="sidebar-session-select"
              value={activeSession.id}
              onChange={(e) => handleSelectSession(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.startTime})
                </option>
              ))}
            </select>
          </div>

          {/* Admin Navigation Links */}
          <nav className="p-3 space-y-1 flex-1" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}

            {/* Dedicated Employee Kiosk Page Launcher */}
            <div className="pt-3 mt-3 border-t border-slate-100 space-y-1.5">
              <div className="px-3 text-xs font-medium text-slate-400">Employee Terminal</div>
              <button
                type="button"
                onClick={navigateToKiosk}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50/70 hover:bg-blue-100/80 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>Open Kiosk (Same Session)</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </button>
              <a
                href="/kiosk"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>Open Kiosk in New Tab</span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              </a>
              <button
                type="button"
                onClick={handleCopyKioskUrl}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>{copiedKioskUrl ? 'Copied /kiosk URL' : 'Copy Kiosk URL'}</span>
                {copiedKioskUrl ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                )}
              </button>
            </div>
          </nav>
        </div>

        {/* Admin Account & Google Sheets Database Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Authorized Admin'}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="p-1 text-slate-400 hover:text-red-700 rounded"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="text-xs text-slate-500 truncate">{user.email}</div>
          </div>

          <button
            type="button"
            onClick={() => setAdminsModalOpen(true)}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-blue-700" />
            Authorized Admins ({authorizedAdmins.length})
          </button>

          {hasToken ? (
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <Database className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {dbInfo ? dbInfo.title : 'Google Sheets Ready'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSheetsPanelOpen(true)}
                className="w-full py-2 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Manage Sheet Database
              </button>
            </div>
          ) : (
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <div className="text-xs text-slate-500">
                Reconnect Google token to sync Sheets
              </div>
              <GoogleSignInButton
                onClick={handleSignIn}
                disabled={isAuthenticating}
                label={isAuthenticating ? 'Connecting...' : 'Reconnect Sheets'}
              />
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="no-print sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">AttendEase</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 truncate">{activeNavItem.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {hasToken && dbInfo && pendingChangesCount > 0 && (
              <button
                type="button"
                onClick={() => requestPushToSheet()}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                Sync {pendingChangesCount} to Sheet
              </button>
            )}

            <button
              type="button"
              onClick={() => setSheetsPanelOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              <span>Google Sheets</span>
            </button>
          </div>
        </header>

        {/* Subtle Non-Intrusive Toast Banner */}
        {toastMessage && (
          <div className="no-print mx-4 sm:mx-6 mt-4 p-3 rounded-lg bg-slate-900 text-white text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{toastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-slate-400 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {view === 'dashboard' && (
            <AdminDashboard
              activeSession={activeSession}
              members={members}
              recordsByKey={recordsByKey}
              activityEvents={activity}
              onUpdateStatus={(memberId, status) => applyStatusUpdate(memberId, status, 'admin_manual')}
              onUpdateNote={handleUpdateNote}
              onBulkUpdateStatus={handleBulkUpdateStatus}
              onRequestResetRecords={requestResetRecords}
              onOpenSheetsPanel={() => setSheetsPanelOpen(true)}
              onDownloadCsv={() => exportAttendanceCsv(activeSession, members, recordsByKey)}
            />
          )}

          {view === 'roster' && (
            <RosterManager
              members={members}
              onSaveMember={handleSaveMember}
              onImportMembers={handleImportMembers}
              onRequestDeleteMember={requestDeleteMember}
            />
          )}

          {view === 'sessions' && (
            <SessionScheduler
              sessions={sessions}
              activeSessionId={activeSession.id}
              onSelectSession={handleSelectSession}
              onSaveSession={handleSaveSession}
              onRequestDeleteSession={requestDeleteSession}
            />
          )}

          {view === 'badges' && <QrBadgesView members={members} />}

          {view === 'analytics' && (
            <AnalyticsView
              activeSession={activeSession}
              sessions={sessions}
              members={members}
              recordsByKey={recordsByKey}
              onQuickUpdateStatus={(memberId, status) =>
                applyStatusUpdate(memberId, status, 'admin_manual')
              }
            />
          )}
        </main>
      </div>

      {/* Google Sheets Database & Export Modal */}
      <GoogleSheetsPanel
        isOpen={sheetsPanelOpen}
        onClose={() => setSheetsPanelOpen(false)}
        user={user}
        hasToken={hasToken}
        isAuthenticating={isAuthenticating}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        dbInfo={dbInfo}
        pendingChangesCount={pendingChangesCount}
        isSyncing={isSyncing}
        lastExportUrl={lastExportUrl}
        activeSession={activeSession}
        onPullFromSheet={() => handlePullFromSheet()}
        onRequestPushToSheet={() => requestPushToSheet()}
        onRequestCreateDatabaseSheet={requestCreateDatabaseSheet}
        onConnectExistingSheet={handleConnectExistingSheet}
        onRequestExportReportSheet={requestExportReportSheet}
        onDownloadCsv={() => exportAttendanceCsv(activeSession, members, recordsByKey)}
        errorMessage={sheetsError}
      />

      {/* Authorized Admins Management Modal */}
      <AuthorizedAdminsModal
        isOpen={adminsModalOpen}
        onClose={() => setAdminsModalOpen(false)}
        authorizedAdmins={authorizedAdmins}
        currentUserEmail={user.email}
        onAddAdmin={handleAddAdmin}
        onRemoveAdmin={handleRemoveAdmin}
      />

      {/* Explicit Confirmation Modal for Google Sheets Mutations & Destructive Actions */}
      <ConfirmActionModal
        request={confirmRequest}
        isBusy={confirmBusy}
        onCancel={() => setConfirmRequest(null)}
        onConfirm={handleConfirmExecute}
      />
    </div>
  );
}
