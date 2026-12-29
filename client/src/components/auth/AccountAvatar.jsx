import { useState } from 'react';

function avatarSource(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    const url = new URL(value, window.location.origin);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
      && [window.location.origin, 'https://lh3.googleusercontent.com'].includes(url.origin)) return url.href;
  } catch {
    // Missing or invalid profile images keep the existing initials.
  }
  return null;
}

export default function AccountAvatar({ name, avatar }) {
  const [failed, setFailed] = useState(null);
  const source = avatarSource(avatar);
  const initials = (name || '?').split(' ').map((part) => part[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
  return (
    <span className="studio-avatar" aria-hidden="true">
      {source && source !== failed
        ? <img src={source} alt="" width="30" height="30" referrerPolicy="no-referrer" onError={() => setFailed(source)} />
        : initials}
    </span>
  );
}
