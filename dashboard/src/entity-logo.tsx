import { useEffect, useState } from 'react';
import { API } from './client';
export function imageSrc(src: string | undefined) { return !src ? '' : /^https?:\/\//.test(src) ? src : API + src; }
export default function EntityLogo({ src, name, className = '' }: { src?: string; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  return <span className={'entity-logo ' + className}>{src && !failed ? <img src={imageSrc(src)} alt={name + ' logo'} loading="lazy" onError={() => setFailed(true)} /> : <span aria-label={name}>{initials}</span>}</span>;
}
