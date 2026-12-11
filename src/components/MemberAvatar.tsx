import { useState } from 'react';

interface MemberAvatarProps {
  name: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-base',
};

const PALETTE = [
  'bg-slate-800 text-white',
  'bg-blue-700 text-white',
  'bg-emerald-700 text-white',
  'bg-amber-700 text-white',
  'bg-cyan-700 text-white',
  'bg-indigo-700 text-white',
];

function getInitials(name: string): string {
  const safeName = (name || '').trim();
  if (!safeName) return '?';
  const parts = safeName.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getToneIndex(name: string): number {
  const safeName = name || '';
  let sum = 0;
  for (let i = 0; i < safeName.length; i++) {
    sum += safeName.charCodeAt(i);
  }
  return sum % PALETTE.length;
}

export function MemberAvatar({ name, avatarUrl, size = 'md' }: MemberAvatarProps) {
  const [imgError, setImgError] = useState(false);

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${SIZE_CLASSES[size]} rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${SIZE_CLASSES[size]} ${PALETTE[getToneIndex(name)]} rounded-lg flex items-center justify-center font-semibold tracking-tight shrink-0 select-none`}
    >
      {getInitials(name)}
    </div>
  );
}
