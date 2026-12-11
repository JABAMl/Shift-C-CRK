import type {
  ActivityEvent,
  AttendanceRecord,
  AttendanceStatus,
  CheckInMethod,
  Member,
  Session,
  SheetDatabaseInfo,
} from '../types/attendance';

const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const DB_SPREADSHEET_TITLE = 'AttendEase Database';

const TAB_MEMBERS = 'Members';
const TAB_SESSIONS = 'Sessions';
const TAB_ATTENDANCE = 'Attendance';
const TAB_ACTIVITY = 'ActivityLog';
const TAB_ADMINS = 'Admins';

export class WorkspaceAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkspaceAuthError';
  }
}

async function fetchGoogleApi<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    const errText = await res.text();
    throw new WorkspaceAuthError(`Google authorization expired or missing permissions (${res.status}): ${errText}`);
  }

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Google API error (${res.status}): ${errBody}`);
  }

  return (await res.json()) as T;
}

export function extractSpreadsheetIdFromInput(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return trimmed;
}

export async function findExistingDatabaseSheet(
  accessToken: string
): Promise<SheetDatabaseInfo | null> {
  const query = encodeURIComponent(
    `name = '${DB_SPREADSHEET_TITLE}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
  );
  const data = await fetchGoogleApi<{
    files?: Array<{ id: string; name: string; webViewLink?: string }>;
  }>(`${DRIVE_API}?q=${query}&fields=files(id,name,webViewLink)&orderBy=modifiedTime desc&pageSize=1`, accessToken);

  const file = data.files?.[0];
  if (!file) return null;

  return {
    spreadsheetId: file.id,
    spreadsheetUrl: file.webViewLink || `https://docs.google.com/spreadsheets/d/${file.id}/edit`,
    title: file.name,
    lastSyncedAt: new Date().toISOString(),
  };
}

export async function createDatabaseSpreadsheet(
  accessToken: string,
  members: Member[],
  sessions: Session[],
  records: AttendanceRecord[],
  activity: ActivityEvent[],
  authorizedAdmins: string[] = []
): Promise<SheetDatabaseInfo> {
  const created = await fetchGoogleApi<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>(SHEETS_API, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: DB_SPREADSHEET_TITLE },
      sheets: [
        { properties: { title: TAB_MEMBERS, gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: TAB_SESSIONS, gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: TAB_ATTENDANCE, gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: TAB_ACTIVITY, gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: TAB_ADMINS, gridProperties: { frozenRowCount: 1 } } },
      ],
    }),
  });

  // Format header rows cleanly across all 4 tabs
  const formatRequests = created.sheets.map((s) => ({
    repeatCell: {
      range: {
        sheetId: s.properties.sheetId,
        startRowIndex: 0,
        endRowIndex: 1,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: { red: 0.059, green: 0.09, blue: 0.165 },
          textFormat: {
            foregroundColor: { red: 1, green: 1, blue: 1 },
            bold: true,
            fontSize: 10,
          },
          horizontalAlignment: 'LEFT',
          verticalAlignment: 'MIDDLE',
        },
      },
      fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
    },
  }));

  await fetchGoogleApi(`${SHEETS_API}/${created.spreadsheetId}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ requests: formatRequests }),
  });

  await syncDatabaseToSheet(
    accessToken,
    created.spreadsheetId,
    members,
    sessions,
    records,
    activity,
    authorizedAdmins
  );

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    title: DB_SPREADSHEET_TITLE,
    lastSyncedAt: new Date().toISOString(),
  };
}

export async function ensureDatabaseTabsExist(
  accessToken: string,
  spreadsheetId: string
): Promise<{ title: string; spreadsheetUrl: string }> {
  const meta = await fetchGoogleApi<{
    properties: { title: string };
    spreadsheetUrl: string;
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>(`${SHEETS_API}/${spreadsheetId}?fields=properties.title,spreadsheetUrl,sheets.properties`, accessToken);

  const existingTitles = new Set(meta.sheets.map((s) => s.properties.title));
  const requiredTabs = [TAB_MEMBERS, TAB_SESSIONS, TAB_ATTENDANCE, TAB_ACTIVITY, TAB_ADMINS];
  const missingTabs = requiredTabs.filter((t) => !existingTitles.has(t));

  if (missingTabs.length > 0) {
    await fetchGoogleApi(`${SHEETS_API}/${spreadsheetId}:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: missingTabs.map((title) => ({
          addSheet: {
            properties: {
              title,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        })),
      }),
    });
  }

  return {
    title: meta.properties.title,
    spreadsheetUrl: meta.spreadsheetUrl,
  };
}

export async function syncDatabaseToSheet(
  accessToken: string,
  spreadsheetId: string,
  members: Member[],
  sessions: Session[],
  records: AttendanceRecord[],
  activity: ActivityEvent[],
  authorizedAdmins: string[] = []
): Promise<void> {
  await ensureDatabaseTabsExist(accessToken, spreadsheetId);

  const sessionMap = new Map(sessions.map((s) => [s.id, s]));
  const memberMap = new Map(members.map((m) => [m.id, m]));

  const memberRows = [
    ['Member ID', 'Full Name', 'Email', 'Department', 'Role', 'PIN', 'Avatar URL'],
    ...members.map((m) => [
      String(m.id ?? ''),
      String(m.name ?? ''),
      String(m.email ?? ''),
      String(m.department ?? 'General'),
      String(m.role ?? 'Team Member'),
      String(m.pin ?? ''),
      String(m.avatarUrl ?? ''),
    ]),
  ];

  const sessionRows = [
    ['Session ID', 'Session Name', 'Date', 'Start Time', 'Grace Period (min)', 'Location', 'Is Active'],
    ...sessions.map((s) => [
      String(s.id ?? ''),
      String(s.name ?? ''),
      String(s.date ?? ''),
      String(s.startTime ?? ''),
      String(s.gracePeriodMinutes ?? 10),
      String(s.location ?? ''),
      s.isActive ? 'TRUE' : 'FALSE',
    ]),
  ];

  const attendanceRows = [
    [
      'Record Key',
      'Date',
      'Session ID',
      'Session Name',
      'Member ID',
      'Full Name',
      'Email',
      'Department',
      'Status',
      'Check-In Time',
      'Method',
      'Notes',
      'Updated At',
    ],
    ...records.map((r) => {
      const s = sessionMap.get(r.sessionId);
      const m = memberMap.get(r.memberId);
      return [
        String(r.key ?? ''),
        String(s?.date ?? ''),
        String(r.sessionId ?? ''),
        String(s?.name ?? ''),
        String(r.memberId ?? ''),
        String(m?.name ?? ''),
        String(m?.email ?? ''),
        String(m?.department ?? ''),
        String(r.status ?? 'absent'),
        String(r.checkInTime ?? ''),
        String(r.method ?? 'system_default'),
        String(r.notes ?? ''),
        String(r.updatedAt ?? ''),
      ];
    }),
  ];

  const activityRows = [
    ['Event ID', 'Timestamp', 'Session ID', 'Member ID', 'Member Name', 'Avatar URL', 'Action', 'Status', 'Method', 'Notes'],
    ...activity.slice(0, 150).map((e) => [
      String(e.id ?? ''),
      String(e.timestamp ?? ''),
      String(e.sessionId ?? ''),
      String(e.memberId ?? ''),
      String(e.memberName ?? ''),
      String(e.avatarUrl ?? ''),
      String(e.action ?? ''),
      String(e.status ?? 'present'),
      String(e.method ?? 'admin_manual'),
      String(e.notes ?? ''),
    ]),
  ];

  const adminRows = [
    ['Authorized Admin Email', 'Role'],
    ...authorizedAdmins.map((email) => [String(email ?? ''), 'Admin']),
  ];

  // Clear tabs before writing fresh snapshot so deleted rows are removed cleanly
  await fetchGoogleApi(`${SHEETS_API}/${spreadsheetId}/values:batchClear`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      ranges: [
        `${TAB_MEMBERS}!A:G`,
        `${TAB_SESSIONS}!A:G`,
        `${TAB_ATTENDANCE}!A:M`,
        `${TAB_ACTIVITY}!A:J`,
        `${TAB_ADMINS}!A:B`,
      ],
    }),
  });

  await fetchGoogleApi(`${SHEETS_API}/${spreadsheetId}/values:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'RAW',
      data: [
        { range: `${TAB_MEMBERS}!A1`, values: memberRows },
        { range: `${TAB_SESSIONS}!A1`, values: sessionRows },
        { range: `${TAB_ATTENDANCE}!A1`, values: attendanceRows },
        { range: `${TAB_ACTIVITY}!A1`, values: activityRows },
        { range: `${TAB_ADMINS}!A1`, values: adminRows },
      ],
    }),
  });
}

export async function loadDatabaseFromSheet(
  accessToken: string,
  spreadsheetId: string
): Promise<{
  info: SheetDatabaseInfo;
  members: Member[];
  sessions: Session[];
  records: AttendanceRecord[];
  activity: ActivityEvent[];
  authorizedAdmins: string[];
  isEmptySheet: boolean;
}> {
  const meta = await fetchGoogleApi<{
    properties: { title: string };
    spreadsheetUrl: string;
    sheets: Array<{ properties: { title: string } }>;
  }>(`${SHEETS_API}/${spreadsheetId}?fields=properties.title,spreadsheetUrl,sheets.properties.title`, accessToken);

  const tabTitles = new Set(meta.sheets.map((s) => s.properties.title));
  const rangesToFetch: string[] = [];
  if (tabTitles.has(TAB_MEMBERS)) rangesToFetch.push(`${TAB_MEMBERS}!A2:G1000`);
  if (tabTitles.has(TAB_SESSIONS)) rangesToFetch.push(`${TAB_SESSIONS}!A2:G1000`);
  if (tabTitles.has(TAB_ATTENDANCE)) rangesToFetch.push(`${TAB_ATTENDANCE}!A2:M2000`);
  if (tabTitles.has(TAB_ACTIVITY)) rangesToFetch.push(`${TAB_ACTIVITY}!A2:J500`);
  if (tabTitles.has(TAB_ADMINS)) rangesToFetch.push(`${TAB_ADMINS}!A2:B100`);

  const info: SheetDatabaseInfo = {
    spreadsheetId,
    spreadsheetUrl: meta.spreadsheetUrl,
    title: meta.properties.title,
    lastSyncedAt: new Date().toISOString(),
  };

  if (rangesToFetch.length === 0) {
    return {
      info,
      members: [],
      sessions: [],
      records: [],
      activity: [],
      authorizedAdmins: [],
      isEmptySheet: true,
    };
  }

  const queryRanges = rangesToFetch.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  const batchRes = await fetchGoogleApi<{
    valueRanges?: Array<{ range: string; values?: string[][] }>;
  }>(`${SHEETS_API}/${spreadsheetId}/values:batchGet?${queryRanges}`, accessToken);

  const byTab = new Map<string, string[][]>();
  (batchRes.valueRanges || []).forEach((vr) => {
    const tabName = vr.range.split('!')[0].replace(/^'|'$/g, '');
    byTab.set(tabName, vr.values || []);
  });

  const members: Member[] = (byTab.get(TAB_MEMBERS) || [])
    .filter((row) => row[0] && row[1])
    .map((row) => ({
      id: row[0],
      name: row[1],
      email: row[2] || '',
      department: row[3] || 'General',
      role: row[4] || 'Member',
      pin: row[5] || '0000',
      avatarUrl: row[6] || undefined,
    }));

  const sessions: Session[] = (byTab.get(TAB_SESSIONS) || [])
    .filter((row) => row[0] && row[1])
    .map((row) => ({
      id: row[0],
      name: row[1],
      date: row[2] || new Date().toISOString().slice(0, 10),
      startTime: row[3] || '09:00',
      gracePeriodMinutes: Number(row[4] || 10),
      location: row[5] || 'Main Hall',
      isActive: row[6] === 'TRUE',
    }));

  const records: AttendanceRecord[] = (byTab.get(TAB_ATTENDANCE) || [])
    .filter((row) => row[0] && row[2] && row[4])
    .map((row) => ({
      key: row[0],
      sessionId: row[2],
      memberId: row[4],
      status: (row[8] as AttendanceStatus) || 'absent',
      checkInTime: row[9] || null,
      method: (row[10] as CheckInMethod) || 'system_default',
      notes: row[11] || '',
      updatedAt: row[12] || new Date().toISOString(),
    }));

  const activity: ActivityEvent[] = (byTab.get(TAB_ACTIVITY) || [])
    .filter((row) => row[0] && row[3])
    .map((row) => ({
      id: row[0],
      timestamp: row[1] || new Date().toISOString(),
      sessionId: row[2] || '',
      memberId: row[3],
      memberName: row[4] || row[3],
      avatarUrl: row[5] || undefined,
      action: row[6] || 'Updated status',
      status: (row[7] as AttendanceStatus) || 'present',
      method: (row[8] as CheckInMethod) || 'admin_manual',
      notes: row[9] || undefined,
    }));

  const authorizedAdmins: string[] = (byTab.get(TAB_ADMINS) || [])
    .map((row) => (row[0] || '').trim().toLowerCase())
    .filter((email) => email.includes('@'));

  const isEmptySheet = members.length === 0 && sessions.length === 0;
  return { info, members, sessions, records, activity, authorizedAdmins, isEmptySheet };
}

export async function createFormattedExportSpreadsheet(
  accessToken: string,
  session: Session,
  members: Member[],
  recordsByKey: Record<string, AttendanceRecord>
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; title: string }> {
  const reportTitle = `AttendEase Report — ${session.name} (${session.date})`;

  const created = await fetchGoogleApi<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>(SHEETS_API, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: reportTitle },
      sheets: [
        {
          properties: {
            title: 'Attendance Records',
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            title: 'Summary & Metrics',
            gridProperties: { frozenRowCount: 1 },
          },
        },
      ],
    }),
  });

  const recordsSheetId = created.sheets[0].properties.sheetId;
  const summarySheetId = created.sheets[1].properties.sheetId;

  const totalRoster = members.length;
  let presentCount = 0;
  let lateCount = 0;
  let excusedCount = 0;
  let absentCount = 0;

  const deptStats = new Map<string, { total: number; present: number; late: number; excused: number; absent: number }>();

  const attendanceRows = [
    ['Date', 'Session', 'Member ID', 'Full Name', 'Email', 'Department', 'Status', 'Check-In Time', 'Method', 'Notes'],
    ...members.map((member) => {
      const rec = recordsByKey[`${session.id}::${member.id}`];
      const status: AttendanceStatus = rec?.status || 'absent';

      if (status === 'present') presentCount++;
      else if (status === 'late') lateCount++;
      else if (status === 'excused') excusedCount++;
      else absentCount++;

      const currentDept = deptStats.get(member.department) || {
        total: 0,
        present: 0,
        late: 0,
        excused: 0,
        absent: 0,
      };
      currentDept.total++;
      currentDept[status]++;
      deptStats.set(member.department, currentDept);

      return [
        session.date,
        session.name,
        member.id,
        member.name,
        member.email,
        member.department,
        status.toUpperCase(),
        rec?.checkInTime || '--',
        rec?.method || 'system_default',
        rec?.notes || '',
      ];
    }),
  ];

  const attended = presentCount + lateCount;
  const turnoutRate = totalRoster > 0 ? Math.round((attended / totalRoster) * 1000) / 10 : 0;
  const punctualityScore = attended > 0 ? Math.round((presentCount / attended) * 1000) / 10 : 0;

  const summaryRows: string[][] = [
    ['Metric', 'Value', 'Notes'],
    ['Session Name', session.name, `Location: ${session.location}`],
    ['Session Date & Start', `${session.date} · ${session.startTime}`, `Grace Period: ${session.gracePeriodMinutes} min`],
    ['Total Roster', String(totalRoster), 'Registered team members'],
    ['Present (On-Time)', String(presentCount), 'Checked in before grace cutoff'],
    ['Late', String(lateCount), 'Checked in past grace cutoff'],
    ['Excused', String(excusedCount), 'Approved leave or remote attendance'],
    ['Absent', String(absentCount), 'No check-in recorded'],
    ['Turnout Rate', `${turnoutRate}%`, '(Present + Late) / Total Roster'],
    ['Punctuality Score', `${punctualityScore}%`, 'Present / (Present + Late)'],
    ['', '', ''],
    ['Department Breakdown', 'Turnout %', 'Present / Late / Excused / Absent'],
    ...Array.from(deptStats.entries()).map(([dept, stats]) => {
      const deptTurnout = stats.total > 0 ? Math.round(((stats.present + stats.late) / stats.total) * 1000) / 10 : 0;
      return [
        dept,
        `${deptTurnout}%`,
        `${stats.present} Present · ${stats.late} Late · ${stats.excused} Excused · ${stats.absent} Absent`,
      ];
    }),
  ];

  await fetchGoogleApi(`${SHEETS_API}/${created.spreadsheetId}/values:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: [
        { range: "'Attendance Records'!A1", values: attendanceRows },
        { range: "'Summary & Metrics'!A1", values: summaryRows },
      ],
    }),
  });

  // Apply header styling, column widths, and section header styling via batchUpdate
  await fetchGoogleApi(`${SHEETS_API}/${created.spreadsheetId}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        // Style Attendance Records header row
        {
          repeatCell: {
            range: { sheetId: recordsSheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 10 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.059, green: 0.09, blue: 0.165 },
                textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true, fontSize: 10 },
                horizontalAlignment: 'LEFT',
                verticalAlignment: 'MIDDLE',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
          },
        },
        // Style Summary & Metrics top header row
        {
          repeatCell: {
            range: { sheetId: summarySheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 3 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.114, green: 0.306, blue: 0.847 },
                textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true, fontSize: 10 },
                horizontalAlignment: 'LEFT',
                verticalAlignment: 'MIDDLE',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
          },
        },
        // Style Department Breakdown subheader row (row index 11)
        {
          repeatCell: {
            range: { sheetId: summarySheetId, startRowIndex: 11, endRowIndex: 12, startColumnIndex: 0, endColumnIndex: 3 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.059, green: 0.09, blue: 0.165 },
                textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true, fontSize: 10 },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        },
        // Auto resize columns
        {
          autoResizeDimensions: {
            dimensions: { sheetId: recordsSheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 10 },
          },
        },
        {
          autoResizeDimensions: {
            dimensions: { sheetId: summarySheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 3 },
          },
        },
      ],
    }),
  });

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    title: reportTitle,
  };
}
