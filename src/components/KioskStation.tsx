import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  Delete,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AttendanceStatus,
  CheckInMethod,
  Member,
  Session,
  SheetDatabaseInfo,
} from '../types/attendance';
import { playCheckInChime } from '../utils/sound';
import { MemberAvatar } from './MemberAvatar';

interface KioskStationProps {
  activeSession: Session;
  members: Member[];
  dbInfo: SheetDatabaseInfo | null;
  hasToken: boolean;
  isConnectingSheets: boolean;
  isSyncingSheets: boolean;
  onConnectSheets: () => Promise<void>;
  onCheckIn: (
    memberId: string,
    method: CheckInMethod
  ) => Promise<{ status: AttendanceStatus; time: string; syncedToSheet: boolean; error?: string }>;
  onEvaluateStatus: () => { status: AttendanceStatus; time: string };
  onNavigateToAdmin: () => void;
}

export function KioskStation({
  activeSession,
  members,
  dbInfo,
  hasToken,
  isConnectingSheets,
  isSyncingSheets,
  onConnectSheets,
  onCheckIn,
  onEvaluateStatus,
  onNavigateToAdmin,
}: KioskStationProps) {
  const [pinInput, setPinInput] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [now, setNow] = useState(() => new Date());

  const [pendingCheckIn, setPendingCheckIn] = useState<{
    member: Member;
    status: AttendanceStatus;
    time: string;
  } | null>(null);

  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    member?: Member;
    status?: AttendanceStatus;
    time?: string;
    syncedToSheet?: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const triggerCelebration = (status: AttendanceStatus) => {
    if (soundEnabled) {
      playCheckInChime(status === 'late' ? 'late' : 'present');
    }
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReducedMotion) {
      confetti({
        particleCount: status === 'late' ? 40 : 75,
        spread: 65,
        origin: { y: 0.6 },
      });
    }
  };

  const executeCheckIn = async (member: Member) => {
    const result = await onCheckIn(member.id, 'kiosk_pin');
    triggerCelebration(result.status);
    setPinInput('');
    setPendingCheckIn(null);

    if (result.error) {
      setFeedback({
        kind: 'error',
        message: `Checked in locally, but Google Sheets sync failed: ${result.error}`,
      });
      return;
    }

    const baseMsg =
      result.status === 'late'
        ? `Checked in past ${activeSession.gracePeriodMinutes}m grace window`
        : 'Checked in on time';

    setFeedback({
      kind: 'success',
      member,
      status: result.status,
      time: result.time,
      syncedToSheet: result.syncedToSheet,
      message: result.syncedToSheet
        ? `${baseMsg} · Saved to Google Sheets`
        : `${baseMsg} · Saved locally`,
    });
  };

  const handlePinSubmit = async (inputVal = pinInput) => {
    const cleaned = inputVal.trim().toUpperCase();
    if (!cleaned) return;

    const matched = members.find(
      (m) =>
        m.pin === cleaned ||
        m.id.toUpperCase() === cleaned ||
        m.id.toUpperCase() === `EMP-${cleaned}`
    );

    if (!matched) {
      if (soundEnabled) playCheckInChime('error');
      setFeedback({
        kind: 'error',
        message: `No member matched PIN or ID "${cleaned}".`,
      });
      return;
    }

    // If Google Sheets is connected, confirm before mutating the user's Google Sheet
    if (hasToken && dbInfo) {
      const preview = onEvaluateStatus();
      setPendingCheckIn({
        member: matched,
        status: preview.status,
        time: preview.time,
      });
      return;
    }

    await executeCheckIn(matched);
  };

  const appendPinDigit = (digit: string) => {
    setPinInput((prev) => (prev.length >= 10 ? prev : prev + digit));
  };

  // Support physical keyboard entry for fast PIN / ID check-in
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (pendingCheckIn) {
        if (e.key === 'Enter' && !isSyncingSheets) {
          e.preventDefault();
          executeCheckIn(pendingCheckIn.member);
        } else if (e.key === 'Escape' && !isSyncingSheets) {
          setPendingCheckIn(null);
        }
        return;
      }

      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (/^\d$/.test(e.key)) {
        appendPinDigit(e.key);
      } else if (e.key === 'Backspace') {
        setPinInput((prev) => prev.slice(0, -1));
      } else if (e.key === 'Escape') {
        setPinInput('');
      } else if (e.key === 'Enter') {
        handlePinSubmit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 sm:p-8">
      <div className="w-full max-w-3xl mx-auto space-y-6 my-auto">
        {/* Standalone Kiosk Header */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-blue-700">
                AttendEase Employee Clock-In
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-0.5">{activeSession.name}</h1>
              <p className="text-xs text-slate-500 mt-1">
                {activeSession.date} · Start {activeSession.startTime} ·{' '}
                {activeSession.gracePeriodMinutes}m grace · {activeSession.location}
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="px-4 py-2.5 bg-slate-900 text-white rounded-xl font-mono tabular-nums text-lg font-semibold tracking-tight">
                {now.toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </div>

              <button
                type="button"
                onClick={() => setSoundEnabled((s) => !s)}
                aria-label={soundEnabled ? 'Mute check-in chime' : 'Unmute check-in chime'}
                className="p-2.5 text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors"
              >
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-400" />
                )}
              </button>
            </div>
          </div>

          {/* Google Sheets Sync Status Bar */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            {hasToken && dbInfo ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700 font-medium">
                <FileSpreadsheet className="h-4 w-4 shrink-0" />
                <span>
                  Google Sheets Sync Ready: <strong className="font-semibold">{dbInfo.title}</strong>
                </span>
              </div>
            ) : (
              <>
                <div className="text-xs text-slate-500">
                  {dbInfo
                    ? `Sheet linked (${dbInfo.title}) — sign in on this terminal to save check-ins straight to Google Sheets.`
                    : 'Connect Google Sheets on this terminal to save PIN check-ins directly to your spreadsheet.'}
                </div>
                <button
                  type="button"
                  onClick={onConnectSheets}
                  disabled={isConnectingSheets}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  <span>{isConnectingSheets ? 'Connecting...' : 'Connect Google Sheets'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Live Feedback Banner */}
        {feedback && (
          <div
            role="status"
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              feedback.kind === 'success'
                ? feedback.status === 'late'
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-emerald-50 border-emerald-200'
                : 'bg-red-50 border-red-200'
            }`}
          >
            {feedback.kind === 'success' && feedback.member ? (
              <div className="flex items-center gap-3.5">
                <MemberAvatar
                  name={feedback.member.name}
                  avatarUrl={feedback.member.avatarUrl}
                  size="lg"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`h-4 w-4 ${
                        feedback.status === 'late' ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    />
                    <span className="text-base font-bold text-slate-900">
                      Welcome, {feedback.member.name}
                    </span>
                  </div>
                  <div className="text-xs text-slate-700 mt-0.5">
                    {feedback.message} ·{' '}
                    <span className="font-mono tabular-nums font-medium">{feedback.time}</span> ·{' '}
                    <span>{feedback.member.department}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-sm font-medium text-red-800">{feedback.message}</div>
            )}

            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 self-start sm:self-center whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* PIN / Member ID Numpad */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 max-w-md mx-auto space-y-5">
          <div className="text-center space-y-1">
            <div className="inline-flex items-center justify-center h-10 w-10 rounded-lg bg-blue-50 text-blue-700 mb-1">
              <KeyRound className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">PIN / Member ID Numpad</h2>
            <p className="text-xs text-slate-500">
              Enter your 4-digit PIN (e.g. 1011, 1022, 1033) or numeric Member ID (101–110)
            </p>
          </div>

          <div className="bg-slate-900 text-white rounded-xl p-4 text-center font-mono text-2xl tracking-[0.25em] min-h-[60px] flex items-center justify-center">
            {pinInput || (
              <span className="text-slate-500 text-sm tracking-normal">Enter PIN or ID</span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => appendPinDigit(digit)}
                className="h-14 text-xl font-semibold font-mono bg-slate-50 hover:bg-slate-100 active:bg-slate-200 text-slate-900 border border-slate-200 rounded-xl transition-colors"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPinInput('')}
              className="h-14 text-xs font-semibold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl transition-colors"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => appendPinDigit('0')}
              className="h-14 text-xl font-semibold font-mono bg-slate-50 hover:bg-slate-100 active:bg-slate-200 text-slate-900 border border-slate-200 rounded-xl transition-colors"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => setPinInput((p) => p.slice(0, -1))}
              aria-label="Backspace"
              className="h-14 flex items-center justify-center bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl transition-colors"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => handlePinSubmit()}
            disabled={!pinInput.trim() || isSyncingSheets}
            className="w-full py-3.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-xl transition-colors"
          >
            {isSyncingSheets ? 'Saving to Google Sheets...' : 'Clock In'}
          </button>
        </div>
      </div>

      {/* Confirmation Dialog for saving Kiosk PIN Check-In to Google Sheets */}
      {pendingCheckIn && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="kiosk-confirm-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 id="kiosk-confirm-title" className="text-sm font-semibold text-slate-900">
                Confirm Clock-In & Save to Google Sheets
              </h3>
              <button
                type="button"
                onClick={() => setPendingCheckIn(null)}
                disabled={isSyncingSheets}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <MemberAvatar
                  name={pendingCheckIn.member.name}
                  avatarUrl={pendingCheckIn.member.avatarUrl}
                  size="lg"
                />
                <div>
                  <div className="text-base font-bold text-slate-900">
                    {pendingCheckIn.member.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    <span className="font-mono">{pendingCheckIn.member.id}</span> ·{' '}
                    {pendingCheckIn.member.department}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1 font-mono">
                <div>
                  Status: {pendingCheckIn.status === 'late' ? 'LATE' : 'PRESENT (On-Time)'}
                </div>
                <div>Time: {pendingCheckIn.time}</div>
                <div>Session: {activeSession.name}</div>
                <div>Google Sheet: {dbInfo?.title} (Attendance & ActivityLog tabs)</div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-slate-50 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPendingCheckIn(null)}
                disabled={isSyncingSheets}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeCheckIn(pendingCheckIn.member)}
                disabled={isSyncingSheets}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                {isSyncingSheets ? 'Saving...' : 'Confirm & Save to Sheet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discrete Admin Access Footer */}
      <footer className="mt-8 text-center">
        <button
          type="button"
          onClick={onNavigateToAdmin}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-700 transition-colors"
        >
          <Lock className="h-3.5 w-3.5" />
          <span>Authorized Admin Sign-In</span>
        </button>
      </footer>
    </div>
  );
}
