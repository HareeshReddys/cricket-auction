import { ArrowUpRight, Mail, Phone } from "lucide-react";
import { brand } from "./brand";
import { route } from "./client";
import "./social-footer.css";

function Instagram({ size }: { size: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>; }
function Facebook({ size }: { size: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 22v-9h3l.5-4H14V7c0-1.2.4-2 2-2h2V1.5C17.3 1.3 16.2 1 15 1c-3.1 0-5 1.9-5 5v3H7v4h3v9z" /></svg>; }
function Youtube({ size }: { size: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" /><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none" /></svg>; }

export default function SocialFooter({ compact = false }: { compact?: boolean }) {
  return <footer className={"dashboard-footer" + (compact ? " dashboard-footer-compact" : "")}>
    <div className="dashboard-footer-main">
      <div className="dashboard-footer-about">
        <a className="dashboard-footer-title" href={route('/')}>{brand.dashboardName}</a>
        {!compact && <p>Player registrations, team auctions and live results in one place.</p>}
        <div className="dashboard-footer-contact">
          <a href={'tel:' + brand.supportPhone}><Phone size={15}/>{brand.supportPhoneDisplay}</a>
          {brand.supportEmail && <a href={'mailto:' + brand.supportEmail}><Mail size={15}/><span>{brand.supportEmail}</span></a>}
        </div>
      </div>
      <nav className="dashboard-footer-nav" aria-label="Explore the platform">
        {!compact && <h3>Explore</h3>}
        <a href={route('/')}>Home</a>
        <a href={route('/dashboard')}>Organizer dashboard</a>
        <a href={route('/register')}>Player registration</a>
        <a href={route('/live')}>Live auctions</a>
        {compact && <a href={route('/contact')}>Contact us</a>}
      </nav>
      {!compact && <nav className="dashboard-footer-nav" aria-label="Help and account">
        <h3>Help & account</h3>
        <a href={route('/?section=payments')}>Payments</a>
        <a href={route('/contact')}>Contact us</a>
        <a href={route('/login')}>Admin / Owner login</a>
        <a href={route('/account')}>Account settings</a>
      </nav>}
    </div>
    <div className="dashboard-footer-bottom">
      <div className="dashboard-footer-credit"><strong>Follow {brand.name}</strong><span>Cricket stories & updates</span></div>
      <nav className="dashboard-footer-social" aria-label={"Follow " + brand.name}>
        <a href={brand.instagram} target="_blank" rel="noopener noreferrer" aria-label="Follow on Instagram"><Instagram size={17}/><span>Instagram</span><ArrowUpRight size={13}/></a>
        <a href={brand.youtube} target="_blank" rel="noopener noreferrer" aria-label="Subscribe on YouTube"><Youtube size={17}/><span>YouTube</span><ArrowUpRight size={13}/></a>
        <a href={brand.facebook} target="_blank" rel="noopener noreferrer" aria-label="Follow on Facebook"><Facebook size={17}/><span>Facebook</span><ArrowUpRight size={13}/></a>
      </nav>
    </div>
    <div className="dashboard-footer-copyright">© {new Date().getFullYear()} {brand.dashboardName}</div>
  </footer>;
}
