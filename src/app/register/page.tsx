"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  createUserWithEmailAndPassword,
  updateProfile,
  signInWithPopup,
  GoogleAuthProvider,
  getIdToken,
} from "firebase/auth";
import { getClientAuth } from "@/lib/firebase/client";
import { registerSchema, type RegisterInput } from "@/lib/validations";
import { Eye, EyeOff, ArrowRight, Gift, Mail, RotateCcw } from "lucide-react";
import PasswordRules from "@/components/auth/PasswordRules";
import { useGoogleReCaptcha } from "react-google-recaptcha-v3";

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
    <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
    <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
    <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
    <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
  </svg>
);

const Field = ({
  id, label, error, children,
}: {
  id: string; label: string; error?: string; children: React.ReactNode;
}) => (
  <div className="flex flex-col gap-1.5">
    <label htmlFor={id} className="text-[11px] font-body font-semibold uppercase tracking-[0.1em] text-[#6B6B6B]">
      {label}
    </label>
    {children}
    {error && <p className="text-[11px] text-[#E53935] font-body">{error}</p>}
  </div>
);

const inputBase = "w-full bg-[#F7F5F2] border border-[#E2DDD8] px-4 py-3 text-[14px] font-body text-[#111] placeholder:text-[#C4BFB9] focus:outline-none focus:border-[#203A2B] focus:bg-white focus:ring-2 focus:ring-[#203A2B]/8 transition-all rounded-lg";

const perks = [
  { emoji: "📚", text: "Instant access to all purchased eBooks" },
  { emoji: "⬇️", text: "Download & read anywhere, anytime" },
  { emoji: "🎁", text: "Earn rewards by referring friends" },
  { emoji: "🔔", text: "Early access to new releases" },
];

const RESEND_COOLDOWN_S = 60;

// ── OTP input — 6 individual digit boxes ─────────────────────────────────────
function OtpInput({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled: boolean }) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const digits = value.padEnd(6, "").slice(0, 6).split("");

  const focus = (i: number) => inputs.current[i]?.focus();

  const handleKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (digits[i] !== "") {
        const next = [...digits]; next[i] = ""; onChange(next.join("").replace(/ /g, ""));
      } else if (i > 0) {
        const next = [...digits]; next[i - 1] = ""; onChange(next.join("").replace(/ /g, "")); focus(i - 1);
      }
    }
  };

  const handleChange = (i: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, "").slice(-1);
    if (!raw) return;
    const next = [...digits]; next[i] = raw; onChange(next.join("").replace(/ /g, ""));
    if (i < 5) focus(i + 1);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    onChange(pasted);
    focus(Math.min(pasted.length, 5));
  };

  return (
    <div className="flex gap-2 justify-center">
      {Array.from({ length: 6 }).map((_, i) => (
        <input
          key={i}
          ref={(el) => { inputs.current[i] = el; }}
          type="text"
          inputMode="numeric"
          pattern="\d"
          maxLength={1}
          value={digits[i] === " " ? "" : digits[i]}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKey(i, e)}
          onPaste={handlePaste}
          disabled={disabled}
          className="w-11 h-14 text-center text-[22px] font-bold font-body text-[#080808] bg-[#F7F5F2] border-2 border-[#E2DDD8] rounded-xl focus:outline-none focus:border-[#203A2B] focus:bg-white transition-all disabled:opacity-50"
          aria-label={`Digit ${i + 1}`}
        />
      ))}
    </div>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { executeRecaptcha } = useGoogleReCaptcha();

  const getRecaptchaToken = useCallback(async (action: string) => {
    if (!executeRecaptcha) return null;
    return executeRecaptcha(action);
  }, [executeRecaptcha]);

  // ── Shared state ──────────────────────────────────────────────────────────
  const [step, setStep] = useState<"form" | "otp">("form");
  const [showPw, setShowPw] = useState(false);
  const [pwValue, setPwValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [refCode, setRefCode] = useState<string | null>(null);

  // ── OTP state ─────────────────────────────────────────────────────────────
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Pending registration data passed from step 1 → step 2
  const [pendingData, setPendingData] = useState<RegisterInput | null>(null);

  useEffect(() => {
    const ref = searchParams.get("ref");
    if (ref) setRefCode(ref.toUpperCase());
  }, [searchParams]);

  // Resend countdown ticker
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendCooldown]);

  const { register, handleSubmit, getValues, formState: { errors } } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  // ── Helpers shared by both steps ──────────────────────────────────────────
  const createSession = async (idToken: string) => {
    await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
  };

  const sendWelcome = async (idToken: string, ref: string | null) => {
    await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, referralCode: ref }),
    }).catch(() => {});
  };

  // ── Step 1 — submit form, send OTP ───────────────────────────────────────
  const onSubmit = async (data: RegisterInput) => {
    setLoading(true);
    setError(null);
    try {
      const recaptchaToken = await getRecaptchaToken("register");
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.email, name: data.displayName, recaptchaToken }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to send verification code. Please try again.");
        return;
      }
      setPendingData(data);
      setOtp("");
      setOtpError(null);
      setResendCooldown(RESEND_COOLDOWN_S);
      setStep("otp");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ── Resend OTP ────────────────────────────────────────────────────────────
  const handleResend = async () => {
    if (!pendingData || resendCooldown > 0) return;
    setOtpError(null);
    setOtp("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingData.email, name: pendingData.displayName }),
      });
      const json = await res.json();
      if (!res.ok) {
        setOtpError(json.error ?? "Could not resend code. Please try again.");
      } else {
        setResendCooldown(RESEND_COOLDOWN_S);
      }
    } catch {
      setOtpError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2 — verify OTP, create account ──────────────────────────────────
  const handleVerifyOtp = async () => {
    if (!pendingData) return;
    if (otp.length !== 6) {
      setOtpError("Please enter the 6-digit code.");
      return;
    }

    setLoading(true);
    setOtpError(null);

    try {
      // 1. Verify OTP with our server
      const verifyRes = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingData.email, otp }),
      });
      const verifyJson = await verifyRes.json();
      if (!verifyRes.ok) {
        setOtpError(verifyJson.error ?? "Incorrect code. Please try again.");
        return;
      }

      // 2. Create the Firebase account
      const cred = await createUserWithEmailAndPassword(
        getClientAuth(),
        pendingData.email,
        pendingData.password
      );
      await updateProfile(cred.user, { displayName: pendingData.displayName });
      const idToken = await getIdToken(cred.user);

      // 3. Create server session + Firestore user doc
      await createSession(idToken);
      await sendWelcome(idToken, refCode);

      router.push("/account/dashboard");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("email-already-in-use")) {
        setOtpError("An account with this email already exists.");
      } else {
        setOtpError("Account creation failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  // ── Google OAuth (unchanged — no OTP needed for OAuth providers) ──────────
  const handleGoogle = async () => {
    setLoading(true);
    setError(null);
    try {
      const ref = searchParams.get("ref")?.toUpperCase() ?? null;
      const cred = await signInWithPopup(getClientAuth(), new GoogleAuthProvider());
      const idToken = await getIdToken(cred.user);
      await createSession(idToken);
      await sendWelcome(idToken, ref);
      router.push("/account/dashboard");
    } catch {
      setError("Google sign-in failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ── Left panel (shared) ────────────────────────────────────────────────────
  const LeftPanel = (
    <div className="hidden lg:flex lg:w-[44%] xl:w-[42%] bg-[#0D1F17] flex-col relative overflow-hidden">
      <div className="absolute inset-0" style={{ backgroundImage: "radial-gradient(ellipse at 15% 85%, rgba(120,145,133,0.20) 0%, transparent 55%), radial-gradient(ellipse at 90% 10%, rgba(255,201,40,0.12) 0%, transparent 50%)" }} />
      <div className="absolute inset-0 opacity-[0.04]" style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "48px 48px" }} />

      <div className="relative z-10 flex flex-col h-full px-12 py-10">
        <Link href="/" className="shrink-0">
          <Image src="/Horizontal_Logo.png" alt="AR Books" width={160} height={44} className="brightness-0 invert opacity-90" priority />
        </Link>

        <div className="flex-1 flex flex-col justify-center gap-10">
          <div>
            <h2 className="font-heading text-3xl font-bold text-white leading-snug">
              Start your<br />reading journey.
            </h2>
            <p className="font-body text-[#7A9A8A] text-sm leading-relaxed mt-3 max-w-[260px]">
              Join thousands of readers. Create your free account and build your digital library today.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            {perks.map(({ emoji, text }) => (
              <div key={text} className="flex items-center gap-3">
                <span className="w-8 h-8 bg-white/[0.06] rounded-lg flex items-center justify-center text-base shrink-0">{emoji}</span>
                <span className="font-body text-[13px] text-white/60">{text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-white/[0.07] pt-6">
          <p className="font-body text-[13px] text-white/30 italic leading-relaxed">
            &ldquo;Not all those who wander are lost.&rdquo;
          </p>
          <p className="font-body text-[11px] text-white/20 mt-1.5 tracking-wide">— J.R.R. Tolkien</p>
        </div>
      </div>
    </div>
  );

  // ══════════════════════════════════════════════════════════════════════════
  // ── STEP 2 — OTP verification ─────────────────────────────────────────────
  // ══════════════════════════════════════════════════════════════════════════
  if (step === "otp") {
    return (
      <div className="min-h-screen flex bg-[#FAFAF7]">
        {LeftPanel}

        <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 overflow-y-auto">
          <div className="w-full max-w-[400px]">

            {/* Mobile logo */}
            <div className="flex justify-center mb-10 lg:hidden">
              <Link href="/"><Image src="/Horizontal_Logo.png" alt="AR Books" width={160} height={44} priority /></Link>
            </div>

            {/* Back link */}
            <button
              onClick={() => { setStep("form"); setOtp(""); setOtpError(null); }}
              className="text-[12px] font-body text-[#999] hover:text-[#333] transition-colors mb-8 flex items-center gap-1.5"
            >
              ← Back to form
            </button>

            {/* Icon + heading */}
            <div className="flex flex-col items-center text-center mb-8">
              <div className="w-14 h-14 bg-[#FFFBEB] border border-[#FFC928]/40 rounded-2xl flex items-center justify-center mb-4">
                <Mail size={24} className="text-[#D4A017]" />
              </div>
              <h1 className="font-heading text-[26px] font-bold text-[#0D1F17] leading-tight">Check your email</h1>
              <p className="font-body text-[14px] text-[#888] mt-2 leading-relaxed">
                We sent a 6-digit code to<br />
                <span className="font-semibold text-[#111]">{pendingData?.email}</span>
              </p>
            </div>

            {/* OTP boxes */}
            <div className="mb-5">
              <OtpInput value={otp} onChange={setOtp} disabled={loading} />
            </div>

            {/* Error */}
            {otpError && (
              <div className="bg-[#FFF0F0] border border-[#E53935]/20 text-[#E53935] text-[12px] font-body px-4 py-3 rounded-lg mb-4 text-center">
                {otpError}
              </div>
            )}

            {/* Verify button */}
            <button
              onClick={handleVerifyOtp}
              disabled={loading || otp.length !== 6}
              className="w-full bg-[#0D1F17] text-white font-body text-[13px] font-bold uppercase tracking-[0.1em] py-3.5 rounded-xl hover:bg-[#203A2B] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? "Verifying…" : <><span>Verify & Create Account</span><ArrowRight size={14} /></>}
            </button>

            {/* Resend */}
            <div className="text-center mt-5">
              {resendCooldown > 0 ? (
                <p className="text-[13px] font-body text-[#999]">
                  Resend code in <span className="font-semibold text-[#555]">{resendCooldown}s</span>
                </p>
              ) : (
                <button
                  onClick={handleResend}
                  disabled={loading}
                  className="text-[13px] font-body text-[#203A2B] font-semibold hover:text-[#789185] transition-colors flex items-center gap-1.5 mx-auto disabled:opacity-50"
                >
                  <RotateCcw size={13} /> Resend code
                </button>
              )}
            </div>

            <p className="text-center text-[12px] font-body text-[#aaa] mt-6 leading-relaxed">
              The code expires in 10 minutes.<br />Check your spam folder if you don&apos;t see it.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ── STEP 1 — Registration form ────────────────────────────────────────────
  // ══════════════════════════════════════════════════════════════════════════
  return (
    <div className="min-h-screen flex bg-[#FAFAF7]">
      {LeftPanel}

      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 overflow-y-auto">
        <div className="w-full max-w-[400px]">

          {/* Mobile logo */}
          <div className="flex justify-center mb-10 lg:hidden">
            <Link href="/"><Image src="/Horizontal_Logo.png" alt="AR Books" width={160} height={44} priority /></Link>
          </div>

          {/* Heading */}
          <div className="mb-6">
            <h1 className="font-heading text-[28px] font-bold text-[#0D1F17] leading-tight">Create your account</h1>
            <p className="font-body text-[14px] text-[#888] mt-1.5">Free to join — start reading instantly</p>
          </div>

          {/* Referral banner */}
          {refCode && (
            <div className="bg-[#FFFBEB] border border-[#FFC928]/40 rounded-xl px-4 py-3 mb-5 flex items-center gap-3">
              <Gift size={16} className="text-[#D4A017] shrink-0" />
              <p className="font-body text-[13px] text-[#111]">
                You were referred by a friend! Sign up to give them a reward.
              </p>
            </div>
          )}

          {/* Google */}
          <button
            onClick={handleGoogle}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 bg-white border border-[#E2DDD8] text-[#111] font-body text-[13px] font-semibold py-3 rounded-xl hover:bg-[#F7F5F2] hover:border-[#C4BFB9] transition-all disabled:opacity-50 shadow-sm mb-5"
          >
            <GoogleIcon /> Continue with Google
          </button>

          <div className="flex items-center gap-3 mb-5">
            <div className="flex-1 h-px bg-[#E8E4DF]" />
            <span className="text-[11px] font-body text-[#C4BFB9] uppercase tracking-wider">or</span>
            <div className="flex-1 h-px bg-[#E8E4DF]" />
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <Field id="register-name" label="Full Name" error={errors.displayName?.message}>
              <input id="register-name" {...register("displayName")} placeholder="Your full name" className={inputBase} />
            </Field>

            <Field id="register-email" label="Email" error={errors.email?.message}>
              <input id="register-email" {...register("email")} type="email" autoComplete="email" placeholder="you@example.com" className={inputBase} />
            </Field>

            <Field id="register-password" label="Password" error={errors.password?.message}>
              <div className="relative">
                <input
                  id="register-password"
                  {...register("password", { onChange: (e) => setPwValue(e.target.value) })}
                  type={showPw ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Min. 8 characters"
                  maxLength={250}
                  className={`${inputBase} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#C4BFB9] hover:text-[#555] transition-colors"
                  aria-label={showPw ? "Hide password" : "Show password"}
                >
                  {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <PasswordRules value={pwValue} />
            </Field>

            <label className="flex items-start gap-3 cursor-pointer mt-1">
              <input type="checkbox" {...register("acceptTerms")} className="mt-0.5 shrink-0 w-4 h-4 accent-[#203A2B] rounded" />
              <span className="text-[12px] font-body text-[#888] leading-relaxed">
                I accept the{" "}
                <Link href="/terms" target="_blank" className="text-[#203A2B] underline underline-offset-2 hover:text-[#789185]">Terms & Conditions</Link>
                {" "}and{" "}
                <Link href="/privacy" target="_blank" className="text-[#203A2B] underline underline-offset-2 hover:text-[#789185]">Privacy Policy</Link>
              </span>
            </label>
            {errors.acceptTerms && <p className="text-[11px] text-[#E53935] font-body -mt-2">{errors.acceptTerms.message}</p>}

            {error && (
              <div className="bg-[#FFF0F0] border border-[#E53935]/20 text-[#E53935] text-[12px] font-body px-4 py-3 rounded-lg">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#0D1F17] text-white font-body text-[13px] font-bold uppercase tracking-[0.1em] py-3.5 rounded-xl hover:bg-[#203A2B] transition-colors disabled:opacity-50 flex items-center justify-center gap-2 mt-1"
            >
              {loading ? "Sending code…" : <><span>Continue</span><ArrowRight size={14} /></>}
            </button>
          </form>

          <p className="text-[12px] font-body text-[#aaa] mt-4 text-center leading-relaxed">
            We&apos;ll send a 6-digit verification code to your email.
          </p>

          <p className="text-center text-[13px] font-body text-[#999] mt-4">
            Already have an account?{" "}
            <Link href="/login" className="text-[#203A2B] font-semibold hover:text-[#789185] transition-colors">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
