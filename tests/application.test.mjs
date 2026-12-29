import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs/promises";
import worker from "../backend/src/index.ts";
import { assetStorage } from "../backend/src/storage.ts";
import { drainSync } from "../backend/src/sheets.ts";
class DB {
  constructor(sqlite) {
    this.db = sqlite;
  }
  prepare(sql) {
    const db = this.db;
    return {
      params: [],
      bind(...params) {
        this.params = params;
        return this;
      },
      async first() {
        return db.prepare(sql).get(...this.params) || null;
      },
      async all() {
        return { results: db.prepare(sql).all(...this.params) };
      },
      sync() {
        const r = db.prepare(sql).run(...this.params);
        return { meta: { changes: Number(r.changes) } };
      },
      async run() {
        return this.sync();
      },
    };
  }
  async batch(statements) {
    this.db.exec("BEGIN");
    try {
      const r = statements.map((s) => s.sync());
      this.db.exec("COMMIT");
      return r;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
}
class Bucket {
  files = new Map();
  async put(key, bytes, metadata) {
    this.files.set(key, {
      bytes: new Uint8Array(await new Response(bytes).arrayBuffer()),
      ...metadata,
    });
  }
  async get(key) {
    const f = this.files.get(key);
    return f ? { ...f, body: f.bytes } : null;
  }
  async delete(key) {
    this.files.delete(key);
  }
}
async function fixture(databaseAssets = false) {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of ["0001_tournaments.sql", "0002_accounts_and_sync.sql", "0003_database_assets.sql", "0004_live_player.sql", "0005_player_numbers.sql", "0006_support_messages.sql", "0007_tournament_trash.sql"])
    sqlite.exec(
      await fs.readFile(
        new URL("../backend/migrations/" + file, import.meta.url),
        "utf8",
      ),
    );
  const env = {
    DB: new DB(sqlite),
    ...(databaseAssets ? {} : { BUCKET: new Bucket() }),
    FRONTEND_ORIGIN: "https://example.github.io",
    ADMIN_EMAIL: "admin@example.test",
    ADMIN_SETUP_TOKEN: "local-test-setup-token",
    ASSET_SIGNING_KEY: "local-test-asset-signing-key-32-bytes-long",
  };
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  async function call(
    path,
    body,
    token,
    method = body ? "POST" : "GET",
    status = 200,
  ) {
    const r = await worker.fetch(
      new Request("https://api.example.test/api" + path, {
        method,
        headers: {
          Origin: env.FRONTEND_ORIGIN,
          ...(token ? { Authorization: "Bearer " + token } : {}),
          ...(body && !(body instanceof FormData)
            ? { "Content-Type": "application/json" }
            : {}),
        },
        ...(body
          ? { body: body instanceof FormData ? body : JSON.stringify(body) }
          : {}),
      }),
      env,
      ctx,
    );
    const d = await r.json();
    await Promise.all(waits.splice(0));
    assert.equal(r.status, status, JSON.stringify(d));
    return d;
  }
  const admin = await call("/auth/bootstrap", {
    email: env.ADMIN_EMAIL,
    password: "test-admin-password-123",
    setupToken: env.ADMIN_SETUP_TOKEN,
  });
  return { env, sqlite, call, admin, waits };
}
const image = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF1cAAAAASUVORK5CYII=",
    "base64",
  ),
);
const registration = {
  name: "Arjun O'Neil",
  phone: "9876500011",
  cricHeroesNum: "CH-01",
  playerType: "Batsman",
  address: "Test address",
  availability: "Full tournament",
  agreed: true,
};
const settings = { fee: 0, registrationOpen: true, liveEnabled: true };
test("independent login, administrator creation rights, scoped one-time owner invitations", async () => {
  const { call, admin, sqlite } = await fixture();
  await call(
    "/auth/bootstrap",
    {
      email: "admin@example.test",
      password: "test-password-again",
      setupToken: "local-test-setup-token",
    },
    null,
    "POST",
    409,
  );
  await call(
    "/auth/login",
    { email: "admin@example.test", password: "incorrect" },
    null,
    "POST",
    401,
  );
  const session = await call("/auth/login", {
    email: "admin@example.test",
    password: "test-admin-password-123",
  });
  assert.ok(session.token);
  const a = await call(
      "/tournaments",
      { name: "Tournament A", settings },
      admin.token,
      "POST",
      201,
    ),
    b = await call(
      "/tournaments",
      { name: "Tournament B", settings },
      admin.token,
      "POST",
      201,
    );
  const invite = await call(
    "/tournaments/" + a.id + "/invites",
    { email: "owner@example.test" },
    admin.token,
  );
  const owner = await call("/auth/accept-invite", {
    email: "owner@example.test",
    password: "owner-test-password-123",
    token: invite.token,
  });
  assert.equal(owner.tournamentId, a.id);
  await call(
    "/auth/accept-invite",
    { email: "owner@example.test", token: invite.token },
    owner.token,
    "POST",
    410,
  );
  const list = await call("/tournaments", null, owner.token);
  assert.deepEqual(
    list.tournaments.map((t) => t.id),
    [a.id],
  );
  await call(
    "/tournaments",
    { name: "Unauthorized tournament", settings },
    owner.token,
    "POST",
    403,
  );
  await call(
    "/tournaments/" + b.id + "/snapshot",
    null,
    owner.token,
    "GET",
    403,
  );
  await call(
    "/tournaments/" + b.id + "/legacy?action=getAll",
    null,
    owner.token,
    "GET",
    403,
  );
  await call(
    "/tournaments/" + a.id + "/invites",
    { email: "outsider@example.test" },
    owner.token,
    "POST",
    403,
  );
  await call("/tournaments/" + a.id + "/snapshot", null, null, "GET", 401);
  const me = await call("/auth/session", null, owner.token);
  assert.equal(me.role, "organizer");
  assert.equal(me.admin, false);
  await call("/auth/logout", {}, owner.token);
  await call(
    "/tournaments/" + a.id + "/snapshot",
    null,
    owner.token,
    "GET",
    401,
  );
  const rows = sqlite.prepare("SELECT password_hash FROM users").all();
  assert.ok(rows.every((r) => r.password_hash.length === 64));
});
for (const databaseAssets of [false, true]) {
test(`public registration preserves original bytes and privacy (${databaseAssets ? "database" : "R2"} storage)`, async () => {
  const { env, call, admin } = await fixture(databaseAssets);
  const a = await call(
    "/tournaments",
    {
      name: "Original-quality test",
      settings: { ...settings, fee: 222, paymentPhone: "9999900000" },
    },
    admin.token,
    "POST",
    201,
  );
  const root = "/tournaments/" + a.id;
  const form = new FormData();
  for (const [k, v] of Object.entries({ ...registration, utr: "QA-UTR-1234" }))
    form.set(k, String(v));
  form.set(
    "photoURL",
    new File([image], "original.png", { type: "image/png" }),
  );
  form.set(
    "photoThumbURL",
    new File([image], "preview.png", { type: "image/png" }),
  );
  form.set(
    "payScreenshotURL",
    new File([image], "receipt.png", { type: "image/png" }),
  );
  const p = await call(root + "/register", form, null, "POST", 201);
  let snap = await call(root + "/snapshot", null, admin.token);
  assert.equal(snap.players.length, 1);
  assert.ok(!JSON.stringify(snap).includes("base64"));
  const original = snap.players[0].PhotoURL,
    receipt = snap.players[0].PayScreenshotURL;
  const key = new URL(original).pathname.split("/").pop();
  assert.deepEqual(new Uint8Array(await new Response((await assetStorage(env).get(key)).body).arrayBuffer()), image);
  assert.notEqual(snap.players[0].PhotoThumbURL, original);
  let imageResponse = await worker.fetch(new Request(original), env, {
    waitUntil() {},
  });
  assert.equal(imageResponse.status, 200);
  assert.deepEqual(new Uint8Array(await imageResponse.arrayBuffer()), image);
  imageResponse = await worker.fetch(new Request(receipt.split("?")[0]), env, {
    waitUntil() {},
  });
  assert.equal(imageResponse.status, 403);
  const teams = [
      { id: "t1", name: "Green XI", color: "#34D399", initialBudget: 100000 },
    ],
    state = [
      {
        id: p.regId,
        status: "sold",
        soldTo: "t1",
        soldPrice: 5500,
        basePrice: 3000,
      },
    ];
  await call(
    root + "/legacy",
    { action: "saveAuction", teams, auctState: state, revision: snap.revision },
    admin.token,
    "POST",
    400,
  );
  await call(
    root + "/legacy",
    { action: "updateStatus", regId: p.regId, status: "Verified" },
    admin.token,
  );
  snap = await call(root + "/snapshot", null, admin.token);
  await call(
    root + "/legacy",
    { action: "saveAuction", teams, auctState: state, revision: snap.revision },
    admin.token,
  );
  await call(
    root + "/legacy",
    { action: "saveAuction", teams, auctState: state, revision: snap.revision },
    admin.token,
    "POST",
    409,
  );
  snap = await call(root + "/snapshot", null, admin.token);
  assert.equal(snap.teams[0].budget, 94500);
  await call(
    root + "/legacy",
    {
      action: "saveAuction",
      teams,
      auctState: [{ ...state[0], soldPrice: 100001 }],
      revision: snap.revision,
    },
    admin.token,
    "POST",
    400,
  );
  const live = await call(root + "/live");
  assert.ok(!JSON.stringify(live).includes(registration.phone));
  assert.ok(!JSON.stringify(live).includes("QA-UTR"));
  await call(
    root + "/legacy",
    { action: "deletePlayer", regId: p.regId },
    admin.token,
    "POST",
    400,
  );
  const sync = await call(root + "/sync", null, admin.token);
  assert.equal(sync.sync.status, "not_configured");
});
}
test("Google Sheets automatically creates one workbook per tournament, batches updates and retries failures", async () => {
  const { env, call, admin } = await fixture();
  env.GOOGLE_OAUTH_CLIENT_ID = "test-client";
  env.GOOGLE_OAUTH_CLIENT_SECRET = "test-secret";
  env.GOOGLE_OAUTH_REFRESH_TOKEN = "test-refresh";
  const actualFetch = globalThis.fetch;
  const calls = [];
  let created = 0,
    fail = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, body: init.body });
    let d = {};
    if (url.includes("oauth2.googleapis.com"))
      d = { access_token: "test-google-access-token", expires_in: 3600 };
    else if (url.includes("/drive/v3/files?q=")) d = { files: [] };
    else if (url.includes("/drive/v3/files?"))
      d = { id: "spreadsheet-" + ++created };
    else if (url.includes("?fields=sheets.properties")) d = { sheets: [] };
    if (fail && url.includes("/values:batchUpdate"))
      return Response.json(
        { error: { message: "Simulated quota limit" } },
        { status: 429 },
      );
    return Response.json(d);
  };
  try {
    const a = await call(
      "/tournaments",
      { name: "Auto Sheet A", settings },
      admin.token,
      "POST",
      201,
    );
    await drainSync(env);
    let sync = (await call("/tournaments/" + a.id + "/sync", null, admin.token))
      .sync;
    assert.equal(sync.status, "synced", JSON.stringify(sync));
    assert.equal(created, 1);
    assert.match(sync.url, /spreadsheet-1/);
    await call("/tournaments/" + a.id + "/sync", {}, admin.token);
    await drainSync(env);
    assert.equal(created, 1, "Updating a tournament reuses its existing Sheet");
    fail = true;
    const b = await call(
      "/tournaments",
      { name: "Auto Sheet B", settings },
      admin.token,
      "POST",
      201,
    );
    await drainSync(env);
    sync = (await call("/tournaments/" + b.id + "/sync", null, admin.token))
      .sync;
    assert.equal(sync.status, "error");
    assert.match(sync.last_error, /quota/);
    fail = false;
    await drainSync(env);
    sync = (await call("/tournaments/" + b.id + "/sync", null, admin.token))
      .sync;
    assert.equal(sync.status, "synced");
    assert.equal(created, 2, "Retries never create a second workbook");
    assert.ok(
      calls.some(
        (c) =>
          c.url.includes("/values:batchUpdate") &&
          JSON.parse(c.body).valueInputOption === "RAW",
      ),
    );
  } finally {
    globalThis.fetch = actualFetch;
  }
});

test("database images span chunks without altering bytes and delete completely", async () => {
  const { env, sqlite } = await fixture(true);
  const storage = assetStorage(env);
  const bytes = new Uint8Array(800000);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
  await storage.put("large", bytes, {httpMetadata: {contentType: "image/png"}, customMetadata: {kind: "payment", tid: "test"}});
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM asset_chunks").get().n, 4);
  const file = await storage.get("large");
  assert.deepEqual(file.body, bytes);
  assert.equal(file.customMetadata.kind, "payment");
  await storage.delete("large");
  assert.equal(await storage.get("large"), null);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM asset_chunks").get().n, 0);
});

test("CricHeroes links are validated, saved on registration, and editable only within the owner's tournament", async () => {
  const { call, admin } = await fixture(true);
  const t = await call('/tournaments', {name:'Profile test',settings}, admin.token, 'POST', 201);
  const root='/tournaments/'+t.id;
  const profile='https://cricheroes.com/player-profile/9558182/cricheroes-user/stats';
  const body={...registration,photoURL:'data:image/png;base64,'+Buffer.from(image).toString('base64'),cricHeroesProfileURL:profile};
  await call(root+'/register',{...body,cricHeroesProfileURL:'https://cricheroes.com.evil.test/player-profile/1/test'},null,'POST',400);
  const p=await call(root+'/register',body,null,'POST',201);
  let snap=await call(root+'/snapshot',null,admin.token);
  assert.equal(snap.players[0].CricHeroesProfileURL,profile);
  await call(root+'/cricheroes',{regId:p.regId,profileURL:profile},null,'POST',401);
  const other=await call('/tournaments',{name:'Other owner',settings},admin.token,'POST',201);
  const invite=await call('/tournaments/'+other.id+'/invites',{email:'scoped@example.test'},admin.token);
  const owner=await call('/auth/accept-invite',{email:'scoped@example.test',password:'owner-password-test-123',token:invite.token});
  await call(root+'/cricheroes',{regId:p.regId,profileURL:profile},owner.token,'POST',403);
  await call(root+'/cricheroes',{regId:p.regId,profileURL:'javascript:alert(1)'},admin.token,'POST',400);
  await call(root+'/cricheroes',{regId:p.regId,profileURL:'https://www.cricheroes.com/player-profile/12345/another-player?source=share'},admin.token);
  const updated=await call(root+'/snapshot',null,admin.token);
  assert.equal(updated.players[0].CricHeroesProfileURL,'https://cricheroes.com/player-profile/12345/another-player/stats');
  assert.ok(updated.tournament.version>snap.tournament.version);
  await call(root+'/cricheroes',{regId:p.regId,profileURL:''},admin.token);
  snap=await call(root+'/snapshot',null,admin.token);
  assert.equal(snap.players[0].CricHeroesProfileURL,'');
});

test('live audience sees only completed signings and the authorized current player, never the waiting queue', async () => {
  const { call, admin, sqlite } = await fixture();
  const t = await call('/tournaments', { name: 'Audience Night', settings }, admin.token, 'POST', 201);
  const root = '/tournaments/' + t.id;
  const ids = [];
  for (let i = 0; i < 3; i++) {
    const p = await call(root + '/register', { ...registration, name: ['Current Player', 'Hidden Waiting Player', 'Unverified Player'][i], phone: '987650002' + i, photoURL: 'data:image/png;base64,' + Buffer.from(image).toString('base64') }, null, 'POST', 201);
    ids.push(p.regId);
    if (i < 2) await call(root + '/legacy', { action: 'updateStatus', regId: p.regId, status: 'Verified' }, admin.token);
  }
  let live = await call(root + '/live');
  assert.equal(live.players.length, 0);
  assert.equal(live.currentPlayer, null);
  await call(root + '/live-player', { regId: ids[0] }, null, 'POST', 401);
  await call(root + '/live-player', { regId: ids[2] }, admin.token, 'POST', 409);
  await call(root + '/live-player', { regId: 'missing' }, admin.token, 'POST', 409);
  await call(root + '/live-player', { regId: ids[0] }, admin.token);
  live = await call(root + '/live');
  assert.equal(live.currentPlayer.id, ids[0]);
  assert.equal(live.currentPlayer.basePrice, 3000);
  assert.equal(live.players.length, 0);
  assert.ok(!JSON.stringify(live).includes('Hidden Waiting Player'));
  assert.ok(!JSON.stringify(live).includes(registration.address));
  assert.ok(!JSON.stringify(live).includes('9876500020'));
  const unchanged = await call(root + '/live?version=' + encodeURIComponent(live.version));
  assert.equal(unchanged.unchanged, true);
  // An older browser closing its bid must not clear a newer browser's selection.
  await call(root + '/live-player', { regId: ids[1] }, admin.token);
  await call(root + '/live-player', { regId: null, previousRegId: ids[0] }, admin.token);
  live = await call(root + '/live');
  assert.equal(live.currentPlayer.id, ids[1]);
  // Expiry changes the public version even if no other tournament update happened.
  sqlite.prepare('UPDATE auctions SET active_until=0 WHERE tournament_id=?').run(t.id);
  const expired = await call(root + '/live?version=' + encodeURIComponent(live.version));
  assert.equal(expired.currentPlayer, null);
  assert.notEqual(expired.version, live.version);
  await call(root + '/live-player', { regId: ids[0] }, admin.token);
  const snap = await call(root + '/snapshot', null, admin.token);
  await call(root + '/legacy', { action: 'saveAuction', revision: snap.revision, teams: [{ id: 'one', name: 'Midnight XI', color: '#54d8ba', initialBudget: 100000 }], auctState: [{ id: ids[0], status: 'sold', soldTo: 'one', soldPrice: 8000, basePrice: 3000 }] }, admin.token);
  live = await call(root + '/live');
  assert.equal(live.currentPlayer, null);
  assert.equal(live.players.length, 1);
  assert.equal(live.players[0].soldTo, 'one');
  assert.equal(live.players[0].soldPrice, 8000);
  assert.equal(live.teams[0].budget, 92000);
  assert.equal(sqlite.prepare('SELECT active_player FROM auctions WHERE tournament_id=?').get(t.id).active_player, null);
  await call(root + '/live-player', { regId: ids[0] }, admin.token, 'POST', 409);
  const other = await call('/tournaments', { name: 'Another tournament', settings }, admin.token, 'POST', 201);
  await call('/tournaments/' + other.id + '/live-player', { regId: ids[1] }, admin.token, 'POST', 409);
  const inv = await call(root + '/invites', { email: 'audience-owner@example.test' }, admin.token);
  const owner = await call('/auth/accept-invite', { token: inv.token, email: 'audience-owner@example.test', password: 'audience-owner-password-123' });
  await call('/tournaments/' + other.id + '/live-player', { regId: ids[1] }, owner.token, 'POST', 403);
});

test('player numbers stay stable and are never reused; public hometown is separate from private address and phone', async () => {
  const { call, admin } = await fixture();
  const t = await call('/tournaments', { name: 'Numbered auction', settings }, admin.token, 'POST', 201);
  const root = '/tournaments/' + t.id;
  async function register(i, hometown = '') {
    return call(root + '/register', { ...registration, name: 'Numbered Player ' + i, phone: '987650020' + i, hometown, photoURL: 'data:image/png;base64,' + Buffer.from(image).toString('base64') }, null, 'POST', 201);
  }
  const first = await register(0, 'Hyderabad');
  const second = await register(1);
  assert.equal(first.playerNumber, 'P-001');
  assert.equal(second.playerNumber, 'P-002');
  await call(root + '/legacy', { action: 'deletePlayer', regId: second.regId }, admin.token);
  const third = await register(2);
  assert.equal(third.playerNumber, 'P-003');
  const concurrent = await Promise.all([register(3), register(4)]);
  assert.deepEqual(concurrent.map(p => p.playerNumber).sort(), ['P-004', 'P-005']);
  let snap = await call(root + '/snapshot', null, admin.token);
  assert.equal(snap.players.find(p => p.RegID === first.regId).PlayerNumber, 'P-001');
  assert.equal(snap.players.find(p => p.RegID === first.regId).From, 'Hyderabad');
  await call(root + '/legacy', { action: 'updateStatus', regId: first.regId, status: 'Verified' }, admin.token);
  await call(root + '/live-player', { regId: first.regId }, admin.token);
  let live = await call(root + '/live');
  assert.equal(live.currentPlayer.playerNumber, 'P-001');
  assert.equal(live.currentPlayer.hometown, 'Hyderabad');
  assert.equal(live.currentPlayer.availability, registration.availability);
  assert.ok(!JSON.stringify(live).includes(registration.address));
  assert.ok(!JSON.stringify(live).includes('9876500200'));
  await call(root + '/player-profile', { regId: first.regId, hometown: 'Chittoor' }, null, 'POST', 401);
  await call(root + '/player-profile', { regId: first.regId, hometown: 'Chittoor' }, admin.token);
  live = await call(root + '/live');
  assert.equal(live.currentPlayer.hometown, 'Chittoor');
  await call(root + '/player-profile', { regId: first.regId, hometown: '' }, admin.token);
  live = await call(root + '/live');
  assert.equal(live.currentPlayer.hometown, '');
  snap = await call(root + '/snapshot', null, admin.token);
  assert.equal(snap.players.find(p => p.RegID === first.regId).Address, registration.address);
  const other = await call('/tournaments', { name: 'Other numbered auction', settings }, admin.token, 'POST', 201);
  await call('/tournaments/' + other.id + '/player-profile', { regId: first.regId, hometown: 'Wrong tournament' }, admin.token, 'POST', 404);
});

test('existing registrations receive chronological per-tournament player numbers during migration', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(await fs.readFile(new URL('../backend/migrations/0001_tournaments.sql', import.meta.url), 'utf8'));
  for (const id of ['one','two']) db.prepare('INSERT INTO tournaments(id,name,settings,created_at) VALUES(?,?,?,?)').run(id,id,'{}','2026-01-01');
  for (const [id, tournament] of [['a','one'],['b','two'],['c','one']]) db.prepare('INSERT INTO players(id,tournament_id,phone,utr,data) VALUES(?,?,?,?,?)').run(id,tournament,id,id,'{}');
  db.exec(await fs.readFile(new URL('../backend/migrations/0005_player_numbers.sql', import.meta.url), 'utf8'));
  assert.deepEqual(db.prepare('SELECT player_number FROM players ORDER BY rowid').all().map(p => p.player_number), [1,1,2]);
  assert.equal(db.prepare('SELECT last_number FROM player_sequences WHERE tournament_id=?').get('one').last_number, 2);
  assert.equal(db.prepare('SELECT last_number FROM player_sequences WHERE tournament_id=?').get('two').last_number, 1);
  db.close();
});

test('all registration themes can be saved independently per tournament and invalid themes are rejected', async () => {
  const { registrationThemes } = await import('../backend/src/registration-themes.ts');
  const { call, admin } = await fixture();
  assert.ok(registrationThemes.length >= 10);
  assert.equal(new Set(registrationThemes.map(t => t.id)).size, registrationThemes.length);
  const a = await call('/tournaments', { name: 'Theme owner', settings }, admin.token, 'POST', 201);
  const b = await call('/tournaments', { name: 'Other theme owner', settings }, admin.token, 'POST', 201);
  for (const theme of registrationThemes) {
    const t = (await call('/tournaments/' + a.id)).tournament;
    await call('/tournaments/' + a.id, { name: t.name, settings: { ...t.settings, registrationTheme: theme.id }, version: t.version }, admin.token, 'PATCH');
    const updated = (await call('/tournaments/' + a.id)).tournament;
    assert.equal(updated.settings.registrationTheme, theme.id);
    assert.equal(updated.settings.registrationOpen, true);
    assert.equal((await call('/tournaments/' + b.id)).tournament.settings.registrationTheme, 'midnight');
  }
  const t = (await call('/tournaments/' + a.id)).tournament;
  await call('/tournaments/' + a.id, { name: t.name, settings: { ...t.settings, registrationTheme: 'not-a-theme' }, version: t.version }, admin.token, 'PATCH', 400);
  const invitation = await call('/tournaments/' + a.id + '/invites', { email: 'theme-owner@example.test' }, admin.token);
  const owner = await call('/auth/accept-invite', { token: invitation.token, email: 'theme-owner@example.test', password: 'theme-owner-password-123' });
  await call('/tournaments/' + a.id, { name: t.name, settings: { ...t.settings, registrationTheme: 'rose' }, version: t.version }, owner.token, 'PATCH');
  const other = (await call('/tournaments/' + b.id)).tournament;
  await call('/tournaments/' + b.id, { name: other.name, settings: { ...other.settings, registrationTheme: 'rose' }, version: other.version }, owner.token, 'PATCH', 403);
});

for (const databaseAssets of [false, true]) {
  test(`tournament and team logos preserve image bytes, persist through auction saves and reject foreign images (${databaseAssets ? 'D1' : 'R2'})`, async () => {
    const { call, admin, env } = await fixture(databaseAssets);
    const a = await call('/tournaments', { name: 'Logo tournament', settings }, admin.token, 'POST', 201);
    const b = await call('/tournaments', { name: 'Foreign tournament', settings }, admin.token, 'POST', 201);
    const root = '/tournaments/' + a.id;
    const payload = { image: 'data:image/png;base64,' + Buffer.from(image).toString('base64') };
    await call(root + '/logo', payload, null, 'POST', 401);
    const logo = await call(root + '/logo', payload, admin.token);
    const cover = await call(root + '/banner', payload, admin.token);
    const teamLogo = await call(root + '/team-logo', payload, admin.token);
    for (const uploaded of [logo, cover, teamLogo]) {
      const key = uploaded.url.split('/').pop();
      assert.deepEqual(new Uint8Array(await new Response((await assetStorage(env).get(key)).body).arrayBuffer()), image);
    }
    let t = (await call(root)).tournament;
    await call(root, { name: t.name, settings: { ...t.settings, logo: logo.url, banner: cover.url, registrationTheme: 'violet' }, version: t.version }, admin.token, 'PATCH');
    t = (await call(root)).tournament;
    assert.equal(t.settings.logo, 'https://api.example.test' + logo.url);
    assert.equal(t.settings.banner, 'https://api.example.test' + cover.url);
    assert.equal(t.settings.registrationTheme, 'violet');
    const open = await call('/open-tournaments');
    assert.equal(open.tournaments.find(x => x.id === a.id).logo, t.settings.logo);
    const team = { id: 'one', name: 'Logo XI', color: '#54d8ba', initialBudget: 100000, logo: teamLogo.url };
    await call(root + '/legacy', { action: 'saveAuction', teams: [team], auctState: [], revision: 0 }, admin.token);
    let snap = await call(root + '/snapshot', null, admin.token);
    assert.equal(snap.teams[0].logo, teamLogo.url);
    assert.equal(snap.teams[0].budget, 100000);
    assert.equal((await call(root + '/live')).teams[0].logo, 'https://api.example.test' + teamLogo.url);
    await call(root + '/legacy', { action: 'saveAuction', teams: [{ ...team, name: 'Renamed XI' }], auctState: [], revision: snap.revision }, admin.token);
    snap = await call(root + '/snapshot', null, admin.token);
    assert.equal(snap.teams[0].logo, teamLogo.url);
    for (const invalidLogo of ['https://evil.test/logo.png', logo.url]) {
      await call(root + '/legacy', { action: 'saveAuction', teams: [{ ...team, logo: invalidLogo }], auctState: [], revision: snap.revision }, admin.token, 'POST', 400);
    }
    await call('/tournaments/' + b.id + '/legacy', { action: 'saveAuction', teams: [team], auctState: [], revision: 0 }, admin.token, 'POST', 400);
    const other = (await call('/tournaments/' + b.id)).tournament;
    await call('/tournaments/' + b.id, { name: other.name, settings: { ...other.settings, logo: logo.url }, version: other.version }, admin.token, 'PATCH', 400);
    await call(root + '/legacy', { action: 'saveAuction', teams: [{ ...team, logo: '' }], auctState: [], revision: snap.revision }, admin.token);
    snap = await call(root + '/snapshot', null, admin.token);
    assert.equal(snap.teams[0].logo, '');
    assert.equal(snap.teams[0].budget, 100000);
    const invalidImage = { image: 'data:image/png;base64,' + Buffer.from('not an image').toString('base64') };
    await call(root + '/team-logo', invalidImage, admin.token, 'POST', 400);
    const archivedSettings = { ...snap.tournament.settings, archived: true };
    await call(root, { name: snap.tournament.name, settings: archivedSettings, version: snap.tournament.version }, admin.token, 'PATCH');
    await call(root + '/team-logo', payload, admin.token, 'POST', 403);
  });
}

test('registration features validate custom answers, respect removed fields and keep answers private after configuration changes', async () => {
  const { call, admin } = await fixture();
  const hidden = ['cricHeroesNum','cricHeroesProfileURL','altPhone','address','hometown','availability','photo'];
  const feature = (id, type, extra = {}) => ({ id, type, label: id, required: true, options: [], content: '', ...extra });
  const fields = [feature('note','text'), feature('size','select',{ options: ['M','L',''] }), feature('number','number'), feature('birth','date'), feature('confirm','checkbox'), feature('instructions','info',{ content: 'Bring your own kit.' })];
  const a = await call('/tournaments', { name: 'Flexible form', settings: { ...settings, hiddenRegistrationFields: hidden, registrationFields: fields, registrationDisplay: { date: false, venue: false, fee: false, basePrice: true } } }, admin.token, 'POST', 201);
  const root = '/tournaments/' + a.id;
  const answers = { note: 'PRIVATE-NOTE-123', size: 'L', number: 18.5, birth: '2000-02-29', confirm: true };
  const body = { name: 'Custom player', phone: '9876500300', playerType: 'Bowler', agreed: true, customAnswers: answers };
  await call(root + '/register', { ...body, customAnswers: {} }, null, 'POST', 400);
  for (const invalid of [{ size: 'XL' }, { number: 'not-a-number' }, { birth: '2026-02-30' }, { confirm: false }]) await call(root + '/register', { ...body, customAnswers: { ...answers, ...invalid } }, null, 'POST', 400);
  const form = new FormData();
  for (const [key, value] of Object.entries(body)) form.set(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  const p = await call(root + '/register', form, null, 'POST', 201);
  let snap = await call(root + '/snapshot', null, admin.token);
  const player = snap.players.find(x => x.RegID === p.regId);
  assert.equal(player.Address, ''); assert.equal(player.PhotoURL, ''); assert.equal(player.CricHeroesNum, '');
  assert.equal(player.CustomAnswers.number, 18.5); assert.equal(player.CustomAnswers.confirm, true); assert.equal(player.CustomAnswers.note, 'PRIVATE-NOTE-123');
  assert.ok(!('instructions' in player.CustomAnswers));
  assert.equal(player.CustomFields.find(f => f.id === 'size').label, 'size');
  assert.equal(snap.tournament.settings.registrationDisplay.date, false);
  assert.equal(snap.tournament.settings.registrationDisplay.basePrice, true);
  assert.deepEqual(snap.tournament.settings.registrationFields.find(f => f.id === 'size').options, ['M','L']);
  await call(root + '/legacy', { action: 'updateStatus', regId: p.regId, status: 'Verified' }, admin.token);
  await call(root + '/live-player', { regId: p.regId }, admin.token);
  const live = await call(root + '/live');
  assert.ok(!JSON.stringify(live).includes('PRIVATE-NOTE-123'));
  assert.ok(!JSON.stringify(live).includes('CustomAnswers'));
  snap = await call(root + '/snapshot', null, admin.token);
  const allHidden = (await import('../backend/src/registration-fields.ts')).registrationBuiltIns.map(f => f.id);
  await call(root, { name: snap.tournament.name, version: snap.tournament.version, settings: { ...snap.tournament.settings, hiddenRegistrationFields: allHidden, registrationFields: [] } }, admin.token, 'PATCH');
  const anonymous = await call(root + '/register', { agreed: true }, null, 'POST', 201);
  const anonymousAgain = await call(root + '/register', { agreed: true }, null, 'POST', 201);
  snap = await call(root + '/snapshot', null, admin.token);
  const hiddenPlayer = snap.players.find(x => x.RegID === anonymous.regId);
  assert.equal(hiddenPlayer.Name, 'Player ' + anonymous.playerNumber);
  assert.equal(hiddenPlayer.Phone, ''); assert.equal(hiddenPlayer.PlayerType, 'Not specified');
  assert.notEqual(anonymousAgain.playerNumber, anonymous.playerNumber);
  assert.equal(snap.players.find(x => x.RegID === p.regId).CustomAnswers.note, 'PRIVATE-NOTE-123');
  assert.equal(snap.players.find(x => x.RegID === p.regId).CustomFields.find(f => f.id === 'size').label, 'size');
  for (const invalidSettings of [{ hiddenRegistrationFields: ['not-real'] }, { registrationFields: [feature('same','text'),feature('same','text')] }, { registrationFields: [feature('bad','script')] }, { registrationFields: [feature('bad','select',{ options: [] })] }]) await call(root, { name: snap.tournament.name, version: snap.tournament.version, settings: { ...snap.tournament.settings, ...invalidSettings } }, admin.token, 'PATCH', 400);
});

test('registration background images are owned uploads, saved in settings and exposed as public image URLs', async () => {
  const { call, admin, env } = await fixture(true);
  const a = await call('/tournaments', { name: 'Background form', settings }, admin.token, 'POST', 201);
  const b = await call('/tournaments', { name: 'Other background form', settings }, admin.token, 'POST', 201);
  const root = '/tournaments/' + a.id;
  const payload = { image: 'data:image/png;base64,' + Buffer.from(image).toString('base64') };
  await call(root + '/background', payload, null, 'POST', 401);
  const upload = await call(root + '/background', payload, admin.token);
  const file = await assetStorage(env).get(upload.url.split('/').pop());
  assert.deepEqual(new Uint8Array(await new Response(file.body).arrayBuffer()), image);
  const t = (await call(root)).tournament;
  await call(root, { name: t.name, version: t.version, settings: { ...t.settings, registrationBackground: upload.url } }, admin.token, 'PATCH');
  const publicTournament = (await call(root)).tournament;
  assert.equal(publicTournament.settings.registrationBackground, 'https://api.example.test' + upload.url);
  const other = (await call('/tournaments/' + b.id)).tournament;
  await call('/tournaments/' + b.id, { name: other.name, version: other.version, settings: { ...other.settings, registrationBackground: upload.url } }, admin.token, 'PATCH', 400);
  const snap = await call(root + '/snapshot', null, admin.token);
  await call(root, { name: t.name, version: snap.tournament.version, settings: { ...snap.tournament.settings, registrationBackground: 'https://evil.test/image.jpg' } }, admin.token, 'PATCH', 400);
  await call(root, { name: t.name, version: snap.tournament.version, settings: { ...snap.tournament.settings, registrationBackground: '' } }, admin.token, 'PATCH');
  assert.equal((await call(root)).tournament.settings.registrationBackground, '');
});

test('private player cards track verification without exposing contact or payment details', async () => {
  const { call, admin, sqlite } = await fixture();
  const t=await call('/tournaments',{name:'Card Tournament',settings},admin.token,'POST',201);
  const root='/tournaments/'+t.id;
  const p=await call(root+'/register',{...registration,hometown:'Sample town',photoURL:'data:image/png;base64,'+Buffer.from(image).toString('base64')},null,'POST',201);
  assert.match(p.cardToken,/^[a-f0-9-]{36}$/);
  const read=()=>call(root+'/player-card',{regId:p.regId,token:p.cardToken});
  let card=await read();
  assert.equal(card.player.status,'Pending');
  assert.equal(card.player.playerNumber,'P-001');assert.equal(card.player.hometown,'Sample town');assert.match(card.player.photo,/signature=/);
  for(const key of ['Phone','Address','UTR','PayScreenshotURL','CustomAnswers','CardToken'])assert.equal(JSON.stringify(card).includes('"'+key+'"'),false);
  await call(root+'/player-card',{regId:p.regId,token:'wrong'},null,'POST',404);
  await call(root+'/player-card',{regId:'another-player',token:p.cardToken},null,'POST',404);
  await call(root+'/card-access',{regId:p.regId},null,'POST',401);
  await call(root+'/legacy',{action:'updateStatus',regId:p.regId,status:'Verified'},admin.token);
  card=await read();assert.equal(card.player.status,'Verified');
  await call(root+'/legacy',{action:'updateStatus',regId:p.regId,status:'Rejected',reason:'Please upload a clear photo.'},admin.token);
  card=await read();assert.equal(card.player.status,'Rejected');assert.equal(card.player.reason,'Please upload a clear photo.');
  assert.equal((await call(root+'/card-access',{regId:p.regId},admin.token)).token,p.cardToken);
  sqlite.prepare("UPDATE players SET data=json_remove(data,'$.CardToken') WHERE id=?").run(p.regId);
  const created=await call(root+'/card-access',{regId:p.regId},admin.token);
  assert.match(created.token,/^[a-f0-9-]{36}$/);
  assert.equal((await call(root+'/card-access',{regId:p.regId},admin.token)).token,created.token);
  await call(root+'/player-card',{regId:p.regId,token:p.cardToken},null,'POST',404);
  await call(root+'/player-card',{regId:p.regId,token:created.token});
  const second=await call('/tournaments',{name:'Other Tournament',settings},admin.token,'POST',201);
  await call('/tournaments/'+second.id+'/player-card',{regId:p.regId,token:created.token},null,'POST',404);
});

test('rejected players securely edit and resubmit while preserving contact identity, payment and player number',async()=>{
 const {call,admin,sqlite}=await fixture();
 const t=await call('/tournaments',{name:'Edit Test',settings},admin.token,'POST',201),root='/tournaments/'+t.id;
 const p=await call(root+'/register',{...registration,photoURL:'data:image/png;base64,'+Buffer.from(image).toString('base64')},null,'POST',201);
 const access={regId:p.regId,token:p.cardToken};
 await call(root+'/player-edit',{...access,action:'load'},null,'POST',409);
 await call(root+'/legacy',{action:'updateStatus',regId:p.regId,status:'Rejected',reason:'Fix town and photo'},admin.token);
 const edit=await call(root+'/player-edit',{...access,action:'load'});
 assert.equal(edit.player.reason,'Fix town and photo');assert.equal(edit.player.phone,registration.phone);
 assert.equal(JSON.stringify(edit).includes('CardToken'),false);assert.equal(JSON.stringify(edit).includes('PayScreenshotURL'),false);
 await call(root+'/player-edit',{...access,token:'wrong',action:'load'},null,'POST',404);
 const rowBefore=JSON.parse(sqlite.prepare('SELECT data FROM players WHERE id=?').get(p.regId).data);
 const fields={...registration,name:'Corrected Player',hometown:'Pakala',customAnswers:{},phone:'1111111111',Status:'Verified'};
 await call(root+'/player-edit',{...access,action:'save',version:'stale',fields},null,'POST',409);
 await call(root+'/player-edit',{...access,action:'save',version:edit.version,fields:{...fields,playerType:'invalid'}},null,'POST',400);
 await call(root+'/player-edit',{...access,action:'save',version:edit.version,fields,photoURL:'data:image/png;base64,'+Buffer.from(image).toString('base64')});
 const rowAfter=JSON.parse(sqlite.prepare('SELECT data FROM players WHERE id=?').get(p.regId).data);
 assert.equal(rowAfter.Status,'Pending');assert.equal(rowAfter.Name,'Corrected Player');assert.equal(rowAfter.From,'Pakala');assert.equal(rowAfter.RejectionReason,'');
 for(const key of ['Phone','UTR','PayScreenshotURL','CardToken','Timestamp'])assert.equal(rowAfter[key],rowBefore[key]);
 assert.notEqual(rowAfter.PhotoURL,rowBefore.PhotoURL);assert.ok(rowAfter.ResubmittedAt);
 assert.equal((await call(root+'/player-card',access)).player.playerNumber,p.playerNumber);
 await call(root+'/player-edit',{...access,action:'save',version:edit.version,fields},null,'POST',409);
 await call(root+'/legacy',{action:'updateStatus',regId:p.regId,status:'Rejected',reason:'Review again'},admin.token);
 const fresh=await call(root+'/player-edit',{...access,action:'load'});
 await call(root+'/player-edit',{...access,action:'save',version:edit.version,fields},null,'POST',409);
 sqlite.prepare("UPDATE tournaments SET settings=json_set(settings,'$.archived',json('true')) WHERE id=?").run(t.id);
 await call(root+'/player-edit',{...access,action:'save',version:fresh.version,fields},null,'POST',409);
});

test('contact requests are validated, rate limited, and visible only to platform administrators',async()=>{
 const {call,admin,sqlite}=await fixture();
 const body={name:'Test Organizer',email:'organizer@example.test',subject:'Auction setup',message:'Please help us configure our tournament.'};
 const sent=await call('/contact',body,null,'POST',201);assert.ok(sent.reference);
 await call('/support/messages',null,null,'GET',401);
 await call('/support/messages/'+sent.reference,{status:'read'},null,'PATCH',401);
 let inbox=await call('/support/messages',null,admin.token);assert.equal(inbox.messages.length,1);assert.equal(inbox.messages[0].message,body.message);assert.equal(inbox.messages[0].status,'new');assert.equal(inbox.messages[0].sender_key,undefined);
 await call('/support/messages/'+sent.reference,{status:'read'},admin.token,'PATCH');
 inbox=await call('/support/messages',null,admin.token);assert.equal(inbox.messages[0].status,'read');
 await call('/support/messages/'+sent.reference,{status:'invalid'},admin.token,'PATCH',400);
 await call('/support/messages/missing',{status:'read'},admin.token,'PATCH',404);
 await call('/contact',{...body,email:'bad-email'},null,'POST',400);
 await call('/contact',{...body,message:'Short'},null,'POST',400);
 await call('/contact',{...body,website:'spam.invalid'});assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM support_messages').get().n,1);
 const tournament=await call('/tournaments',{name:'Scoped owner',settings},admin.token,'POST',201);
 const invite=await call('/tournaments/'+tournament.id+'/invites',{email:'owner-contact@example.test'},admin.token);
 const owner=await call('/auth/accept-invite',{token:invite.token,email:'owner-contact@example.test',password:'owner-test-password-123'});
 await call('/support/messages',null,owner.token,'GET',403);
 await call('/support/messages/'+sent.reference,{status:'read'},owner.token,'PATCH',403);
 for(let i=1;i<10;i++)await call('/contact',{...body,subject:'Request '+i},null,'POST',201);
 await call('/contact',body,null,'POST',429);
});

test('only reauthenticated administrators can create new administrators; account lists omit credentials',async()=>{
 const {call,admin}=await fixture();
 const input={email:'second-admin@example.test',password:'second-admin-password-123',currentPassword:'test-admin-password-123'};
 await call('/auth/admins',null,null,'GET',401);
 await call('/auth/admins',input,null,'POST',401);
 const list=await call('/auth/admins',null,admin.token);assert.equal(list.admins.length,1);
 for(const field of ['password_hash','salt','password'])assert.equal(JSON.stringify(list).includes('"'+field+'"'),false);
 await call('/auth/admins',{...input,currentPassword:'incorrect'},admin.token,'POST',401);
 await call('/auth/admins',{...input,password:'short'},admin.token,'POST',400);
 const created=await call('/auth/admins',input,admin.token);assert.equal(created.user.role,'admin');assert.equal(created.user.email,input.email);assert.equal(created.token,undefined);
 await call('/auth/admins',input,admin.token,'POST',409);
 const second=await call('/auth/login',{email:input.email,password:input.password});
 assert.equal((await call('/auth/session',null,second.token)).role,'admin');
 assert.equal((await call('/auth/admins',null,second.token)).admins.length,2);
 const tournament=await call('/tournaments',{name:'Owner scope',settings},admin.token,'POST',201);
 const invite=await call('/tournaments/'+tournament.id+'/invites',{email:'owner-security@example.test'},admin.token);
 const owner=await call('/auth/accept-invite',{token:invite.token,email:'owner-security@example.test',password:'owner-security-password-123'});
 await call('/auth/admins',null,owner.token,'GET',403);
 await call('/auth/admins',{...input,email:'forbidden-admin@example.test',currentPassword:'owner-security-password-123'},owner.token,'POST',403);
 await call('/auth/admins',{...input,email:'owner-security@example.test'},admin.token,'POST',409);
 assert.equal((await call('/auth/session',null,owner.token)).role,'organizer');
});

test('password changes require the current password, revoke old sessions and affect only the signed-in user',async()=>{
 const {call,admin,sqlite}=await fixture();
 const password='updated-admin-password-456';
 const secondSession=await call('/auth/login',{email:'admin@example.test',password:'test-admin-password-123'});
 const other=await call('/auth/admins',{email:'other-admin@example.test',password:'other-admin-password-123',currentPassword:'test-admin-password-123'},admin.token);
 const otherLogin=await call('/auth/login',{email:other.user.email,password:'other-admin-password-123'});
 await call('/auth/change-password',{currentPassword:'test-admin-password-123',newPassword:password},null,'POST',401);
 await call('/auth/change-password',{currentPassword:'wrong',newPassword:password},admin.token,'POST',401);
 await call('/auth/change-password',{currentPassword:'test-admin-password-123',newPassword:'short'},admin.token,'POST',400);
 await call('/auth/change-password',{currentPassword:'test-admin-password-123',newPassword:'test-admin-password-123'},admin.token,'POST',400);
 const changed=await call('/auth/change-password',{currentPassword:'test-admin-password-123',newPassword:password,userId:other.user.id,email:other.user.email},admin.token);
 assert.equal(changed.user.email,'admin@example.test');assert.notEqual(changed.token,admin.token);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id=?').get(admin.user.id).n,1);
 assert.equal((await call('/auth/session',null,admin.token)).signedIn,false);
 assert.equal((await call('/auth/session',null,secondSession.token)).signedIn,false);
 assert.equal((await call('/auth/session',null,changed.token)).signedIn,true);
 assert.equal((await call('/auth/session',null,otherLogin.token)).signedIn,true);
 await call('/auth/login',{email:'admin@example.test',password:'test-admin-password-123'},null,'POST',401);
 const login=await call('/auth/login',{email:'admin@example.test',password});assert.equal(login.user.role,'admin');
 await call('/auth/login',{email:other.user.email,password:'other-admin-password-123'});
});

test('sensitive account actions rate limit repeated current-password failures',async()=>{
 const {call,admin,sqlite}=await fixture();
 for(let i=0;i<5;i++)await call('/auth/change-password',{currentPassword:'wrong',newPassword:'new-secure-password-123'},admin.token,'POST',401);
 await call('/auth/change-password',{currentPassword:'test-admin-password-123',newPassword:'new-secure-password-123'},admin.token,'POST',429);
 sqlite.prepare('UPDATE login_attempts SET window_start=0').run();
 const changed=await call('/auth/change-password',{currentPassword:'test-admin-password-123',newPassword:'new-secure-password-123'},admin.token);
 assert.ok(changed.token);
});

test('public tournament directory includes closed public seasons and excludes private events',async()=>{
 const {call,admin}=await fixture();
 const open=await call('/tournaments',{name:'Open for registration',settings:{...settings,liveEnabled:false}},admin.token,'POST',201);
 const live=await call('/tournaments',{name:'Live with closed registration',settings:{...settings,registrationOpen:false,liveEnabled:true}},admin.token,'POST',201);
 await call('/tournaments',{name:'Private event',settings:{...settings,registrationOpen:false,liveEnabled:false}},admin.token,'POST',201);
 const closed=await call('/tournaments',{name:'Archived event',settings:{...settings,archived:true,liveEnabled:true}},admin.token,'POST',201);
 const list=(await call('/public-tournaments')).tournaments;
 assert.deepEqual(new Set(list.map(t=>t.id)),new Set([open.id,live.id,closed.id]));
 assert.equal(list.find(t=>t.id===live.id).registrationOpen,false);assert.equal(list.find(t=>t.id===live.id).liveEnabled,true);
 for(const key of ['settings','paymentPhone','upi','terms'])assert.equal(JSON.stringify(list).includes('"'+key+'"'),false);
 assert.deepEqual((await call('/open-tournaments')).tournaments.map(t=>t.id),[open.id]);
});

test('auction-in-progress status requires a current verified, unsold, unexpired public player and clears on archive',async()=>{
 const {call,admin,sqlite}=await fixture();
 const t=await call('/tournaments',{name:'Status Test',settings},admin.token,'POST',201),root='/tournaments/'+t.id;
 const p=await call(root+'/register',{...registration,photoURL:'data:image/png;base64,'+Buffer.from(image).toString('base64')},null,'POST',201);
 const status=async()=>({private:(await call('/tournaments',null,admin.token)).tournaments.find(x=>x.id===t.id),public:(await call('/public-tournaments')).tournaments.find(x=>x.id===t.id)});
 assert.equal((await status()).public.isAuctionLive,false);
 await call(root+'/legacy',{action:'updateStatus',regId:p.regId,status:'Verified'},admin.token);
 await call(root+'/live-player',{regId:p.regId},admin.token);
 let state=await status();assert.equal(state.public.isAuctionLive,true);assert.equal(state.private.isAuctionLive,true);
 sqlite.prepare('UPDATE auctions SET active_until=? WHERE tournament_id=?').run(Date.now()-1,t.id);
 assert.equal((await status()).public.isAuctionLive,false);
 await call(root+'/live-player',{regId:p.regId},admin.token);
 sqlite.prepare('UPDATE auctions SET state=? WHERE tournament_id=?').run(JSON.stringify([{id:p.regId,status:'sold',soldTo:'team',soldPrice:3000}]),t.id);
 assert.equal((await status()).public.isAuctionLive,false);
 sqlite.prepare("UPDATE auctions SET state='[]' WHERE tournament_id=?").run(t.id);
 const snap=await call(root+'/snapshot',null,admin.token);
 await call(root,{name:snap.tournament.name,settings:{...snap.tournament.settings,archived:true},version:snap.tournament.version},admin.token,'PATCH');
 state=await status();assert.equal(state.public.archived,true);assert.equal(state.public.isAuctionLive,false);assert.equal(state.public.registrationOpen,false);
 assert.equal(sqlite.prepare('SELECT active_player FROM auctions WHERE tournament_id=?').get(t.id).active_player,null);
 const finalLive=await call(root+'/live');assert.equal(finalLive.currentPlayer,null);assert.equal(finalLive.archived,true);
});

for(const databaseAssets of [false,true])test('archived tournament deletion is admin-only, recoverable and hides records and images ('+(databaseAssets?'D1':'R2')+')',async()=>{
 const {call,admin,sqlite,env}=await fixture(databaseAssets);
 const t=await call('/tournaments',{name:'Archive Recovery Test',settings},admin.token,'POST',201),root='/tournaments/'+t.id;
 const other=await call('/tournaments',{name:'Other tournament',settings:{...settings,registrationOpen:false,liveEnabled:false}},admin.token,'POST',201);
 const p=await call(root+'/register',{...registration,photoURL:'data:image/png;base64,'+Buffer.from(image).toString('base64')},null,'POST',201);
 const invite=await call(root+'/invites',{email:'archive-owner@example.test'},admin.token);
 const owner=await call('/auth/accept-invite',{token:invite.token,email:invite.email,password:'archive-owner-password-123'});
 const unused=await call(root+'/invites',{email:'unused-owner@example.test'},admin.token);
 const before=await call(root+'/snapshot',null,admin.token);
 const imageKey=new URL(before.players[0].PhotoURL).pathname.split('/').pop();
 const recordBefore=sqlite.prepare('SELECT data FROM players WHERE id=?').get(p.regId).data;
 await call(root,{version:before.tournament.version,confirmName:'Archive Recovery Test'},admin.token,'DELETE',409);
 await call(root,{name:t.name||'Archive Recovery Test',settings:{...before.tournament.settings,archived:true},version:before.tournament.version},admin.token,'PATCH');
 const archived=await call(root+'/snapshot',null,admin.token);
 const body={version:archived.tournament.version,confirmName:'Archive Recovery Test'};
 await call(root,body,null,'DELETE',401);await call(root,body,owner.token,'DELETE',403);
 await call(root,{...body,confirmName:'Wrong name'},admin.token,'DELETE',400);
 await call(root,{...body,version:before.tournament.version},admin.token,'DELETE',409);
 await call(root,body,admin.token,'DELETE');
 assert.equal((await call('/tournaments',null,admin.token)).tournaments.some(x=>x.id===t.id),false);
 assert.equal((await call('/tournaments',null,admin.token)).tournaments.some(x=>x.id===other.id),true);
 assert.equal((await call('/public-tournaments')).tournaments.some(x=>x.id===t.id),false);
 await call(root,null,null,'GET',404);await call(root+'/snapshot',null,admin.token,'GET',404);await call(root+'/live',null,null,'GET',404);
 await call(root+'/player-card',{regId:p.regId,token:p.cardToken},null,'POST',404);
 await call('/assets/'+imageKey,null,null,'GET',404);
 await call('/tournament-trash',null,null,'GET',401);await call('/tournament-trash',null,owner.token,'GET',403);
 const trash=(await call('/tournament-trash',null,admin.token)).tournaments;assert.equal(trash.length,1);assert.equal(trash[0].id,t.id);
 assert.equal(sqlite.prepare('SELECT data FROM players WHERE id=?').get(p.regId).data,recordBefore);
 assert.equal(sqlite.prepare('SELECT status FROM sheet_sync WHERE tournament_id=?').get(t.id).status,'paused');
 assert.ok(await assetStorage(env).get(imageKey));
 await call('/auth/accept-invite',{token:unused.token,email:unused.email,password:'unused-owner-password-123'},null,'POST',410);
 await call(root+'/restore',{version:trash[0].version},null,'POST',401);
 await call(root+'/restore',{version:trash[0].version},owner.token,'POST',403);
 await call(root+'/restore',{version:body.version},admin.token,'POST',409);
 await call(root+'/restore',{version:trash[0].version},admin.token);
 const restored=await call(root+'/snapshot',null,admin.token);
 assert.equal(restored.tournament.settings.archived,true);assert.equal(restored.players[0].RegID,p.regId);assert.equal(restored.players[0].PlayerNumber,p.playerNumber);
 assert.equal(sqlite.prepare('SELECT data FROM players WHERE id=?').get(p.regId).data,recordBefore);
 assert.equal((await call('/tournament-trash',null,admin.token)).tournaments.length,0);
 assert.equal((await call('/public-tournaments')).tournaments.find(x=>x.id===t.id).archived,true);
 assert.equal((await call(root+'/player-card',{regId:p.regId,token:p.cardToken})).player.playerNumber,p.playerNumber);
});
