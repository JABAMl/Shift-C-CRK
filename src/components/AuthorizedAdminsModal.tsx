import { useState } from 'react';
import { ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';

interface AuthorizedAdminsModalProps {
  isOpen: boolean;
  onClose: () => void;
  authorizedAdmins: string[];
  currentUserEmail: string | null | undefined;
  onAddAdmin: (email: string) => void;
  onRemoveAdmin: (email: string) => void;
}

export function AuthorizedAdminsModal({
  isOpen,
  onClose,
  authorizedAdmins,
  currentUserEmail,
  onAddAdmin,
  onRemoveAdmin,
}: AuthorizedAdminsModalProps) {
  const [newEmail, setNewEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = newEmail.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError('Enter a valid Google email address.');
      return;
    }
    if (authorizedAdmins.some((a) => a.toLowerCase() === normalized)) {
      setError('This email is already an authorized administrator.');
      return;
    }
    setError(null);
    onAddAdmin(normalized);
    setNewEmail('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admins-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-blue-700" />
            <div>
              <h3 id="admins-modal-title" className="text-sm font-semibold text-slate-900">
                Authorized Administrators
              </h3>
              <p className="text-xs text-slate-500">
                Only listed Google accounts can access the Admin Dashboard
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authorized admins modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <form onSubmit={handleAdd} className="flex gap-2">
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Admin
            </button>
          </form>

          {error && <div className="text-xs text-red-700">{error}</div>}

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-60 overflow-y-auto">
            {authorizedAdmins.map((email) => {
              const isSelf =
                currentUserEmail &&
                email.toLowerCase() === currentUserEmail.toLowerCase();
              const canRemove = authorizedAdmins.length > 1 && !isSelf;

              return (
                <div
                  key={email}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{email}</div>
                    {isSelf && <div className="text-slate-500">Current signed-in admin</div>}
                  </div>
                  {canRemove && (
                    <button
                      type="button"
                      onClick={() => onRemoveAdmin(email)}
                      aria-label={`Remove ${email}`}
                      className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
