import type { User } from 'firebase/auth';
import { Lock, LogOut, ScanLine, ShieldAlert } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AdminAuthGateProps {
  user: User | null;
  isAuthenticating: boolean;
  errorMessage: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenKioskPage: () => void;
}

export function AdminAuthGate({
  user,
  isAuthenticating,
  errorMessage,
  onSignIn,
  onSignOut,
  onOpenKioskPage,
}: AdminAuthGateProps) {
  const isDenied = Boolean(user);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div
            className={`inline-flex items-center justify-center h-12 w-12 rounded-xl mx-auto ${
              isDenied ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'
            }`}
          >
            {isDenied ? <ShieldAlert className="h-6 w-6" /> : <Lock className="h-6 w-6" />}
          </div>
          <div className="text-xs font-semibold text-slate-500">AttendEase</div>
          <h1 className="text-xl font-bold text-slate-900">
            {isDenied ? 'Authorized Admin Required' : 'Admin Portal Sign-In'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isDenied
              ? `The signed-in account (${user?.email}) is not listed as an authorized AttendEase administrator.`
              : 'Sign in with an authorized Google account to access the attendance dashboard, roster, reports, and Google Sheets database.'}
          </p>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {errorMessage}
          </div>
        )}

        <div className="flex flex-col items-center gap-3">
          {isDenied ? (
            <button
              type="button"
              onClick={onSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Sign out and switch account
            </button>
          ) : (
            <div className="w-full flex justify-center">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isAuthenticating}
                label={isAuthenticating ? 'Verifying account...' : 'Sign in with Google'}
              />
            </div>
          )}
        </div>

        <div className="pt-5 border-t border-slate-200 text-center space-y-2.5">
          <div className="text-xs text-slate-500">Looking to clock in for a session?</div>
          <button
            type="button"
            onClick={onOpenKioskPage}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
          >
            <ScanLine className="h-4 w-4" />
            Open Employee Clock-In Kiosk
          </button>
        </div>
      </div>
    </div>
  );
}
