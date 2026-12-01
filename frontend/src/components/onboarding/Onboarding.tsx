"use client";
/**
 * Registration / login, modelled on Signal's phone-number onboarding:
 *   Welcome → Phone number → Verification code → Profile (new users only)
 * Verification is mocked server-side with a fixed code.
 */
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/common/Avatar";
import { Button, IconButton, Spinner, fieldStyles } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { api, ApiError, tokenStore } from "@/lib/api";
import { AVATAR_COLOR_KEYS, avatarColor } from "@/lib/colors";
import { prettyPhone } from "@/lib/format";
import { useAuth } from "@/store/auth";
import s from "./onboarding.module.css";

type Step = "welcome" | "phone" | "code" | "profile";

const COUNTRIES = [
  { name: "India", short: "IN", code: "+91" },
  { name: "United States", short: "US", code: "+1" },
  { name: "United Kingdom", short: "UK", code: "+44" },
  { name: "Canada", short: "CA", code: "+1" },
  { name: "Germany", short: "DE", code: "+49" },
  { name: "Singapore", short: "SG", code: "+65" },
  { name: "Australia", short: "AU", code: "+61" },
  { name: "UAE", short: "AE", code: "+971" },
];

const DEMO_ACCOUNTS = [
  { name: "Aarav", country: "+91", number: "9800000001" },
  { name: "Priya", country: "+91", number: "9800000002" },
  { name: "Rohan", country: "+91", number: "9800000003" },
  { name: "Kabir", country: "+91", number: "9800000005" },
  { name: "Dev", country: "+1", number: "5550100007" },
];

export function Onboarding() {
  const me = useAuth((st) => st.me);
  // A verified user without a profile name resumes at the profile step.
  const [step, setStep] = useState<Step>(me && tokenStore.get() ? "profile" : "welcome");
  const [phone, setPhone] = useState({ country: "+91", number: "" });
  const [devCode, setDevCode] = useState("123456");

  const full = `${phone.country}${phone.number.replace(/\D/g, "")}`;

  return (
    <main className={s.page}>
      {step === "welcome" && <Welcome onContinue={() => setStep("phone")} />}
      {step === "phone" && (
        <PhoneStep
          value={phone}
          onChange={setPhone}
          onBack={() => setStep("welcome")}
          onSent={(code) => {
            setDevCode(code);
            setStep("code");
          }}
          full={full}
        />
      )}
      {step === "code" && (
        <CodeStep phone={full} devCode={devCode} onBack={() => setStep("phone")} onNeedsProfile={() => setStep("profile")} />
      )}
      {step === "profile" && <ProfileStep />}
    </main>
  );
}

function Welcome({ onContinue }: { onContinue: () => void }) {
  return (
    <div className={`${s.inner} ${s.center}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static asset, no optimisation needed */}
      <img className={s.logo} src="/signal-logo.png" alt="Signal" width={88} height={88} />
      <h1 className={s.title}>Take privacy with you.</h1>
      <p className={s.subtitle}>Be yourself in every message.</p>
      <Button block onClick={onContinue} data-autofocus>
        Continue
      </Button>
      <p className={s.footnote}>
        This is a demo clone for evaluation. Phone verification and end-to-end encryption are simulated.
      </p>
    </div>
  );
}

function PhoneStep({
  value,
  onChange,
  onBack,
  onSent,
  full,
}: {
  value: { country: string; number: string };
  onChange: (v: { country: string; number: string }) => void;
  onBack: () => void;
  onSent: (code: string) => void;
  full: string;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [region, setRegion] = useState("India");
  const selected =
    COUNTRIES.find((c) => c.name === region && c.code === value.country) ??
    COUNTRIES.find((c) => c.code === value.country) ??
    COUNTRIES[0];
  const digits = value.number.replace(/\D/g, "");

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await api.requestOtp(full);
      onSent(res.dev_code);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={s.inner} onSubmit={submit}>
      <IconButton icon="back" label="Back" className={s.back} onClick={onBack} type="button" />
      <h1 className={s.title}>Phone number</h1>
      <p className={s.subtitle}>Enter your phone number to get started.</p>
      <div className={s.phoneRow}>
               <label className={s.country}>
          <span className={s.countryFace} aria-hidden="true">
                 {selected.short} {selected.code}
            <Icon name="chevronDown" size={16} />
          </span>
          <select
            className={s.countrySelect}
            value={selected.name}
            onChange={(e) => {
              const c = COUNTRIES.find((x) => x.name === e.target.value)!;
              setRegion(c.name);
              onChange({ ...value, country: c.code });
            }}
            aria-label={`Country: ${selected.name} ${selected.code}`}
          >
            {COUNTRIES.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} {c.code}
              </option>
            ))}
          </select>
        </label>
        <input
          className={s.phoneInput}
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="Phone number"
          value={value.number}
          onChange={(e) => onChange({ ...value, number: e.target.value.replace(/[^\d\s-]/g, "") })}
          autoFocus
          aria-label="Phone number"
        />
      </div>
      {error && <div className={fieldStyles.error}>{error}</div>}
      <Button block type="submit" disabled={digits.length < 6 || busy}>
        {busy ? "Sending…" : "Next"}
      </Button>
      <div className={s.demo}>
        <span className={s.demoTitle}>Demo accounts</span>
        <div className={s.demoList}>
          {DEMO_ACCOUNTS.map((d) => (
            <button
              key={d.number}
              type="button"
              className={s.demoChip}
              onClick={() => onChange({ country: d.country, number: d.number })}
            >
              {d.name} · {d.country} {d.number}
            </button>
          ))}
        </div>
        <span className={fieldStyles.hint}>Any new number creates a new account.</span>
      </div>
    </form>
  );
}

function CodeStep({
  phone,
  devCode,
  onBack,
  onNeedsProfile,
}: {
  phone: string;
  devCode: string;
  onBack: () => void;
  onNeedsProfile: () => void;
}) {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const signIn = useAuth((st) => st.signIn);

  useEffect(() => refs.current[0]?.focus(), []);

  const verify = async (code: string) => {
    setBusy(true);
    setError("");
    try {
      const res = await api.verifyOtp(phone, code);
      signIn(res.token, res.user);
      if (res.is_new_user) onNeedsProfile();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
      setDigits(Array(6).fill(""));
      refs.current[0]?.focus();
    } finally {
      setBusy(false);
    }
  };

  const setAt = (i: number, raw: string) => {
    const incoming = raw.replace(/\D/g, "");
    if (!incoming) {
      const next = [...digits];
      next[i] = "";
      setDigits(next);
      return;
    }
    // Supports pasting the whole code into any box.
    const next = [...digits];
    for (let k = 0; k < incoming.length && i + k < 6; k++) next[i + k] = incoming[k];
    setDigits(next);
    const focusIdx = Math.min(5, i + incoming.length);
    refs.current[focusIdx]?.focus();
    if (next.every(Boolean)) void verify(next.join(""));
  };

  return (
    <div className={s.inner}>
      <IconButton icon="back" label="Back" className={s.back} onClick={onBack} />
      <h1 className={s.title}>Verification code</h1>
      <p className={s.subtitle}>
        Enter the code we sent to {prettyPhone(phone)}.{" "}
        <button className={s.linkBtn} onClick={onBack}>
          Wrong number?
        </button>
      </p>
      <div className={s.codeRow}>
        {digits.map((d, i) => (
          <span key={i} style={{ display: "contents" }}>
            {i === 3 && <span className={s.codeGap} />}
            <input
              ref={(el) => {
                refs.current[i] = el;
              }}
              className={s.codeBox}
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              maxLength={6}
              value={d}
              disabled={busy}
              aria-label={`Digit ${i + 1}`}
              onChange={(e) => setAt(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
              }}
            />
          </span>
        ))}
      </div>
      {busy && (
        <div style={{ display: "flex", justifyContent: "center" }}>
          <Spinner />
        </div>
      )}
      {error && <div className={fieldStyles.error} style={{ textAlign: "center" }}>{error}</div>}
      <div className={s.hintBox}>
        Verification is simulated for this demo — use code <strong>{devCode}</strong>.
      </div>
    </div>
  );
}

function ProfileStep() {
  const me = useAuth((st) => st.me);
  const setMe = useAuth((st) => st.setMe);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [color, setColor] = useState(me?.avatar_color ?? "A100");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const name = `${first.trim()} ${last.trim()}`.trim();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (photo) await api.uploadAvatar(photo);
      setMe(await api.updateMe({ display_name: name, avatar_color: color }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
      setBusy(false);
    }
  };

  return (
    <form className={s.inner} onSubmit={save}>
      <h1 className={s.title}>Your profile</h1>
      <p className={s.subtitle}>Profiles are only visible to people you message, contacts and groups.</p>
      <button type="button" className={s.avatarPick} onClick={() => fileRef.current?.click()} aria-label="Choose photo">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" style={{ width: 96, height: 96, borderRadius: "50%", objectFit: "cover" }} />
        ) : (
          <Avatar name={name} color={color} size={96} />
        )}
        <span className={s.avatarEdit}>
          <Icon name="camera" size={18} />
        </span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setPhoto(f);
          setPreview(URL.createObjectURL(f));
        }}
      />
      {!preview && (
        <div className={s.colors} role="radiogroup" aria-label="Avatar colour">
          {AVATAR_COLOR_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={k === color}
              aria-label={k}
              className={`${s.colorSwatch} ${k === color ? s.colorSwatchOn : ""}`}
              style={{ background: avatarColor(k).bg, borderColor: avatarColor(k).fg }}
              onClick={() => setColor(k)}
            />
          ))}
        </div>
      )}
      <input className={s.nameInput} placeholder="First name (required)" value={first} onChange={(e) => setFirst(e.target.value)} maxLength={32} autoFocus />
      <input className={s.nameInput} placeholder="Last name (optional)" value={last} onChange={(e) => setLast(e.target.value)} maxLength={31} />
      {error && <div className={fieldStyles.error}>{error}</div>}
      <Button block type="submit" disabled={!first.trim() || busy}>
        {busy ? "Saving…" : "Next"}
      </Button>
    </form>
  );
}
