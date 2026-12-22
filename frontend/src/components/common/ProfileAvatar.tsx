import { useState } from 'react';

interface ProfileAvatarProps {
  src?: string | null;
  name: string;
  initials?: string;
  className?: string;
}

export default function ProfileAvatar({ src, name, initials, className = '' }: ProfileAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const fallbackInitials = initials || name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?';

  return (
    <div
      aria-label={name}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-slate-600 ${className}`}
    >
      {src && failedSrc !== src ? (
        <img
          src={src}
          alt={name}
          className="absolute inset-0 size-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span aria-hidden="true">{fallbackInitials}</span>
      )}
    </div>
  );
}
