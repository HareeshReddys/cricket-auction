"use client";
import { useState, useEffect, useRef } from "react";
import {
  CheckCircle2,
  ArrowUpRight,
  ShieldCheck,
  LoaderCircle,
  ArrowRight,
} from "lucide-react";
import { Field, money, request, resizeImage } from "./studio";
import { route, originalImage } from "./client";
import { roles } from "../../backend/src/domain";
import { BrandLogo, FollowButton } from "./brand";
import SocialFooter from "./social-footer";
import EntityLogo from "./entity-logo";
import { registrationStyle } from "./registration-style";
import { registrationTheme } from "../../backend/src/registration-themes";
import { defaultRegistrationDisplay, registrationFieldEnabled } from "../../backend/src/registration-fields";
import RegistrationCustomFields from "./registration-custom-fields";
export default function Registration({ id }: { id: string }) {
  const [t, setT] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [regId, setRegId] = useState(""),
    [cardToken, setCardToken] = useState(""),
    [playerNumber, setPlayerNumber] = useState(""),
    [photo, setPhoto] = useState(""),
    [pay, setPay] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null),
    [payFile, setPayFile] = useState<File | null>(null);
  const [source, setSource] = useState<ImageBitmap | null>(null),
    [zoom, setZoom] = useState(1),
    [pos, setPos] = useState({ x: 0, y: 0 });
  const canvas = useRef<HTMLCanvasElement>(null),
    drag = useRef<any>(null);
  useEffect(() => {
    request("/api/tournaments/" + id)
      .then((d) => setT(d.tournament))
      .catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => () => source?.close(), [source]);
  useEffect(() => {
    if (!source || !canvas.current) return;
    const c = canvas.current,
      ctx = c.getContext("2d")!;
    const scale =
      Math.max(c.width / source.width, c.height / source.height) * zoom;
    const w = source.width * scale,
      h = source.height * scale;
    const x = Math.max(c.width - w, Math.min(0, (c.width - w) / 2 + pos.x));
    const y = Math.max(c.height - h, Math.min(0, (c.height - h) / 2 + pos.y));
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(source, x, y, w, h);
    setPhoto(c.toDataURL("image/jpeg", 0.85));
  }, [source, zoom, pos]);
  async function upload(file: File | undefined, kind: string) {
    if (!file) return;
    try {
      setError("");
      if (kind === "photo") {
        if (
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size > 12000000
        )
          throw new Error("Choose a JPEG, PNG or WebP under 12 MB.");
        const bitmap = await createImageBitmap(file);
        setPhotoFile(file);
        setSource(bitmap);
        setZoom(1);
        setPos({ x: 0, y: 0 });
      } else {
        setPayFile(file);
        setPay(await originalImage(file));
      }
    } catch (e: any) {
      setError(e.message);
    }
  }
  const enabled = (key: string) => registrationFieldEnabled(t?.settings, key);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (enabled('photo') && !photo) {
      setError("Upload your player photo.");
      return;
    }
    if (t.settings.fee > 0 && !pay) {
      setError("Upload your payment screenshot.");
      return;
    }
    setBusy(true);
    const f = new FormData(e.currentTarget);
    f.set("agreed", String(f.get("agreed") === "on"));
    if (enabled('photo') && photoFile) {
      f.set("photoURL", photoFile);
      const thumb = await (await fetch(photo)).blob();
      f.set("photoThumbURL", thumb, "preview.jpg");
    }
    f.set('customAnswers', JSON.stringify(Object.fromEntries((t.settings.registrationFields || []).filter((field: any) => field.type !== 'info').map((field: any) => [field.id, field.type === 'checkbox' ? f.get('custom_' + field.id) === 'on' : f.get('custom_' + field.id) || '']))));
    if (payFile) f.set("payScreenshotURL", payFile);
    try {
      const d = await request("/api/tournaments/" + id + "/register", {
        method: "POST",
        body: f,
      });
      setRegId(d.regId);
      setCardToken(d.cardToken || "");
      setPlayerNumber(d.playerNumber || "");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const s = t?.settings;
  const display = { ...defaultRegistrationDisplay, ...s?.registrationDisplay };
  const selectedTheme = registrationTheme(s?.registrationTheme);
  return (
    <div className={'registration-page' + (s?.registrationBackground ? ' has-registration-background' : '')} style={{ ...registrationStyle(s?.registrationTheme), ...(s?.registrationBackground ? { backgroundImage: `linear-gradient(${selectedTheme.bg}c9,${selectedTheme.bg}e6),url("${s.registrationBackground}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}) }} data-layout={selectedTheme.layout} data-registration-theme={selectedTheme.id}>
    <div className="public-shell player-registration">
      <header className="public-top">
        <BrandLogo edition="PLAYER REGISTRATION" />
        <FollowButton />
        {s?.liveEnabled && (
          <a href={route("/live/" + id)}>
            Follow the auction <ArrowUpRight size={13} />
          </a>
        )}
      </header>
      {!t ? (
        <div className={error ? "error" : "empty-state"}>
          {error || "Loading tournament…"}
        </div>
      ) : (
        <>
          <section
            className={"public-hero " + (s.banner ? "has-banner" : "")}
            style={
              s.banner
                ? {
                    backgroundImage: `linear-gradient(90deg,${selectedTheme.bg}e8,${selectedTheme.bg}66),url("${s.banner}")`,
                  }
                : undefined
            }
          >
            {s.logo && <EntityLogo src={s.logo} name={t.name} className="registration-tournament-logo" />}
            <div className="eyebrow">YOUR NEXT INNINGS STARTS HERE</div>
            {display.tournamentName && <h1>{t.name}</h1>}
            <p>
              {display.date && (s.date || "Date to be announced")}
              {display.venue && s.venue ? (display.date ? " · " : "") + s.venue : ""}
            </p>
            <p>Player registration{display.fee && <> · {money(s.fee)} entry fee</>}</p>{display.basePrice && <p className="registration-base-price">Player base price: {money(s.basePrice)}</p>}
          </section>
          {regId ? (
            <section className="success panel" role="status">
              <CheckCircle2 />
              <h2>You’re on the list!</h2>
              <p>
                Keep your registration ID safe.
                <br />
                Your payment and details will be reviewed by the organizer.
              </p>
              {playerNumber && <strong>Player {playerNumber}</strong>}
              <p>Registration ID: {regId}</p>
              <p>Registration status: Pending verification</p>
              {cardToken && <a className="button primary" href={route('/player-card/'+id+'/'+regId+'?token='+encodeURIComponent(cardToken))}>View & download your player card →</a>}
              {s.hasWhatsAppGroup && <p>Once verified, you’ll receive access to the tournament WhatsApp group invitation on your player card page.</p>}
              <small>Keep your player card link private. Reopen it to check verification and organizer comments.</small>
            </section>
          ) : !s.registrationOpen ? (
            <section className="success panel">
              <ShieldCheck />
              <h2>Registration is closed</h2>
              <p>Contact the tournament organizer for the next opening.</p>
            </section>
          ) : (
            <>
              {(s.fee > 0 || display.fee) && <div className="payment-panel">
                <div>
                  <p>{s.fee > 0 ? "REGISTRATION FEE · NON-REFUNDABLE" : "FREE TOURNAMENT ENTRY"}</p>
                  <h2>{money(s.fee)}</h2>
                  <p>
                    {s.fee > 0 ? (
                      <>
                        Pay to {s.paymentName || "the tournament organizer"}
                        <br />
                        {s.upi || s.paymentPhone}
                      </>
                    ) : (
                      "No payment required for this tournament."
                    )}
                  </p>
                  {s.upi && (
                    <a
                      className="button secondary"
                      href={
                        "upi://pay?pa=" +
                        encodeURIComponent(s.upi) +
                        "&pn=" +
                        encodeURIComponent(s.paymentName) +
                        "&am=" +
                        s.fee +
                        "&cu=INR"
                      }
                    >
                      Open UPI app <ArrowUpRight size={13} />
                    </a>
                  )}
                </div>
                {s.qr && (
                  <a href={s.qr} target="_blank" rel="noreferrer">
                    <img src={s.qr} alt="Scan to pay tournament fee" />
                  </a>
                )}
              </div>}
              <form className="registration-form panel" onSubmit={submit}>
                <h2 className="form-section">
                  <span className="section-number">01</span> The player behind
                  the game
                </h2>
                <div className="form-grid">
                  {enabled('name') && <Field
                    label="Full name *"
                    name="name"
                    required
                    maxLength={100}
                    autoComplete="name"
                  />}
                  {enabled('cricHeroesNum') && <Field
                    label="CricHeroes registered number *"
                    name="cricHeroesNum"
                    required
                    maxLength={80}
                  />}
                  {enabled('cricHeroesProfileURL') && <Field
                    label="CricHeroes profile link"
                    name="cricHeroesProfileURL"
                    type="url"
                    maxLength={500}
                    placeholder="https://cricheroes.com/player-profile/…"
                  />}
                  {enabled('cricHeroesProfileURL') && <p className="field-hint">In CricHeroes, open your profile → Share → Copy link. Team owners can use it to view your statistics during the auction. Your registered number alone cannot open your profile.</p>}
                  {enabled('phone') && <Field
                    label="Phone number *"
                    name="phone"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    autoComplete="tel"
                  />}
                  {enabled('altPhone') && <Field
                    label="Alternate phone"
                    name="altPhone"
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                  />}
                  {enabled('address') && <Field
                    label="Private address *"
                    name="address"
                    required
                    maxLength={1000}
                    className="full"
                  />}
                  {enabled('hometown') && <Field label="Town / village (shown on player cards)" name="hometown" maxLength={100} placeholder="e.g. Hyderabad" autoComplete="address-level2" />}
                  {enabled('playerType') && <label className="field">
                    Player role *
                    <select name="playerType" required>
                      <option value="">Select your role</option>
                      {roles.map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                  </label>}
                  {enabled('availability') && <label className="field">
                    Availability *
                    <select name="availability" required>
                      <option value="">Select availability</option>
                      {s.availability
                        .split(",")
                        .map((x: string) => x.trim())
                        .filter(Boolean)
                        .map((v: string) => (
                          <option key={v}>{v}</option>
                        ))}
                    </select>
                  </label>}
                </div>
                {enabled('photo') && <>
                <h2 className="form-section">
                  <span className="section-number">02</span> Put a face to the
                  name
                </h2>
                <label className="field">
                  Player photo *
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => upload(e.target.files?.[0], "photo")}
                  />
                </label>
                {source && (
                  <div className="crop-panel">
                    <canvas
                      className="crop-canvas"
                      ref={canvas}
                      width="400"
                      height="500"
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        drag.current = {
                          x: e.clientX,
                          y: e.clientY,
                          px: pos.x,
                          py: pos.y,
                        };
                      }}
                      onPointerMove={(e) => {
                        if (drag.current)
                          setPos({
                            x:
                              drag.current.px +
                              ((e.clientX - drag.current.x) * 400) /
                                e.currentTarget.clientWidth,
                            y:
                              drag.current.py +
                              ((e.clientY - drag.current.y) * 500) /
                                e.currentTarget.clientHeight,
                          });
                      }}
                      onPointerUp={() => (drag.current = null)}
                      onPointerCancel={() => (drag.current = null)}
                    />
                    <span className="crop-help">
                      Drag to position your photo · Zoom below
                    </span>
                    <input
                      aria-label="Photo zoom"
                      type="range"
                      min="1"
                      max="3"
                      step=".01"
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                    />
                  </div>
                )}
                </>}
                {s.fee > 0 && (
                  <>
                    <h2 className="form-section">
                      <span className="section-number">03</span> Payment
                      confirmation
                    </h2>
                    <div className="form-grid">
                      <Field
                        label="UTR / transaction ID *"
                        name="utr"
                        required
                        minLength={4}
                        maxLength={100}
                      />
                      <label className="field">
                        Payment screenshot *
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) =>
                            upload(e.target.files?.[0], "payment")
                          }
                        />
                      </label>
                      {pay && (
                        <img
                          className="photo-preview"
                          src={pay}
                          alt="Your payment screenshot"
                        />
                      )}
                    </div>
                  </>
                )}
                <RegistrationCustomFields fields={s.registrationFields || []} />
                <div className="terms">{s.terms}</div>
                <label className="check-field">
                  <input type="checkbox" name="agreed" required />I agree to the
                  tournament terms. My player number, name, photo, role, availability, town/village, and auction
                  result may be shown on the public live page when enabled by
                  the organizer.
                </label>
                {error && (
                  <div className="error" role="alert">
                    {error}
                  </div>
                )}
                <div className="submit-row">
                  <p>
                    <ShieldCheck size={12} /> Payment details are visible only
                    to organizers.
                    <br />
                    Review your information before submitting.
                  </p>
                  <button className="button primary" disabled={busy}>
                    {busy ? (
                      <LoaderCircle className="spin" size={16} />
                    ) : (
                      <ArrowRight size={16} />
                    )}{" "}
                    {busy
                      ? "Submitting registration…"
                      : "Register for the tournament"}
                  </button>
                </div>
              </form>
            </>
          )}
        </>
      )}
      <SocialFooter />
    </div>
    </div>
  );
}
