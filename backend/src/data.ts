import {
  AppError,
  amount,
  normalizeAuction,
  registrationAnswers,
  roles,
  settingsOf,
  text,
} from "./domain.ts";
import type { Context } from "./types.ts";
import {
  requireUser,
  digest,
  requireAdmin,
  requireTournament,
  canManage,
  createInvite,
  assetUrl,
  assetAllowed,
} from "./auth.ts";
import { enqueueSync } from "./sheets.ts";
import { assetStorage } from "./storage.ts";
import { cricHeroesProfile } from "./cricheroes.ts";
import { registrationFieldEnabled } from "./registration-fields.ts";

export async function dataApi(req: Request, parts: string[], ctx: Context) {
  const env = ctx.env;
  const storage = assetStorage(env);
  const bindings = () => env;
  const db = () => {
    if (!bindings().DB) throw new AppError("Database is not configured.", 503);
    return bindings().DB!;
  };
  function organizer() {
    return !!ctx.user;
  }
  function requireOrganizer(_req: Request) {
    requireUser(ctx);
  }
  function json(value: any, status = 200) {
    return Response.json(value, {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  const liveExpression = "CASE WHEN COALESCE(json_extract(t.settings,'$.archived'),0)=0 AND json_extract(t.settings,'$.liveEnabled')=1 AND a.active_until>? AND EXISTS(SELECT 1 FROM players live_p WHERE live_p.id=a.active_player AND live_p.tournament_id=t.id AND json_extract(live_p.data,'$.Status')='Verified') AND NOT EXISTS(SELECT 1 FROM json_each(a.state) live_s WHERE json_extract(live_s.value,'$.id')=a.active_player AND json_extract(live_s.value,'$.status')='sold') THEN 1 ELSE 0 END";
  async function tournament(id: string) {
    const t = await db()
      .prepare("SELECT * FROM tournaments WHERE id=? AND deleted_at IS NULL")
      .bind(id)
      .first<any>();
    if (!t) throw new AppError("Tournament not found.", 404);
    return { ...t, settings: JSON.parse(t.settings) };
  }
  async function registrations(id: string) {
    const r = await db()
      .prepare(
        "SELECT data,player_number FROM players WHERE tournament_id=? ORDER BY rowid DESC",
      )
      .bind(id)
      .all<any>();
    return r.results.map((r) => ({ ...JSON.parse(r.data), PlayerNumber: "P-" + String(r.player_number).padStart(3, "0") }));
  }
  async function auction(id: string) {
    const a = await db()
      .prepare("SELECT * FROM auctions WHERE tournament_id=?")
      .bind(id)
      .first<any>();
    return {
      teams: JSON.parse(a?.teams || "[]"),
      auctState: JSON.parse(a?.state || "[]"),
      revision: a?.revision || 0,
      activePlayerId: a?.active_until > Date.now() ? a.active_player : null,
    };
  }
  async function image(value: any, kind: string, tid: string) {
    let bytes: Uint8Array | ReadableStream, mime: string;
    if (value instanceof File) {
      if (value.size > 12 * 1024 * 1024 || value.size < 20)
        throw new AppError("Choose an image under 12 MB.");
      mime = value.type;
      const head = new Uint8Array(await value.slice(0, 16).arrayBuffer());
      validateImage(head, mime);
      bytes = value.stream();
    } else {
      const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(
        String(value),
      );
      if (!m || m[2].length > 17000000)
        throw new AppError("Choose a JPEG, PNG or WebP under 12 MB.");
      const raw = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      mime = "image/" + m[1];
      validateImage(raw, mime);
      bytes = raw;
    }
    const key = crypto.randomUUID();
    await storage.put(key, bytes, {
      httpMetadata: { contentType: mime },
      customMetadata: { kind, tid },
    });
    return "/api/assets/" + key;
  }
  function validateImage(raw: Uint8Array, mime: string) {
    const valid =
      (mime === "image/jpeg" && raw[0] === 255 && raw[1] === 216) ||
      (mime === "image/png" && raw[0] === 137 && raw[1] === 80) ||
      (mime === "image/webp" &&
        String.fromCharCode(...raw.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...raw.slice(8, 12)) === "WEBP");
    if (!valid) throw new AppError("Invalid image.");
  }
  async function ownedImage(path: string, tid: string, kind: string) {
    if (!path) return;
    if (!/^\/api\/assets\/[a-zA-Z0-9-]+$/.test(path)) throw new AppError("Upload a valid image first.");
    const key = path.split("/").pop()!;
    const metadata = env.BUCKET
      ? (await storage.get(key))?.customMetadata
      : await db().prepare("SELECT tournament_id AS tid,kind FROM assets WHERE id=?").bind(key).first<any>();
    if (!metadata || metadata.tid !== tid || metadata.kind !== kind)
      throw new AppError("Choose an image uploaded for this tournament and image type.");
  }
  async function signedPlayers(players: any[]) {
    return Promise.all(
      players.map(async (p) => ({
        ...p,
        PhotoURL: await assetUrl(req, ctx, p.PhotoURL),
        PhotoThumbURL: await assetUrl(req, ctx, p.PhotoThumbURL || p.PhotoURL),
        PayScreenshotURL: await assetUrl(req, ctx, p.PayScreenshotURL),
      })),
    );
  }
  async function body() {
    if (req.headers.get("Content-Type")?.includes("multipart/form-data")) {
      const form = await req.formData();
      const b: any = Object.fromEntries(form);
      b.agreed = b.agreed === "true";
      return b;
    }
    return (await req.json()) as any;
  }
  async function handle(req: Request, parts: string[]) {
    const url = new URL(req.url);
    const method = req.method;
    if (parts[0] === 'contact' && method === 'POST') {
      const b = await body();
      if (b.website) return json({ success:true });
      const name=text(b.name,100,true), email=text(b.email,254,true).toLowerCase(), subject=text(b.subject,150) || 'Tournament inquiry', message=text(b.message,6000,true);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length<10) throw new AppError('Enter a valid email and a message of at least 10 characters.');
      const sender=await digest('contact:'+ (req.headers.get('CF-Connecting-IP') || 'unknown'));
      const id=crypto.randomUUID(),now=new Date().toISOString(),cutoff=new Date(Date.now()-3600000).toISOString();
      const result=await db().prepare("INSERT INTO support_messages(id,name,email,subject,message,sender_key,created_at) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM support_messages WHERE sender_key=? AND created_at>=?)<10").bind(id,name,email,subject,message,sender,now,sender,cutoff).run();
      if(!result.meta.changes)throw new AppError('Too many requests. Please try again later or call support.',429);
      return json({success:true,reference:id},201);
    }
    if (parts[0] === 'support' && parts[1] === 'messages') {
      requireAdmin(ctx);
      if(method==='GET')return json({messages:(await db().prepare('SELECT id,name,email,subject,message,status,created_at FROM support_messages ORDER BY created_at DESC LIMIT 100').all()).results});
      if(method==='PATCH' && parts[2]){
        const b=await body();if(!['new','read'].includes(b.status))throw new AppError('Choose a valid message status.');
        const result=await db().prepare('UPDATE support_messages SET status=? WHERE id=?').bind(b.status,parts[2]).run();
        if(!result.meta.changes)throw new AppError('Message not found.',404);
        return json({success:true});
      }
      throw new AppError('Unsupported support action.',400);
    }
    if (parts[0] === "assets" && method === "GET") {
      const file = await storage.get(parts[1]);
      if (!file) throw new AppError("Image not found.", 404);
      if (file.customMetadata?.tid) await tournament(file.customMetadata.tid);
      let cache = "private, max-age=86400";
      if (!(await canManage(ctx, file.customMetadata?.tid || ""))) {
        if (await assetAllowed(req, ctx, parts[1]))
          return new Response(file.body, {
            headers: {
              "Content-Type": file.httpMetadata?.contentType || "image/jpeg",
              "Cache-Control": "private, max-age=1800",
              "X-Content-Type-Options": "nosniff",
            },
          });
        if (file.customMetadata?.kind === "payment")
          throw new AppError("Organizer access required.", 403);
        const t = await tournament(file.customMetadata?.tid || "");
        if (file.customMetadata?.kind === "photo") {
          if (!t.settings.liveEnabled)
            throw new AppError("Image is private.", 403);
          const p = await db()
            .prepare(
              "SELECT id FROM players WHERE tournament_id=? AND (json_extract(data,'$.PhotoURL')=? OR json_extract(data,'$.PhotoThumbURL')=?) AND json_extract(data,'$.Status')='Verified'",
            )
            .bind(t.id, "/api/assets/" + parts[1], "/api/assets/" + parts[1])
            .first();
          if (!p) throw new AppError("Image is private.", 403);
        }
        cache = "public, max-age=60";
      }
      return new Response(file.body, {
        headers: {
          "Content-Type": file.httpMetadata?.contentType || "image/jpeg",
          "Cache-Control": cache,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    if (["open-tournaments", "public-tournaments"].includes(parts[0]) && method === "GET") {
      const condition = parts[0] === 'public-tournaments'
        ? "(json_extract(t.settings,'$.liveEnabled')=1 OR (json_extract(t.settings,'$.registrationOpen')=1 AND COALESCE(json_extract(t.settings,'$.archived'),0)=0))"
        : "json_extract(t.settings,'$.registrationOpen')=1 AND COALESCE(json_extract(t.settings,'$.archived'),0)=0";
      const rows=await db().prepare("SELECT t.id,t.name,t.settings,"+liveExpression+" AS is_auction_live FROM tournaments t LEFT JOIN auctions a ON a.tournament_id=t.id WHERE t.deleted_at IS NULL AND "+condition+" ORDER BY is_auction_live DESC,COALESCE(json_extract(t.settings,'$.archived'),0),t.created_at DESC").bind(Date.now()).all<any>();
      return json({tournaments:rows.results.map(t=>{
        const s=JSON.parse(t.settings);
        return {id:t.id,name:t.name,date:s.date,venue:s.venue,fee:s.fee,archived:!!s.archived,isAuctionLive:!!t.is_auction_live,registrationOpen:!s.archived&&!!s.registrationOpen,liveEnabled:!!s.liveEnabled,logo:s.logo?new URL(s.logo,req.url).href:''};
      })});
    }
    if(parts[0]==='tournament-trash' && method==='GET'){
      requireAdmin(ctx);
      const rows=await db().prepare("SELECT t.*, (SELECT COUNT(*) FROM players p WHERE p.tournament_id=t.id) AS total FROM tournaments t WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC").all<any>();
      return json({tournaments:rows.results.map(t=>({...t,settings:JSON.parse(t.settings),deletedAt:t.deleted_at,isAuctionLive:false,pending:0}))});
    }
    if(parts[0]==='tournaments' && parts[2]==='restore' && method==='POST'){
      requireAdmin(ctx);
      const b=await body();
      const result=await db().prepare("UPDATE tournaments SET deleted_at=NULL,settings=json_set(settings,'$.archived',json('true'),'$.registrationOpen',json('false')),version=version+1 WHERE id=? AND deleted_at IS NOT NULL AND version=?").bind(parts[1],amount(b.version)).run();
      if(!result.meta.changes)throw new AppError('Tournament changed or is not in Trash. Refresh and try again.',409);
      return json({success:true});
    }
    if (parts[0] !== "tournaments") throw new AppError("Not found.", 404);
    if (parts.length === 1) {
      requireOrganizer(req);
      if (method === "GET") {
        const rows = await db()
          .prepare(
            "SELECT t.*, "+liveExpression+" AS is_auction_live, (SELECT COUNT(*) FROM players p WHERE p.tournament_id=t.id) AS total, (SELECT COUNT(*) FROM players p WHERE p.tournament_id=t.id AND json_extract(p.data,'$.Status')='Pending') AS pending FROM tournaments t LEFT JOIN auctions a ON a.tournament_id=t.id WHERE t.deleted_at IS NULL AND (?=1 OR EXISTS (SELECT 1 FROM memberships m WHERE m.tournament_id=t.id AND m.user_id=?)) ORDER BY is_auction_live DESC,t.created_at DESC",
          )
          .bind(Date.now(),ctx.user?.role === "admin" ? 1 : 0, ctx.user?.id || "")
          .all<any>();
        return json({
          tournaments: rows.results.map((t) => ({
            ...t,
            settings: JSON.parse(t.settings),
            isAuctionLive: !!t.is_auction_live,
          })),
        });
      }
      if (method === "POST") {
        requireAdmin(ctx);
        const b = (await req.json()) as any;
        const id = crypto.randomUUID(),
          name = text(b.name, 100, true),
          settings = settingsOf(b.settings);
        await ownedImage(settings.logo, id, "logo");
        await ownedImage(settings.banner, id, "banner");
        await ownedImage(settings.registrationBackground, id, "background");
        await db().batch([
          db()
            .prepare(
              "INSERT INTO tournaments(id,name,settings,created_at) VALUES(?,?,?,?)",
            )
            .bind(id, name, JSON.stringify(settings), new Date().toISOString()),
          db()
            .prepare("INSERT INTO auctions(tournament_id) VALUES(?)")
            .bind(id),
        ]);
        await enqueueSync(env, id);
        return json({ id }, 201);
      }
    }
    const t = await tournament(parts[1]);
    const id = t.id;
    if (parts[2] && !["register", "live", "player-card", "player-edit"].includes(parts[2]))
      await requireTournament(ctx, id);
    if (parts[2] === "card-access" && method === "POST") {
      const b = await body(), regId = text(b.regId, 80, true);
      const row = await db().prepare("SELECT data FROM players WHERE id=? AND tournament_id=?").bind(regId,id).first<any>();
      if (!row) throw new AppError("Player not found.",404);
      const p = JSON.parse(row.data);
      if (!p.CardToken) {
        await db().prepare("UPDATE players SET data=json_set(data,'$.CardToken',?) WHERE id=? AND tournament_id=? AND json_extract(data,'$.CardToken') IS NULL").bind(crypto.randomUUID(),regId,id).run();
      }
      const saved = await db().prepare("SELECT json_extract(data,'$.CardToken') AS token FROM players WHERE id=? AND tournament_id=?").bind(regId,id).first<any>();
      return json({ token: saved.token });
    }
    if (parts[2] === "player-card" && method === "POST") {
      const b = await body();
      const token = text(b.token, 80, true), regId = text(b.regId, 80, true);
      const row = await db().prepare("SELECT data,player_number FROM players WHERE id=? AND tournament_id=? AND json_extract(data,'$.CardToken')=?").bind(regId,id,token).first<any>();
      if (!row) throw new AppError("Player card link is invalid or no longer available.",404);
      const p = JSON.parse(row.data);
      return json({ tournament: t.name, player: { regId, name:p.Name, playerNumber:'P-'+String(row.player_number).padStart(3,'0'), role:p.PlayerType, hometown:p.From || '', status:p.Status, reason:p.Status==='Rejected' ? p.RejectionReason || '' : '', photo:await assetUrl(req,ctx,p.PhotoURL), checkedAt:new Date().toISOString() } });
    }
    if (parts[2] === "player-edit" && method === "POST") {
      const b = await body(), regId = text(b.regId,80,true), token = text(b.token,80,true);
      const row = await db().prepare("SELECT data FROM players WHERE id=? AND tournament_id=? AND json_extract(data,'$.CardToken')=?").bind(regId,id,token).first<any>();
      if (!row) throw new AppError("Player edit link is invalid or no longer available.",404);
      const p = JSON.parse(row.data);
      if (t.settings.archived || p.Status !== 'Rejected') throw new AppError("Only rejected registrations can be edited and resubmitted. Contact the organizer.",409);
      const editVersion=JSON.stringify([p.EditRevision || '',p.Name,p.From,p.Address,p.PlayerType,p.Availability,p.CustomAnswers,p.PhotoURL,p.CricHeroesProfileURL,p.CricHeroesNum,p.AltPhone]);
      if (b.action === 'load') return json({ tournament:t.name, player:{name:p.Name,phone:p.Phone,altPhone:p.AltPhone || '',cricHeroesNum:p.CricHeroesNum || '',cricHeroesProfileURL:p.CricHeroesProfileURL || '',address:p.Address || '',hometown:p.From || '',playerType:p.PlayerType,availability:p.Availability || '',customAnswers:p.CustomAnswers || {},photo:await assetUrl(req,ctx,p.PhotoURL),reason:p.RejectionReason || ''}, fields:t.settings.registrationFields || [], hiddenFields:t.settings.hiddenRegistrationFields || [], version:editVersion });
      if (b.action !== 'save') throw new AppError("Choose a valid edit action.");
      // Compare the editable revision while keeping access tokens and payment details private.
      const expected = editVersion;
      if (b.version !== expected) throw new AppError("Your registration changed. Reload the edit page before saving.",409);
      const f = b.fields || {}, enabled=(key:string)=>registrationFieldEnabled(t.settings,key);
      const next = { ...p, Name:enabled('name')?text(f.name,100,true):p.Name, AltPhone:enabled('altPhone')?text(f.altPhone,10):p.AltPhone,
        CricHeroesNum:enabled('cricHeroesNum')?text(f.cricHeroesNum,80,true):p.CricHeroesNum,
        CricHeroesProfileURL:enabled('cricHeroesProfileURL')?cricHeroesProfile(f.cricHeroesProfileURL):p.CricHeroesProfileURL,
        Address:enabled('address')?text(f.address,1000,true):p.Address, From:enabled('hometown')?text(f.hometown,100):p.From,
        PlayerType:enabled('playerType')?text(f.playerType,50,true):p.PlayerType, Availability:enabled('availability')?text(f.availability,200,true):p.Availability,
        CustomAnswers:{...p.CustomAnswers,...registrationAnswers(t.settings.registrationFields || [],f.customAnswers)},
        CustomFields:[...(p.CustomFields || []).filter((old:any)=>!(t.settings.registrationFields || []).some((field:any)=>field.id===old.id)),...(t.settings.registrationFields || []).filter((field:any)=>field.type!=='info').map((field:any)=>({id:field.id,label:field.label}))],
        EditRevision:crypto.randomUUID(), Status:'Pending', RejectionReason:'', ResubmittedAt:new Date().toISOString() };
      if ((next.AltPhone && !/^\d{10}$/.test(next.AltPhone)) || (enabled('playerType')&&!roles.includes(next.PlayerType))) throw new AppError("Enter a valid alternate phone and player role.");
      let uploaded='';
      try {
        if (b.photoURL && enabled('photo')) { uploaded=await image(b.photoURL,'photo',id);next.PhotoURL=uploaded;next.PhotoThumbURL=uploaded; }
        const result=await db().batch([
          db().prepare("UPDATE players SET data=? WHERE id=? AND tournament_id=? AND data=? AND EXISTS(SELECT 1 FROM tournaments WHERE id=? AND COALESCE(json_extract(settings,'$.archived'),0)!=1)").bind(JSON.stringify(next),regId,id,row.data,id),
          db().prepare("UPDATE tournaments SET version=version+1 WHERE id=?").bind(id),
        ]);
        if (!result[0].meta.changes) throw new AppError("Registration changed. Reload before resubmitting.",409);
      } catch(e) { if(uploaded)await storage.delete(uploaded.split('/').pop()!);throw e; }
      return json({success:true,status:'Pending'});
    }
    if (parts[2] === "player-profile" && method === "POST") {
      if (t.settings.archived) throw new AppError("Archived tournament is read only.", 403);
      const b = await body();
      const hometown = text(b.hometown, 100);
      const result = await db().batch([
        db().prepare("UPDATE players SET data=json_set(data,'$.From',?) WHERE id=? AND tournament_id=?")
          .bind(hometown, text(b.regId, 80, true), id),
        db().prepare("UPDATE tournaments SET version=version+1 WHERE id=?").bind(id),
      ]);
      if (!result[0].meta.changes) throw new AppError("Player not found.", 404);
      return json({ success: true, hometown });
    }
    if (parts[2] === "cricheroes" && method === "POST") {
      if (t.settings.archived) throw new AppError("Archived tournament is read only.", 403);
      const b = await body();
      const profile = cricHeroesProfile(b.profileURL);
      const changed = await db().batch([
        db().prepare("UPDATE players SET data=json_set(data,'$.CricHeroesProfileURL',?) WHERE id=? AND tournament_id=?")
          .bind(profile, text(b.regId, 80, true), id),
        db().prepare("UPDATE tournaments SET version=version+1 WHERE id=?").bind(id),
      ]);
      if (!changed[0].meta.changes) throw new AppError("Player not found.", 404);
      return json({ success: true, profileURL: profile });
    }
    if (parts[2] === "invites" && method === "POST")
      return json(await createInvite(req, ctx, id));
    if (parts[2] === "members" && method === "DELETE") {
      requireAdmin(ctx);
      const b = (await req.json()) as any;
      await env.DB.batch([
        env.DB.prepare(
          "DELETE FROM memberships WHERE tournament_id=? AND user_id=?",
        ).bind(id, b.userId),
        env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(b.userId),
      ]);
      return json({ success: true });
    }
    if (parts[2] === "members" && method === "GET") {
      requireAdmin(ctx);
      const rows = await env.DB.prepare(
        "SELECT u.id,u.email FROM memberships m JOIN users u ON m.user_id=u.id WHERE m.tournament_id=?",
      )
        .bind(id)
        .all();
      return json({ members: rows.results });
    }
    if (parts[2] === "sync" && method === "POST") {
      requireAdmin(ctx);
      await enqueueSync(env, id);
      return json({ success: true });
    }
    if (parts[2] === "sync" && method === "GET") {
      return json({
        sync: await env.DB.prepare(
          "SELECT * FROM sheet_sync WHERE tournament_id=?",
        )
          .bind(id)
          .first(),
      });
    }
    if (parts.length === 2) {
      if (method === "GET")
        return json({
          tournament: {
            ...t,
            settings: {
              ...t.settings,
              qr: t.settings.qr ? new URL(t.settings.qr, req.url).href : "",
              banner: t.settings.banner
                ? new URL(t.settings.banner, req.url).href
                : "",
              logo: t.settings.logo ? new URL(t.settings.logo, req.url).href : "",
              registrationBackground: t.settings.registrationBackground ? new URL(t.settings.registrationBackground, req.url).href : "",
            },
          },
        });
      await requireTournament(ctx, id);
      if(method==='DELETE'){
        requireAdmin(ctx);
        const b=await body();
        if(!t.settings.archived)throw new AppError('Archive this tournament before deleting it.',409);
        if(text(b.confirmName,100,true)!==t.name)throw new AppError('Type the tournament name exactly to confirm deletion.');
        const result=await db().batch([
          db().prepare("UPDATE tournaments SET deleted_at=?,version=version+1 WHERE id=? AND version=? AND deleted_at IS NULL AND json_extract(settings,'$.archived')=1").bind(new Date().toISOString(),id,amount(b.version)),
          db().prepare("UPDATE auctions SET active_player=NULL,active_until=0 WHERE tournament_id=? AND EXISTS(SELECT 1 FROM tournaments WHERE id=? AND deleted_at IS NOT NULL)").bind(id,id),
          db().prepare("UPDATE sheet_sync SET status='paused' WHERE tournament_id=? AND EXISTS(SELECT 1 FROM tournaments WHERE id=? AND deleted_at IS NOT NULL)").bind(id,id),
        ]);
        if(!result[0].meta.changes)throw new AppError('Tournament changed. Refresh before deleting it.',409);
        return json({success:true});
      }
      if (method === "PATCH") {
        const b = (await req.json()) as any;
        const settings = settingsOf(b.settings),
          name = text(b.name, 100, true);
        await ownedImage(settings.logo, id, "logo");
        await ownedImage(settings.banner, id, "banner");
        await ownedImage(settings.registrationBackground, id, "background");
        const changes=await db().batch([
          db().prepare("UPDATE tournaments SET name=?,settings=?,version=version+1 WHERE id=? AND version=? AND deleted_at IS NULL").bind(name,JSON.stringify(settings),id,amount(b.version)),
          db().prepare("UPDATE auctions SET active_player=NULL,active_until=0 WHERE tournament_id=? AND EXISTS(SELECT 1 FROM tournaments WHERE id=? AND (json_extract(settings,'$.archived')=1 OR json_extract(settings,'$.liveEnabled')!=1))").bind(id,id),
        ]);
        if (!changes[0].meta.changes)
          throw new AppError(
            "Settings changed on another screen. Refresh before saving.",
            409,
          );
        return json({ success: true });
      }
    }
    if (["qr", "banner", "logo", "team-logo", "background"].includes(parts[2]) && method === "POST") {
      if (t.settings.archived) throw new AppError("Archived tournament is read only.", 403);
      const b = await body();
      return json({ url: await image(b.image, parts[2], id) });
    }
    if (parts[2] === "version") {
      requireOrganizer(req);
      return json({ version: t.version });
    }
    if (parts[2] === "snapshot") {
      requireOrganizer(req);
      return json({
        tournament: t,
        players: await signedPlayers(await registrations(id)),
        ...(await auction(id)),
      });
    }
    if (parts[2] === "live-player" && method === "POST") {
      if (t.settings.archived) throw new AppError("Archived tournament is read only.", 403);
      const b = await body();
      const regId = b.regId == null ? null : text(b.regId, 80, true);
      if (regId) {
        const result = await db().batch([
          db().prepare("UPDATE auctions SET active_player=?,active_until=? WHERE tournament_id=? AND EXISTS (SELECT 1 FROM players WHERE id=? AND tournament_id=? AND json_extract(data,'$.Status')='Verified') AND NOT EXISTS (SELECT 1 FROM json_each(auctions.state) WHERE json_extract(value,'$.id')=? AND json_extract(value,'$.status')='sold') AND EXISTS(SELECT 1 FROM tournaments WHERE id=? AND deleted_at IS NULL AND COALESCE(json_extract(settings,'$.archived'),0)=0)")
            .bind(regId, Date.now() + 20 * 60 * 1000, id, regId, id, regId,id),
          db().prepare("UPDATE tournaments SET version=version+1 WHERE id=?").bind(id),
        ]);
        if (!result[0].meta.changes) throw new AppError("Only an available verified player can be shown live.", 409);
      } else {
        await db().batch([
          db().prepare("UPDATE auctions SET active_player=NULL,active_until=0 WHERE tournament_id=? AND active_player=?")
            .bind(id, text(b.previousRegId, 80, true)),
          db().prepare("UPDATE tournaments SET version=version+1 WHERE id=?").bind(id),
        ]);
      }
      return json({ success: true });
    }
    if (parts[2] === "live") {
      if (!t.settings.liveEnabled)
        throw new AppError(
          "Live results are not public for this tournament.",
          403,
        );
      const a = await auction(id);
      const liveVersion = t.version + ":" + (a.activePlayerId || "idle");
      if (url.searchParams.get("version") === liveVersion)
        return json({ unchanged: true, version: liveVersion });
      const ps = await registrations(id);
      const publicPlayer = (p: any) => {
        const s = a.auctState.find((s: any) => s.id === p.RegID);
        return {
          id: p.RegID, name: p.Name, role: p.PlayerType,
          playerNumber: p.PlayerNumber, hometown: p.From || "", availability: p.Availability || "",
          photo: p.PhotoThumbURL || p.PhotoURL ? new URL(p.PhotoThumbURL || p.PhotoURL, req.url).href : "",
          originalPhoto: p.PhotoURL ? new URL(p.PhotoURL, req.url).href : "",
          status: s?.status || "pending", soldTo: s?.soldTo || null,
          soldPrice: s?.soldPrice || 0, basePrice: s?.basePrice ?? t.settings.basePrice,
        };
      };
      const verified = ps.filter((p) => p.Status === "Verified");
      const current = !t.settings.archived ? verified.find((p) => p.RegID === a.activePlayerId) : null;
      const currentPlayer = current ? publicPlayer(current) : null;
      return json({
        version: liveVersion,
        archived: !!t.settings.archived,
        teams: a.teams.map((team: any) => ({ ...team, logo: team.logo ? new URL(team.logo, req.url).href : "" })),
        currentPlayer: currentPlayer?.status !== "sold" ? currentPlayer : null,
        players: verified.map(publicPlayer).filter((p) => p.status === "sold"),
      });
    }
    if (parts[2] === "register" && method === "POST") {
      if (!t.settings.registrationOpen || t.settings.archived)
        throw new AppError("Registration is closed.");
      const b = await body();
      const enabled = (key: string) => registrationFieldEnabled(t.settings, key);
      const name = enabled('name') ? text(b.name, 100, true) : '',
        phone = enabled('phone') ? text(b.phone, 10, true) : '',
        ch = enabled('cricHeroesNum') ? text(b.cricHeroesNum, 80, true) : '',
        address = enabled('address') ? text(b.address, 1000, true) : '',
        availability = enabled('availability') ? text(b.availability, 200, true) : '';
      if ((enabled('phone') && !/^\d{10}$/.test(phone)) || (enabled('playerType') && !roles.includes(b.playerType)))
        throw new AppError("Enter a valid phone and player role.");
      const altPhone = enabled('altPhone') ? text(b.altPhone, 10) : '';
      const profile = enabled('cricHeroesProfileURL') ? cricHeroesProfile(b.cricHeroesProfileURL) : '';
      const customAnswers = registrationAnswers(t.settings.registrationFields || [], b.customAnswers);
      if (altPhone && !/^\d{10}$/.test(altPhone))
        throw new AppError("Invalid alternate phone.");
      if (b.agreed !== true)
        throw new AppError("Accept the tournament terms to register.");
      const utr =
        t.settings.fee > 0 ? text(b.utr, 100, true) : crypto.randomUUID();
      const duplicate = await db()
        .prepare(
          "SELECT id FROM players WHERE tournament_id=? AND (phone=? OR utr=?)",
        )
        .bind(id, phone, utr)
        .first();
      if (duplicate)
        throw new AppError(
          "This phone or payment reference is already registered. Contact the organizer.",
          409,
        );
      const uploaded: string[] = [];
      try {
        const photo = enabled('photo') ? await image(b.photoURL, "photo", id) : '';
        if (photo) uploaded.push(photo.split("/").pop()!);
        const thumb = enabled('photo') && b.photoThumbURL
          ? await image(b.photoThumbURL, "photo", id)
          : photo;
        if (thumb !== photo) uploaded.push(thumb.split("/").pop()!);
        const pay =
          t.settings.fee > 0
            ? await image(b.payScreenshotURL, "payment", id)
            : "";
        if (pay) uploaded.push(pay.split("/").pop()!);
        const regId = "REG-" + crypto.randomUUID().slice(0, 13).toUpperCase();
        const p = {
          CardToken: crypto.randomUUID(),
          RegID: regId,
          Name: name,
          Phone: phone,
          AltPhone: altPhone,
          CricHeroesNum: ch,
          CricHeroesProfileURL: profile,
          PlayerType: enabled('playerType') ? b.playerType : 'Not specified',
          Address: address,
          From: enabled('hometown') ? text(b.hometown, 100) : '',
          CustomAnswers: customAnswers,
          CustomFields: (t.settings.registrationFields || []).filter((field: any) => field.type !== 'info').map((field: any) => ({ id: field.id, label: field.label })),
          Availability: availability,
          UTR: t.settings.fee > 0 ? utr : "",
          PhotoURL: photo,
          PhotoThumbURL: thumb,
          PayScreenshotURL: pay,
          Status: "Pending",
          Timestamp: new Date().toISOString(),
          RejectionReason: "",
        };
        await db().batch([
          db().prepare("INSERT INTO player_sequences(tournament_id,last_number) VALUES(?,1) ON CONFLICT(tournament_id) DO UPDATE SET last_number=last_number+1").bind(id),
          db()
            .prepare(
              "INSERT INTO players(id,tournament_id,phone,utr,data,player_number) SELECT ?,?,?,?,json_set(?,'$.Name',CASE WHEN ?='' THEN 'Player P-'||printf('%03d',last_number) ELSE ? END),last_number FROM player_sequences WHERE tournament_id=?",
            )
            .bind(regId, id, phone || regId, utr, JSON.stringify(p), name, name, id),
          db()
            .prepare("UPDATE tournaments SET version=version+1 WHERE id=?")
            .bind(id),
        ]);
        const saved = await db().prepare("SELECT player_number FROM players WHERE id=? AND tournament_id=?").bind(regId, id).first<any>();
        return json({ success: true, regId, cardToken:p.CardToken, playerNumber: "P-" + String(saved.player_number).padStart(3, "0") }, 201);
      } catch (e) {
        await Promise.all(uploaded.map((k) => storage.delete(k)));
        if (String(e).includes("UNIQUE"))
          throw new AppError("Already registered. Contact the organizer.", 409);
        throw e;
      }
    }
    if (parts[2] === "legacy") {
      requireOrganizer(req);
      const b = method === "POST" ? ((await req.json()) as any) : {};
      const action = b.action || url.searchParams.get("action");
      if (method === "GET") {
        if (action === "getAll")
          return json({
            success: true,
            data: await signedPlayers(await registrations(id)),
            hasMore: false,
          });
        if (action === "loadAuction")
          return json({ success: true, ...(await auction(id)) });
        if (action === "getPayment") {
          const p = (await registrations(id)).find(
            (p) => p.RegID === url.searchParams.get("regId"),
          );
          if (!p) throw new AppError("Player not found.", 404);
          return json({
            success: true,
            payScreenshotURL: await assetUrl(req, ctx, p.PayScreenshotURL),
            utr: p.UTR,
          });
        }
      }
      if (t.settings.archived)
        throw new AppError(
          "This tournament is archived. Restore it in settings before making changes.",
        );
      if (method === "POST") {
        if (action === "saveAuction") {
          const regs = await registrations(id);
          const a = normalizeAuction(b.teams, b.auctState, regs);
          await Promise.all(a.teams.map(team => ownedImage(team.logo, id, "team-logo")));
          const result = await db().batch([
            db()
              .prepare(
                "UPDATE auctions SET teams=?,state=?,revision=revision+1 WHERE tournament_id=? AND revision=? AND NOT EXISTS (SELECT 1 FROM json_each(?) s LEFT JOIN players p ON p.id=json_extract(s.value,'$.id') AND p.tournament_id=? WHERE p.id IS NULL OR (json_extract(s.value,'$.status')='sold' AND json_extract(p.data,'$.Status')!='Verified'))",
              )
              .bind(
                JSON.stringify(a.teams),
                JSON.stringify(a.state),
                id,
                amount(b.revision),
                JSON.stringify(a.state),
                id,
              ),
            db().prepare("UPDATE auctions SET active_player=NULL,active_until=0 WHERE tournament_id=? AND EXISTS (SELECT 1 FROM json_each(auctions.state) WHERE json_extract(value,'$.id')=auctions.active_player AND json_extract(value,'$.status')='sold')").bind(id),
            db()
              .prepare("UPDATE tournaments SET version=version+1 WHERE id=?")
              .bind(id),
          ]);
          if (!result[0].meta.changes)
            throw new AppError(
              "Auction changed on another screen. Your changes were not saved. Refresh and retry.",
              409,
            );
          return json({ success: true, revision: b.revision + 1 });
        }
        const regId = text(b.regId, 80, true);
        const row = await db()
          .prepare("SELECT data FROM players WHERE id=? AND tournament_id=?")
          .bind(regId, id)
          .first<any>();
        if (!row) throw new AppError("Player not found.", 404);
        const p = JSON.parse(row.data);
        const a = await auction(id);
        if (
          a.auctState.some((s: any) => s.id === regId && s.status === "sold") &&
          (action === "deletePlayer" || b.status !== "Verified")
        )
          throw new AppError(
            "Reset this player in the auction before deleting or changing verification.",
          );
        if (action === "updateStatus") {
          if (
            !["Pending", "Verified", "Rejected", "Cancelled"].includes(b.status)
          )
            throw new AppError("Invalid registration status.");
          p.EditRevision = crypto.randomUUID();
          p.Status = b.status;
          p.RejectionReason = text(b.reason, 1000);
          p.VerifiedBy = ctx.user?.email;
          const changed = await db().batch([
            db()
              .prepare(
                "UPDATE players SET data=? WHERE id=? AND tournament_id=? AND data=? AND (?='Verified' OR NOT EXISTS (SELECT 1 FROM auctions a,json_each(a.state) s WHERE a.tournament_id=? AND json_extract(s.value,'$.id')=? AND json_extract(s.value,'$.status')='sold'))",
              )
              .bind(
                JSON.stringify(p),
                regId,
                id,
                row.data,
                b.status,
                id,
                regId,
              ),
            db()
              .prepare("UPDATE tournaments SET version=version+1 WHERE id=?")
              .bind(id),
          ]);
          if (!changed[0].meta.changes)
            throw new AppError(
              "Player changed on another screen. Refresh and retry.",
              409,
            );
          return json({ success: true });
        }
        if (action === "deletePlayer") {
          const changed = await db().batch([
            db()
              .prepare(
                "DELETE FROM players WHERE id=? AND tournament_id=? AND NOT EXISTS (SELECT 1 FROM auctions a,json_each(a.state) s WHERE a.tournament_id=? AND json_extract(s.value,'$.id')=? AND json_extract(s.value,'$.status')='sold')",
              )
              .bind(regId, id, id, regId),
            db()
              .prepare(
                "UPDATE auctions SET state=(SELECT COALESCE(json_group_array(json(value)), '[]') FROM json_each(auctions.state) WHERE json_extract(value,'$.id')!=?),revision=revision+1 WHERE tournament_id=? AND NOT EXISTS (SELECT 1 FROM players WHERE id=? AND tournament_id=?)",
              )
              .bind(regId, id, regId, id),
            db()
              .prepare("UPDATE tournaments SET version=version+1 WHERE id=?")
              .bind(id),
          ]);
          if (!changed[0].meta.changes)
            throw new AppError(
              "Player was sold on another screen. Reset the auction result before deleting.",
              409,
            );
          await Promise.all(
            [p.PhotoURL, p.PhotoThumbURL, p.PayScreenshotURL]
              .filter(Boolean)
              .map((url: string) =>
                storage.delete(url.split("/").pop()!),
              ),
          );
          return json({ success: true });
        }
      }
    }
    throw new AppError("Unsupported action.", 400);
  }
  try {
    const response = await handle(req, parts);
    if (
      req.method !== "GET" &&
      response.ok &&
      parts[0] === "tournaments" &&
      parts[1]
    )
      await enqueueSync(env, parts[1]);
    return response;
  } catch (e) {
    if (e instanceof AppError)
      return json({ success: false, error: e.message }, e.status);
    console.error("API failure", e);
    return json(
      {
        success: false,
        error: "Could not complete the request. Please retry.",
      },
      500,
    );
  }
}
