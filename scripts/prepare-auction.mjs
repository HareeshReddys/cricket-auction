import fs from "node:fs/promises";
const brand = JSON.parse(await fs.readFile(new URL("../dashboard/brand.json", import.meta.url), "utf8"));
const supportContact = JSON.parse(await fs.readFile(new URL("../dashboard/support-contact.json", import.meta.url), "utf8"));
const whatsappHref = 'https://wa.me/' + brand.supportPhone.replace(/\D/g, '') + '?text=' + encodeURIComponent(supportContact.whatsappMessage);
const whatsappLink = `<a class="support-whatsapp" href="${whatsappHref}" target="_blank" rel="noopener noreferrer" aria-label="Message Auction Dashboard on WhatsApp" title="Message us on WhatsApp"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${supportContact.whatsappIconPath}"/></svg></a>`;
let s = await fs.readFile(new URL("../index.html", import.meta.url), "utf8");
s = s
  .replace(/var SCRIPT_URL=.*?;/, 'var SCRIPT_URL="";')
  .replace(/var ADMIN_PASS=.*?;/, "");
s = s.replace(
  /\/\/ LOGIN[\s\S]*?\/\/ NAVIGATION/,
  "// LOGIN\nfunction doLogin(){loadData();}\n// NAVIGATION",
);
s = s.replace(/<!-- LOGIN -->[\s\S]*?<!-- APP -->/, "<!-- APP -->");
s = s
  .replace(/([a-zA-Z.]+)\.startsWith\("data:"\)/g, "isPhotoURL($1)")
  .replace(/&&p\.PhotoURL\.length>1000/g, "")
  .replace("src.length>5000", "isPhotoURL(src)");
s = s
  .replaceAll("+p.Name+", "+escJs(p.Name)+")
  .replaceAll("+p.name+", "+escJs(p.name)+")
  .replaceAll("+bidPlayer.name+", "+escJs(bidPlayer.name)+");
s = s.replaceAll("<img ", '<img loading="lazy" ');
s = s
  .replaceAll("Friend's 11 Tournament 2026", "Tournament dashboard")
  .replaceAll("Friends11_", "Tournament_");
s = s.replace(
  "</head>",
  '<link rel="stylesheet" href="auction-theme.css"/></head>',
);
s = s.replace(
  "<body>",
  `<body><div class="workspace-bar"><a href="./#/dashboard" target="_top">← Tournaments</a><img id="tournamentWorkspaceLogo" class="workspace-tournament-logo" alt="Tournament logo" hidden/><strong id="tournamentName">Loading tournament…</strong><span id="saveIndicator" role="status">Connecting…</span><a id="liveAudienceLink" target="_blank" rel="noopener" hidden>Live audience ↗</a><a id="registrationLink" target="_blank" rel="noopener">Registration ↗</a><a class="auction-follow" href="${brand.instagram}" target="_blank" rel="noopener noreferrer" aria-label="Follow ${brand.instagramHandle} on Instagram">Follow ${brand.instagramHandle} ↗</a></div><div id="saveBlocker" hidden><div>Saving changes…</div></div><div id="persistentError" hidden role="alert"></div>`,
);
const socialLinks = [["instagram", "Follow on Instagram"], ["youtube", "Subscribe on YouTube"], ["facebook", "Follow on Facebook"]]
  .map(([platform, label]) => `<a href="${brand[platform]}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`).join("");
s = s.replace('</div><!-- /app -->', `<footer class="auction-creator-footer"><section class="auction-platform-info"><h2>${brand.dashboardName}</h2><p>Player registrations, team auctions and live results.</p>${whatsappLink}${brand.supportEmail ? `<a href="mailto:${brand.supportEmail}">${brand.supportEmail}</a>` : ""}<nav aria-label="Explore the platform"><a href="./#/" target="_top">Home</a><a href="./#/dashboard" target="_top">Organizer dashboard</a><a href="./#/register" target="_top">Player registration</a><a href="./#/live" target="_top">Live auctions</a><a href="./#/contact" target="_top">Contact us</a><a href="./#/account" target="_top">Account settings</a></nav></section><div><small>CRICKET. COMMUNITY. UPDATES.</small><strong>${brand.name}</strong><span>${brand.handle} · ${brand.tagline}</span></div><nav aria-label="Follow ${brand.name}">${socialLinks}</nav></footer></div><!-- /app -->`);
s = s.replace(/<title>.*?<\/title>/, `<title>${brand.dashboardName}</title>`)
  .replace('<div class="brand">CRICKET <span>AUCTION</span></div>', `<div class="brand auction-brand" data-brand="${brand.dashboardName}"><span class="auction-monogram" aria-hidden="true">a.</span><div>${brand.dashboardName}<small>AUCTIONEER WORKSPACE</small></div></div>`);
// Keep the existing controls, with consistent orientation across all tabs.
for (const [page, title, description] of [
  ["overview", "Your auction, at a glance.", "Review registrations, monitor the auction and keep the next move in focus."],
  ["registrations", "Player registrations", "Review player details, verify entries and manage tournament registrations."],
  ["setup", "Set the stage", "Prepare your teams, budgets and player base prices before the first bid."],
  ["auction", "Auctioneer’s desk", "Choose a player, run the bidding and confirm their team assignment."],
  ["teams", "Teams & squads", "Track every signing, squad and remaining team budget in one place."],
  ["unsold", "Another chance to play", "Review unsold players and bring them back into the auction when ready."],
]) {
  const start = `<div id="page-${page}" class="page${page === "overview" ? " on" : ""}">\n    <div class="container">`;
  s = s.replace(start, `${start}<header class="auction-page-heading"><span>THE TOURNAMENT WORKSPACE</span><h1>${title}</h1><p>${description}</p></header>`);
}
for (const [className, label] of [["aV", "Verify player"], ["aR", "Reject player"], ["aC", "Cancel registration"], ["aRe", "Reset verification"], ["aVw", "View details"], ["aDel", "Delete player"], ["aPh", "View photo"]]) {
  s = s.replaceAll(`class="ab ${className}"`, `class="ab ${className}" title="${label}" aria-label="${label}"`);
}
s = s.replace('placeholder="🔍 Search player in teams..."', 'placeholder="Search teams or players…"')
  .replace('Pending Players</span>', 'Ready for auction</span>')
  .replace('<span style="font-size:22px">🏏</span>', '')
  .replace('📊 Overview</button>', 'Overview</button>')
  .replace('📋 Registrations <span', 'Registrations <span')
  .replace('⚙️ Auction Setup</button>', 'Auction setup</button>')
  .replace('🔨 Live Auction <span', 'Live auction <span')
  .replace('🏆 Teams</button>', 'Teams</button>')
  .replace('❌ Unsold <span', 'Unsold <span');
s = s.replace(/(<div id="soldCelebration")/, '$1 role="status" aria-live="polite"')
  .replace(/(<div id="unsoldStamp")/, '$1 role="status" aria-live="polite"')
  .replace(/(<div id="soldCelebration"[^>]*>)/, '$1<button type="button" class="outcome-close" aria-label="Close sold celebration" onclick="hideSoldCelebration()">✕</button>')
  .replace(/(<div id="unsoldStamp"[^>]*>)/, '$1<button type="button" class="outcome-close" aria-label="Close unsold stamp" onclick="hideUnsoldFeedback()">✕</button>');
s = s.replace("</body>", '<script src="auction-runtime.js"></script><script src="auction-player-card.js"></script><script src="auction-draw.js"></script><script src="auction-feedback.js"></script></body>');
s = s
  .replaceAll('String(c||"").replace', "csvSafe(c).replace")
  .replaceAll('String(p[k]||"").replace', "csvSafe(p[k]).replace");
// Use previews in lists before the browser starts any original-image requests.
for (const value of ["p.PhotoURL", "p.photo", "bidPlayer.photo"]) {
  s = s.replaceAll(`src="'+${value}+'"`, `src="'+previewURL(${value})+'"`);
}
s=s.replaceAll('img.src=p.PhotoURL;', 'img.src=previewURL(p.PhotoURL);');
// Link the original registration and auction card numbers to their saved profile.
s = s.replace('esc(p.CricHeroesNum||"—")', 'cricHeroesMarkup(p.RegID)')
  .replace("+esc(p.cricNum)+'</div>'", "+cricHeroesMarkup(p.id)+'</div>'");
s = s.replace('<th>CH No</th>', '<th>Player details</th>')
  .replaceAll("white-space:nowrap\">'+esc(p.name)+'</div>'", "white-space:nowrap\">'+esc(p.name)+'</div>'+playerIdentityMarkup(p.id,false)")
  .replace(`+(p.phone?'<div style="font-size:11px;color:var(--muted);margin-top:2px">'+esc(p.phone)+'</div>':"")`, '');
s = s.replaceAll('[p.name,p.phone,p.cricNum,p.role]', '[p.name,p.playerNumber,p.hometown,p.phone,p.cricNum,p.role]')
  .replaceAll('[p.Name,p.CricHeroesNum,p.Phone,p.PlayerType,p.RegID]', '[p.Name,p.PlayerNumber,p.From,p.CricHeroesNum,p.Phone,p.PlayerType,p.RegID]')
  .replaceAll('Search name, phone, CH #...', 'Search name, player number or town…');
s = s.replace("div.innerHTML='<div class=\"tcard-head\"", "div.innerHTML=teamLogoMarkup(t)+'<div class=\"tcard-head\"");
s = s.replace(/^[ \t]+$/gm, "");
await fs.writeFile(
  new URL("../dashboard/public/auction.html", import.meta.url),
  s,
);
