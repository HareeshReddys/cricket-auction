import { ArrowUpRight } from "lucide-react";
import { brand } from "./brand";
import { route } from "./client";

function Instagram({ size }: { size: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>; }
function Facebook({ size }: { size: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 22v-9h3l.5-4H14V7c0-1.2.4-2 2-2h2V1.5C17.3 1.3 16.2 1 15 1c-3.1 0-5 1.9-5 5v3H7v4h3v9z" /></svg>; }
function Youtube({ size }: { size: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" /><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none" /></svg>; }

export default function SocialFooter() {
  return (
    <footer className="creator-footer platform-footer">
      <div className="platform-footer-main"><div className="platform-footer-about"><h2>{brand.dashboardName}</h2><p>Player registrations, team auctions and live results.<br/>Everything your next tournament needs.</p><a href={'tel:'+brand.supportPhone}>{brand.supportPhoneDisplay}</a>{brand.supportEmail && <a href={'mailto:'+brand.supportEmail}>{brand.supportEmail}</a>}</div><nav className="platform-footer-links" aria-label="Explore the platform"><h3>Explore</h3><a href={route('/')}>Home</a><a href={route('/dashboard')}>Organizer dashboard</a><a href={route('/register')}>Tournaments & registration</a><a href={route('/live')}>Live auctions</a><a href={route('/contact')}>Contact us</a></nav><div className="platform-footer-help"><h3>Let’s build your next tournament.</h3><p>Have a question about registrations, teams or your next auction?</p><a href={route('/?section=payments')}>How payments work <ArrowUpRight size={14}/></a><a href={route('/contact')}>Talk to us <ArrowUpRight size={14}/></a><a href={route('/login')}>Admin / Owner login <ArrowUpRight size={14}/></a><a href={route('/account')}>Account settings <ArrowUpRight size={14}/></a></div></div>
      <div className="platform-footer-bottom">
      <div><span className="creator-kicker">CRICKET. COMMUNITY. UPDATES.</span><strong>{brand.name}<span>© {new Date().getFullYear()}</span></strong><p>{brand.handle} · {brand.tagline}</p></div>
      <nav className="creator-social-links" aria-label={"Follow " + brand.name}>
        <a href={brand.instagram} target="_blank" rel="noopener noreferrer"><Instagram size={18} /><span>Follow on Instagram</span><ArrowUpRight size={14} /></a>
        <a href={brand.youtube} target="_blank" rel="noopener noreferrer"><Youtube size={18} /><span>Subscribe on YouTube</span><ArrowUpRight size={14} /></a>
        <a href={brand.facebook} target="_blank" rel="noopener noreferrer"><Facebook size={18} /><span>Follow on Facebook</span><ArrowUpRight size={14} /></a>
      </nav>
      </div>
    </footer>
  );
}
