import { useEffect, useState } from 'react';

export function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  const segments = raw.split('/').filter(Boolean).map(decodeURIComponent);
  if (!segments.length) return { name: 'dashboard', params: [] };
  return { name: segments[0], params: segments.slice(1) };
}

export function hashTarget(path) {
  return path.startsWith('#') ? path : `#/${String(path).replace(/^\/+/, '')}`;
}

export function useHashRoute() {
  const [route, setRoute] = useState(parseHash);

  useEffect(() => {
    const onChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}
