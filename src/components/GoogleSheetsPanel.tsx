import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  LogOut,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import type { Session, SheetDatabaseInfo } from '../types/attendance';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleSheetsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  hasToken: boolean;
  isAuthenticating: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  dbInfo: SheetDatabaseInfo | null;
  pendingChangesCount: number;
  isSyncing: boolean;
  lastExportUrl: { url: string; title: string } | null;
  activeSession: Session;
  onPullFromSheet: () => Promise<void>;
  onRequestPushToSheet: () => void;
  onRequestCreateDatabaseSheet: () => void;
  onConnectExistingSheet: (idOrUrl: string) => Promise<void>;
  onRequestExportReportSheet: () => void;
  onDownloadCsv: () => void;
  errorMessage: string | null;
}

export function GoogleSheetsPanel({
  isOpen,
  onClose,
  user,
  hasToken,
  isAuthenticating,
  onSignIn,
  onSignOut,
  dbInfo,
  pendingChangesCount,
  isSyncing,
  lastExportUrl,
  activeSession,
  onPullFromSheet,
  onRequestPushToSheet,
  onRequestCreateDatabaseSheet,
  onConnectExistingSheet,
  onRequestExportReportSheet,
  onDownloadCsv,
  errorMessage,
}: GoogleSheetsPanelProps) {
  const [customSheetInput, setCustomSheetInput] = useState('');

  if (!isOpen) return null;

  const isConnected = Boolean(user && hasToken);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-panel-title"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 id="sheets-panel-title" className="text-base font-semibold text-slate-900">
                Google Sheets Database & Reports
              </h2>
              <p className="text-xs text-slate-500">
                Store roster, sessions, and live attendance directly in Google Sheets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Sheets panel"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto">
          {errorMessage && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {errorMessage}
            </div>
          )}

          {/* Account Authentication Section */}
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {isConnected ? (
              <>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-emerald-700">Google Account Connected</div>
                  <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                    {user?.displayName || 'Workspace Admin'}
                  </div>
                  <div className="text-xs text-slate-500 truncate">{user?.email}</div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </>
            ) : (
              <>
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Connect Google Sheets
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Sign in with Google to use Google Sheets as your live database and export formatted reports.
                  </div>
                </div>
                <GoogleSignInButton
                  onClick={onSignIn}
                  disabled={isAuthenticating}
                  label={isAuthenticating ? 'Connecting...' : 'Sign in with Google'}
                />
              </>
            )}
          </div>

          {/* Live Google Sheets Database */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Live Google Sheet Database
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Maintains 4 structured tabs: Members, Sessions, Attendance, and ActivityLog.
                </p>
              </div>
              {pendingChangesCount > 0 && (
                <span className="text-xs font-mono font-medium text-amber-700 whitespace-nowrap">
                  {pendingChangesCount} pending local {pendingChangesCount === 1 ? 'change' : 'changes'}
                </span>
              )}
            </div>

            {dbInfo ? (
              <div className="p-4 rounded-lg border border-slate-200 bg-white space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {dbInfo.title}
                    </div>
                    <div className="text-xs text-slate-500 font-mono truncate mt-0.5">
                      ID: {dbInfo.spreadsheetId}
                    </div>
                    {dbInfo.lastSyncedAt && (
                      <div className="text-xs text-slate-500 mt-0.5">
                        Last synced: {new Date(dbInfo.lastSyncedAt).toLocaleTimeString()}
                      </div>
                    )}
                  </div>
                  <a
                    href={dbInfo.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    Open Sheet
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={!isConnected || isSyncing}
                    onClick={onPullFromSheet}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    Load from Google Sheet
                  </button>
                  <button
                    type="button"
                    disabled={!isConnected || isSyncing}
                    onClick={onRequestPushToSheet}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <UploadCloud className="h-3.5 w-3.5" />
                    Sync Changes to Sheet
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 space-y-3">
                <p className="text-xs text-slate-600">
                  No Google Sheet database linked yet. Create a fresh <span className="font-semibold text-slate-800">AttendEase Database</span> spreadsheet in your Drive, or paste an existing Google Sheet URL/ID below.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!isConnected || isSyncing}
                    onClick={onRequestCreateDatabaseSheet}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Initialize AttendEase Database Sheet
                  </button>
                </div>
              </div>
            )}

            {/* Connect Existing Spreadsheet */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customSheetInput.trim() && isConnected) {
                  onConnectExistingSheet(customSheetInput.trim());
                  setCustomSheetInput('');
                }
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <Link2 className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customSheetInput}
                  onChange={(e) => setCustomSheetInput(e.target.value)}
                  placeholder="Paste existing Google Sheet URL or Spreadsheet ID..."
                  disabled={!isConnected || isSyncing}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 disabled:bg-slate-50 disabled:text-slate-400"
                />
              </div>
              <button
                type="submit"
                disabled={!isConnected || isSyncing || !customSheetInput.trim()}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                Connect Sheet
              </button>
            </form>
          </div>

          <hr className="border-slate-200" />

          {/* Formatted Multi-Tab Report & Offline CSV Export */}
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Session Export — {activeSession.name}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Generates a formatted multi-tab Google Spreadsheet with Attendance Records and Summary & Metrics, or downloads an instant offline CSV backup.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!isConnected || isSyncing}
                onClick={onRequestExportReportSheet}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Export Formatted Google Sheet
              </button>

              <button
                type="button"
                onClick={onDownloadCsv}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Download Offline CSV
              </button>
            </div>

            {lastExportUrl && (
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="text-xs text-emerald-900 min-w-0 truncate">
                  Created report: <span className="font-semibold">{lastExportUrl.title}</span>
                </div>
                <a
                  href={lastExportUrl.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-white border border-emerald-300 rounded-md hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Open in Google Sheets
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
