import { ArrowUpRight } from "lucide-react";
import { brand } from "./brand";

function Instagram({ size }: { size: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>; }
function Facebook({ size }: { size: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 22v-9h3l.5-4H14V7c0-1.2.4-2 2-2h2V1.5C17.3 1.3 16.2 1 15 1c-3.1 0-5 1.9-5 5v3H7v4h3v9z" /></svg>; }
function Youtube({ size }: { size: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" /><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none" /></svg>; }

export default function SocialFooter() {
  return (
    <footer className="creator-footer">
      <div><span className="creator-kicker">CRICKET. COMMUNITY. UPDATES.</span><strong>{brand.name}<span>© {new Date().getFullYear()}</span></strong><p>{brand.handle} · {brand.tagline}</p></div>
      <nav aria-label={"Follow " + brand.name}>
        <a href={brand.instagram} target="_blank" rel="noopener noreferrer"><Instagram size={18} /><span>Follow on Instagram</span><ArrowUpRight size={14} /></a>
        <a href={brand.youtube} target="_blank" rel="noopener noreferrer"><Youtube size={18} /><span>Subscribe on YouTube</span><ArrowUpRight size={14} /></a>
        <a href={brand.facebook} target="_blank" rel="noopener noreferrer"><Facebook size={18} /><span>Follow on Facebook</span><ArrowUpRight size={14} /></a>
      </nav>
    </footer>
  );
}
