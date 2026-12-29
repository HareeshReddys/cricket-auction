# Boundary · independent cricket tournament dashboard

A GitHub Pages frontend with an independent API. No ChatGPT account or ChatGPT sign-in is required. The original `index.html` auction controls are retained in the standalone dashboard; the original HTML files and their Apps Script endpoints remain unchanged for the existing deployment.

## Access model

| Person | Access |
| --- | --- |
| Platform administrator | Creates tournaments, sees every tournament, invites and revokes tournament owners |
| Invited tournament owner | Sets their own password and manages only their assigned tournament(s) |
| Player | Registers through a public tournament URL; no login |
| Spectator | Views public live results when the owner enables them; no login |

The administrator clicks **New tournament**, opens **Invite owner**, enters the owner's email and shares the one-time invitation privately. The owner sets a password; future visits use the ordinary login URL. Invitations expire after seven days. Reissuing an unused invitation for the same owner invalidates the older invitation.

Example URLs after GitHub Pages deployment:

- Platform / login: `https://hareeshreddys.github.io/cricket-auction/#/login`
- Tournament dashboard: `https://hareeshreddys.github.io/cricket-auction/#/auction/<tournament-id>`
- Public registration: `https://hareeshreddys.github.io/cricket-auction/#/register/<tournament-id>`
- Public results: `https://hareeshreddys.github.io/cricket-auction/#/live/<tournament-id>`

These are the expected URL shapes, not a claim that the new implementation is already live. The Pages workflow requires the deployed API URL before replacing a working Pages deployment.

## Speed and image quality

Tournament owners choose among **12 registration themes** in **Tournament settings**. Every option has a color swatch and an interactive registration preview; the choice is published only after **Save changes**. The themes are Midnight Stadium, Royal Sapphire, Emerald League, Sunset Strikers, Burgundy Royals, Violet Voltage, Ocean United, Graphite Club, Forest Champions, Rose Arena, Desert Legends and Arctic Eleven. All use dark backgrounds, with classic, split, centered and minimal header layouts. Existing tournaments default to Midnight Stadium until an owner chooses another theme.

**Registration features → + Add Feature** lets owners and administrators show/hide tournament facts (name, date, venue, entry fee and player base price), remove or restore standard player questions, and add up to 12 custom questions or information blocks. Custom types include short/long text, number, date, dropdown and checkbox, with optional required answers. The theme preview reflects the configured features. Hidden fields are not collected. If player name is removed, the system identifies the registration by its permanent player number. If role is removed, it remains “Not specified” rather than inventing a playing role. Paid registrations still show their checkout amount and require payment confirmation. Custom answers are private to the organizer, visible in player details, and retain their original question labels if the page is later changed.

**Registration page background image** uploads a full-page JPG, PNG or WebP independently of the logo and header cover. The chosen background appears on the actual registration link and in the theme preview, under a dark overlay that keeps the form readable. Upload or remove it in existing tournament settings, then save to publish. Auctioneer, Random Draw and audience player photos use compact display sizes; original uploaded images remain unchanged and available for full-size viewing.

After creating a tournament, open its settings to upload a **profile picture / logo** and an optional **banner / cover**. The profile picture appears on tournament cards, the public directory, registration, the auction workspace and live coverage. In **Auction Setup**, each saved team has **Upload team logo**, replacement and removal controls. Team logos appear on auction team cards and public team/squad crests. Image removal clears the displayed association; images retain their original bytes in storage. Uploads accept JPG, PNG and WebP up to 12 MB. Only authorized tournament managers can upload or assign images; images from another tournament or of another image type cannot be assigned as logos.

The dashboard reads a metadata-only database snapshot instead of waiting for sequential Apps Script responses containing every base64 photo. List views use separate preview images. Clicking a player photo opens the **original uploaded bytes**, without recompression or downscaling. The registration form sends the original image and its cropped preview separately. Original-image preservation is tested byte for byte.

Photos and private payment receipts are kept in the D1 database by default, with original bytes split into small rows. No R2 subscription or payment method is required. The free database limit is 500 MB including image storage (base64 adds approximately one-third overhead); this configuration is intended for small tournaments. R2 remains optional for larger deployments. Private image URLs are signed for 30 minutes. Public results include only verified player names, roles, photos, teams and prices; contact details and receipts require tournament authorization.

The visible auction checks a small version endpoint every three seconds. Player data is fetched again only when the version changes. A cached metadata snapshot is available in the same browser tab during an interruption; auction writes are disabled offline. Browser shell files are cached by a service worker after a first successful visit. Shared registration, login and auction updates require internet access. There is no measured production latency guarantee.

Registration has a clean default design and supports an optional tournament banner in **Tournament settings**. The banner is independent of player photos and payment QR images.

## One-time hosting setup

GitHub Pages serves static files. The API runs in your own Cloudflare account with D1 for records and original images. This repository includes the Worker and its deployment workflow; it is independent of the earlier ChatGPT Sites prototype.

1. Run `npm ci --ignore-scripts` with Node 24.
2. Sign into your own Cloudflare account: `npx wrangler login`.
3. Create the database: `npx wrangler d1 create boundary-cricket`. Put the returned database ID into `backend/wrangler.jsonc` **once**.
4. Image storage uses D1 automatically. No R2 setup is required. For a larger deployment, optionally create an R2 bucket and configure a `BUCKET` binding.
5. Check `ADMIN_EMAIL` and `FRONTEND_ORIGIN` in `backend/wrangler.jsonc`. Origins include only scheme and host, not the GitHub repository path. You may list multiple origins separated by commas.
6. Generate separate strong random values, for example with `openssl rand -hex 32`, and enter them through Wrangler's secret prompt:
   - `npx wrangler secret put ADMIN_SETUP_TOKEN --config backend/wrangler.jsonc`
   - `npx wrangler secret put ASSET_SIGNING_KEY --config backend/wrangler.jsonc`
7. Run `npm run db:remote` and `npm run deploy:api`. Keep the printed Worker URL.
8. In the GitHub repository, set Actions variable **BOUNDARY_API_URL** to that Worker URL (without a trailing slash). Set Pages source to **GitHub Actions**. Push to `main` or run **Publish dashboard to GitHub Pages** manually.
9. Visit the frontend `#/setup` once. Use the configured admin email and setup token to choose your own password. Administrator creation is locked after the first successful setup. Remove the bootstrap secret afterward if desired.

For subsequent API deployments, the optional `backend.yml` workflow uses repository secret `CLOUDFLARE_API_TOKEN` and variable `CLOUDFLARE_ACCOUNT_ID`. Scope the token to the Worker, D1 and R2 resources it deploys. Provider credentials and secrets must never be committed or placed in `VITE_*` variables.

Only this initial infrastructure setup requires provider configuration. Creating another tournament, adding teams, inviting its owner or updating payment details does not require a code edit, deployment, spreadsheet ID or additional backend.

## Automatic Google Sheets (one-time connection)

The fast database serves dashboard reads. Google Sheets is an automatically maintained mirror; manual edits made directly in a mirror are not imported into the database.

The simplest connection uses your existing Google account:

1. Create a separate Apps Script project and copy [google-sheets/Code.gs](google-sheets/Code.gs) into it. This does **not** replace the existing live registration/auction script.
2. In Script Properties, add **BOUNDARY_WEBHOOK_SECRET** with a strong random value of at least 32 characters.
3. Deploy it once as a web app, **execute as you**, with access **Anyone**. Writes still require the server-to-server secret. Google will require authorization to create and edit your spreadsheets.
4. Set backend variable **GOOGLE_SHEETS_WEBHOOK_URL** to that deployed `/exec` URL, and backend secret **GOOGLE_SHEETS_WEBHOOK_SECRET** to the matching value. For example use `wrangler secret put ... --config backend/wrangler.jsonc`; keep the webhook URL in Worker configuration or its dashboard variables. Redeploy the API after adding configuration variables.

Now **New tournament** queues a new Google workbook automatically. Each workbook has `Registrations`, `Teams`, `Auction` and `Settings` tabs. Later changes update that same workbook using batch operations. The dashboard shows sync state and an **Open** link. Failures remain visible and retry on the next update or the five-minute scheduled job. The script and Worker both prevent duplicate workbooks on normal retries and stale versions from replacing newer data.

OAuth refresh-token and shared-drive service-account paths are also supported by `backend/src/sheets.ts` if you prefer direct Google API access. Use `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`, or `GOOGLE_SERVICE_ACCOUNT_JSON` plus a suitable `GOOGLE_DRIVE_FOLDER_ID`. Service accounts generally need a shared-drive destination because they cannot own ordinary Drive files. Optional `GOOGLE_SHEET_SHARE_EMAIL` grants a human account writer access to workbooks created through the direct API path.

Existing Google Sheets registrations and auction results have not been migrated. Connecting the mirror does not import or overwrite the old Sheets.

## Local development

1. Copy `backend/.dev.vars.example` to `backend/.dev.vars`. Use local values for the setup and image-signing secrets, and `http://127.0.0.1:5173` as the origin.
2. Run `npm run db:local`.
3. Run `npm run dev:api` and `npm run dev` in separate terminals.
4. Open `http://127.0.0.1:5173/#/setup` for the initial local administrator.

Local and hosted databases are separate. Local preview data and secrets are ignored by Git. `scripts/local-preview.mjs` and `scripts/accept-local-invite.mjs` create synthetic loopback-only QA records; they do not operate against production.

## Verification

- `npm run check` — frontend and backend TypeScript.
- `npm test` — independent login, admin-only creation, one-use invitations, tournament isolation, original photo bytes, signed/private images, public data privacy, auction budgets, concurrent revisions, Google sync retry/idempotency, and the Apps Script bridge.
- `npm run build` — GitHub Pages assets, auction adapter and offline shell.

The earlier Sites prototype remains in the ignored local `tournament-studio/` folder. It is not used by the independent build or included in the GitHub Pages artifact.

## Random Draw

The last auction dashboard tab, **Random Draw**, draws from all verified, unassigned players, including players waiting for their first auction and those marked unsold. Players already assigned to teams are excluded. Click the round **Draw player** button, then **Reveal player** to show the photo and player details. Choose a team and sale price, then **Confirm sale** to save the assignment and update the team's roster and remaining budget. Prices must meet the player's base price and fit the team's remaining budget.

**Skip** leaves the player’s auction status unchanged and excludes them from further draws in the current round. Once the round is complete, **Start next round** makes skipped players available again. Draws and round progress are local to the open dashboard and reset on reload; confirmed sales are saved through the existing auction API. Existing auction tabs and controls are retained.

## Live audience

The public live page uses a midnight navy, teal and gold theme. Team cards open individual squads; player cards show the saved sale price over the photo and link to the original image. The public feed contains completed signings and the current auction player, without the waiting-player queue. Opening a bid or revealing a Random Draw announces that player; closing the bid, skipping the draw or completing the sale removes the current-player card. Announcements expire after 20 minutes to avoid an abandoned browser leaving a player on screen. Results refresh every three seconds.

Every application route is named **Auction Dashboard**, with **Vlogs by Hareesh** follow buttons and creator footers, including the organizer workspace, auctioneer tabs, public live page, player registration, tournament directory, sign-in, setup and invitation screens. Each has an Instagram follow action and a footer with Instagram, YouTube and Facebook follow/subscribe buttons. Instagram uses `@vlogs_by_hareesh`; YouTube uses `@vlogsbyhareesh`. Shared identity and destinations are configured in `dashboard/brand.json`, which is also used when generating the auction workspace. The auction workspace has a **Live audience** link when public results are enabled.

The auctioneer workspace has consistent section headings, larger player photos, clearer team cards, labelled registration actions and a scrolling registration table with pinned column headings. Registration and sign-in use matching dark forms, payment panels and confirmation screens. Existing registration, verification, auction, original-photo viewing, budget and export workflows are retained.

Deployment of these changes requires applying pending database migrations, including `0004_live_player.sql` and `0005_player_numbers.sql`, with `npm run db:remote` before deploying the API and frontend. Local and production databases are separate; apply the migration command in each environment you deploy.

## Player numbers and roles

Players receive a permanent tournament-specific auction number (`P-001`, `P-002`, …), independently of their phone and CricHeroes numbers. Existing registrations receive numbers in registration order. Numbers are allocated transactionally and are never reused after deletion. Auction cards, Random Draw, bidding details and public squad cards show player numbers, names, roles and availability.

Registration has a separate optional **Town / village** field for public player cards. The private address is never used as a public location. Organizers can add or correct a player's town from the auction player card; existing players without one show “Location not provided”. Phone numbers stay in private organizer registration records rather than auction cards or public results.

The live audience page has a role sidebar for Batsman, Bowler, All-Rounder and Wicket Keeper, with signed-player counts. Team squads are grouped by role, and selecting a role filters the visible signings. The waiting-player queue stays private.

## CricHeroes player statistics

Registration accepts an optional full CricHeroes player profile link in addition to the registered number. Auction cards, the bidding window and registration details offer **View CricHeroes stats** when a link is available. Organizers can add, edit or remove links for existing players. A mobile number alone is never guessed as a player profile ID.

Profiles open on CricHeroes in a separate tab using the visitor's own CricHeroes session. Basic public statistics and any Pro-only insights remain controlled by CricHeroes; this dashboard does not import statistics or share/store CricHeroes credentials. Sign in again if CricHeroes expires the session. Use the full `https://cricheroes.com/player-profile/...` link, rather than a shortened sharing URL.

### Downloadable player cards

New registrations receive a private player card link. Players can check their latest status, see organizer comments and download a PNG with their photo, tournament, name, player number, role, town, status and check time. Downloaded cards record the status at download time. Existing players can receive a private link through **Prepare private player card link** in their organizer detail view. Keep this link private.

Rejected player cards include **Edit details & resubmit** while the tournament is active. Corrections preserve the registered phone, player number and payment records, and return the player to Pending verification. Conditional writes prevent stale submissions from overriding newer reviews.

### Contact page and support inbox

`#/contact` provides the reference-inspired contact layout and telephone link. The configured public support number is in `dashboard/brand.json`; the configured support email is `auctiondashboardcricket@gmail.com`. Contact submissions are stored in D1 after migration `0006_support_messages.sql`. Administrators can read the latest 100 requests and mark them read at `#/support`; tournament owners cannot access this inbox. The public endpoint validates fields, uses a honeypot and limits submissions to 10 per hour per hashed source address.

### New GitHub deployment

The platform name remains **Auction Dashboard**. The destination repository is `https://github.com/auctiondashboardcricket/cricket` and the dedicated support address is `auctiondashboardcricket@gmail.com`.

The Pages workflow verifies the project and publishes the frontend at `/cricket/`. Configure repository variable `BOUNDARY_API_URL` with the Worker URL and enable GitHub Pages using GitHub Actions. The API stays on the existing Cloudflare Worker and D1 database so tournament data is preserved. Add the new Pages origin to `FRONTEND_ORIGIN` and apply migration `0006_support_messages.sql` before publishing the contact form. Creating the new GitHub repository does not transfer Cloudflare ownership or reset administrator credentials.

Use a separate `dashboard` Git remote for the new repository. The original `origin` remains available; new changes are published only to the requested new destination.

### Home and account settings

The root route `#/` is the public home page. It explains registration, auctions, organizer payment verification, player cards and support. The organizer workspace is now `#/dashboard`; existing tournament auction, registration and live links continue to work. `#/live` lists active and closed public tournaments, with live-bidding markers and registration or results links.

Use `#/account` after signing in to change your own password. The current password is required; a successful change revokes prior sessions and signs the current browser in with a new session. Platform administrators can also list administrators and create a new administrator using a distinct email, a password of at least 12 characters, and their own current password. Anonymous visitors and tournament owners cannot create administrators. Repeated current-password failures are rate limited. No existing production password is changed by deploying these controls.

Both production destinations are maintained: `https://auctiondashboardcricket.github.io/cricket/` and `https://hareeshreddys.github.io/cricket-auction/`. They use the same API and tournament database.


### Tournament status and recoverable deletion

The home page and tournament directory display counts for public active tournaments, closed tournaments and auctions in progress. Closed means archived; registration availability is shown separately. An auction is in progress only while a verified, unsold player is currently published to the live audience and the announcement has not expired. Enabling live results alone does not mark an auction as in progress. Public status refreshes every five seconds. Archived public seasons remain available for viewing completed results.

Administrators can delete a tournament from **Dashboard → Archive** after typing its exact name. This moves the tournament to **Trash** rather than permanently erasing its data. Public pages, image links, registration and private card links stop serving that tournament while it is in Trash. Players, photos, memberships and auction records are retained. **Restore to Archive** recovers the tournament; restoring it does not reopen player registration or mark the season active. Tournament owners cannot delete or restore Trash entries. Settings versions prevent stale deletion or restore requests. Apply migration `0007_tournament_trash.sql` before deploying these endpoints.
