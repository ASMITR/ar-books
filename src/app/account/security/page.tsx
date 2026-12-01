"use client";

import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  updatePassword, reauthenticateWithCredential,
  EmailAuthProvider, deleteUser,
} from "firebase/auth";
import {
  Eye, EyeOff, Trash2, Shield, CheckCircle2, XCircle,
  Lock, X, Check, Loader2, ShieldCheck, RotateCcw,
} from "lucide-react";
import PasswordRules from "@/components/auth/PasswordRules";

const inputCls = "w-full bg-[#F5F2EE] border border-black/[0.08] px-4 py-3 text-[13.5px] font-body text-[#111] placeholder:text-[#C0BBB3] focus:outline-none focus:border-[#203A2B] focus:bg-white focus:ring-2 focus:ring-[#203A2B]/8 transition-all rounded-xl";

const RESEND_COOLDOWN_S = 60;

// ── 6-box OTP input ───────────────────────────────────────────────────────────
function OtpInput({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled: boolean }) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = value.padEnd(6, " ").slice(0, 6).split("");

  const focus = (i: number) => inputs.current[i]?.focus();

  const handleKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (digits[i].trim() !== "") {
        const next = [...digits]; next[i] = " "; onChange(next.join("").trimEnd());
      } else if (i > 0) {
        const next = [...digits]; next[i - 1] = " "; onChange(next.join("").trimEnd()); focus(i - 1);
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
          value={digits[i].trim()}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKey(i, e)}
          onPaste={handlePaste}
          disabled={disabled}
          className="w-11 h-14 text-center text-[22px] font-bold font-body text-[#080808] bg-[#F5F2EE] border-2 border-black/[0.08] rounded-xl focus:outline-none focus:border-red-400 focus:bg-white transition-all disabled:opacity-50"
          aria-label={`Digit ${i + 1}`}
        />
      ))}
    </div>
  );
}

export default function SecurityPage() {
  const { user } = useAuth();

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw]         = useState("");
  const [showPw, setShowPw]       = useState(false);
  const [pwSuccess, setPwSuccess] = useState(false);
  const [pwError, setPwError]     = useState<string | null>(null);
  const [pwLoading, setPwLoading] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword]   = useState("");
  const [showDeletePw, setShowDeletePw]       = useState(false);
  const [deleteError, setDeleteError]         = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading]     = useState(false);

  // OTP state — used only for Google users on account deletion
  const [deleteOtp, setDeleteOtp]           = useState("");
  const [otpSending, setOtpSending]         = useState(false);
  const [otpSent, setOtpSent]               = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const isGoogleUser = user?.providerData.some((p) => p.providerId === "google.com") ?? false;

  // Countdown ticker for OTP resend
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendCooldown]);

  // Send (or re-send) an OTP to the user's email for account deletion confirmation
  const sendDeleteOtp = async () => {
    if (!user?.email || !user?.displayName) return;
    setOtpSending(true); setDeleteError(null);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, name: user.displayName || "there" }),
      });
      const json = await res.json();
      if (!res.ok) { setDeleteError(json.error ?? "Could not send verification code. Please try again."); return; }
      setOtpSent(true);
      setDeleteOtp("");
      setResendCooldown(RESEND_COOLDOWN_S);
    } catch {
      setDeleteError("Could not send verification code. Please try again.");
    } finally { setOtpSending(false); }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setPwError("You must be signed in to change your password. Please refresh the page.");
      return;
    }
    if (!user.email) {
      setPwError("No email address is associated with this account.");
      return;
    }
    if (!currentPw) {
      setPwError("Please enter your current password.");
      return;
    }
    if (!newPw || newPw.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (newPw.length > 250) {
      setPwError("New password must be at most 250 characters.");
      return;
    }
    if (currentPw === newPw) {
      setPwError("New password must be different from your current password.");
      return;
    }

    setPwLoading(true); setPwError(null); setPwSuccess(false);
    try {
      const cred = EmailAuthProvider.credential(user.email, currentPw);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newPw);
      setPwSuccess(true); setCurrentPw(""); setNewPw("");
      setTimeout(() => setPwSuccess(false), 5000);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? "";
      if (code === "auth/wrong-password" || code === "auth/invalid-credential") {
        setPwError("Current password is incorrect. Please try again.");
      } else if (code === "auth/requires-recent-login") {
        setPwError("Your session has expired. Please sign out and sign back in, then try again.");
      } else if (code === "auth/too-many-requests") {
        setPwError("Too many attempts. Please wait a few minutes and try again.");
      } else if (code === "auth/weak-password") {
        setPwError("New password is too weak. Please choose a stronger password.");
      } else if (code === "auth/network-request-failed") {
        setPwError("Network error. Check your connection and try again.");
      } else {
        setPwError("Failed to change password. Please try again.");
      }
    } finally { setPwLoading(false); }
  };

  const handleResendVerification = async () => {
    try {
      const res = await fetch("/api/auth/send-verification", { method: "POST" });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b?.error ?? "Unknown error"); }
      setVerifyMsg("Verification email sent. Check your inbox.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setVerifyMsg(msg.includes("already verified") ? "Your email is already verified." : "Could not send verification email. Try again later.");
    }
  };

  const closeDeleteModal = () => {
    if (deleteLoading) return;
    setShowDeleteModal(false);
    setDeletePassword(""); setDeleteError(null);
    setDeleteOtp(""); setOtpSent(false); setResendCooldown(0);
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email) return;
    setDeleteLoading(true); setDeleteError(null);
    try {
      if (isGoogleUser) {
        // Verify OTP first
        if (deleteOtp.length !== 6) {
          setDeleteError("Please enter the 6-digit verification code.");
          setDeleteLoading(false); return;
        }
        const verifyRes = await fetch("/api/auth/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: user.email, otp: deleteOtp }),
        });
        const verifyJson = await verifyRes.json();
        if (!verifyRes.ok) {
          setDeleteError(verifyJson.error ?? "Incorrect code. Please try again.");
          setDeleteLoading(false); return;
        }
      } else {
        const cred = EmailAuthProvider.credential(user.email, deletePassword);
        await reauthenticateWithCredential(user, cred);
      }
      const res = await fetch("/api/account/delete", { method: "DELETE" });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b?.error ?? "Server error"); }
      try { await deleteUser(user); } catch { /* already deleted server-side */ }
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/?account=deleted";
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      const msg  = err instanceof Error ? err.message : String(err);
      if (code === "auth/wrong-password" || code === "auth/invalid-credential") setDeleteError("Incorrect password. Please try again.");
      else if (code === "auth/too-many-requests") setDeleteError("Too many attempts. Please wait a few minutes.");
      else setDeleteError(msg || "Failed to delete account. Please try again.");
    } finally { setDeleteLoading(false); }
  };

  return (
    <div className="flex flex-col gap-6">

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-[#0D1F17] rounded-2xl flex items-center justify-center shrink-0">
          <ShieldCheck size={16} className="text-[#FFC928]" strokeWidth={2} />
        </div>
        <div>
          <p className="text-[10px] font-body uppercase tracking-[0.25em] text-[#B8B3AB] leading-none mb-1">Account</p>
          <h1 className="font-heading text-[26px] sm:text-[30px] font-bold text-[#111] leading-none">Security</h1>
        </div>
      </div>

      {/* ── Email verification ──────────────────────────────────────────── */}
      <div className="bg-white border border-black/[0.06] rounded-3xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-black/[0.05] flex items-center gap-2.5">
          <div className="w-7 h-7 bg-[#F2EFE9] rounded-xl flex items-center justify-center shrink-0">
            <Shield size={13} className="text-[#203A2B]" strokeWidth={2} />
          </div>
          <h2 className="font-heading text-[14px] font-semibold text-[#111]">Email Verification</h2>
        </div>
        <div className="px-5 sm:px-6 py-5 flex flex-col gap-4">
          <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#FAFAF8] border border-black/[0.05]">
            {user?.emailVerified ? (
              <>
                <CheckCircle2 size={18} className="text-emerald-500 shrink-0" strokeWidth={2} />
                <div>
                  <p className="text-[13px] font-body font-semibold text-[#111]">Email verified</p>
                  <p className="text-[11px] font-body text-[#B8B3AB]">{user.email}</p>
                </div>
              </>
            ) : (
              <>
                <XCircle size={18} className="text-amber-500 shrink-0" strokeWidth={2} />
                <div>
                  <p className="text-[13px] font-body font-semibold text-[#111]">Email not verified</p>
                  <p className="text-[11px] font-body text-[#B8B3AB]">Please verify your email address.</p>
                </div>
              </>
            )}
          </div>
          {!user?.emailVerified && (
            <button onClick={handleResendVerification}
              className="w-full sm:w-fit text-[11px] font-body font-bold uppercase tracking-[0.1em] border border-[#203A2B] text-[#203A2B] px-5 py-2.5 rounded-xl hover:bg-[#0D1F17] hover:text-white hover:border-[#0D1F17] transition-colors">
              Resend Verification Email
            </button>
          )}
          {verifyMsg && (
            <p className="text-[12px] font-body text-[#888] flex items-center gap-1.5">
              <Check size={12} className="text-emerald-500 shrink-0" /> {verifyMsg}
            </p>
          )}
        </div>
      </div>

      {/* ── Change password ─────────────────────────────────────────────── */}
      <div className="bg-white border border-black/[0.06] rounded-3xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-black/[0.05] flex items-center gap-2.5">
          <div className="w-7 h-7 bg-[#F2EFE9] rounded-xl flex items-center justify-center shrink-0">
            <Lock size={13} className="text-[#203A2B]" strokeWidth={2} />
          </div>
          <h2 className="font-heading text-[14px] font-semibold text-[#111]">Change Password</h2>
        </div>
        {isGoogleUser ? (
          <div className="px-5 sm:px-6 py-5 max-w-lg">
            <p className="text-[13px] font-body text-[#888] leading-relaxed">
              Your account uses Google Sign-In. Password management is handled by Google — you can update your password in your{" "}
              <a href="https://myaccount.google.com/security" target="_blank" rel="noopener noreferrer" className="text-[#203A2B] underline underline-offset-2 hover:text-[#789185]">
                Google Account settings
              </a>.
            </p>
          </div>
        ) : (
        <form onSubmit={handleChangePassword} className="px-5 sm:px-6 py-5 flex flex-col gap-4 max-w-lg">
          <div className="flex flex-col gap-1.5">
            <label className="text-[10.5px] font-body font-bold uppercase tracking-[0.12em] text-[#999]">Current Password</label>
            <input type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)}
              className={inputCls} placeholder="Your current password" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[10.5px] font-body font-bold uppercase tracking-[0.12em] text-[#999]">New Password</label>
            <div className="relative">
              <input type={showPw ? "text" : "password"} value={newPw} onChange={(e) => setNewPw(e.target.value)}
                minLength={8} maxLength={250} className={`${inputCls} pr-11`} placeholder="At least 8 characters" />
              <button type="button" onClick={() => setShowPw(v => !v)} tabIndex={-1}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#C0BBB3] hover:text-[#555] transition-colors">
                {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <PasswordRules value={newPw} />
          </div>

          {pwSuccess && (
            <div className="flex items-center gap-2.5 bg-emerald-50 border border-emerald-200/80 px-4 py-3 rounded-xl">
              <Check size={14} className="text-emerald-600 shrink-0" strokeWidth={2.5} />
              <p className="text-[12px] font-body text-emerald-700">Password changed successfully.</p>
            </div>
          )}
          {pwError && (
            <div className="flex items-center gap-2.5 bg-red-50 border border-red-200/80 px-4 py-3 rounded-xl">
              <X size={14} className="text-red-500 shrink-0" />
              <p className="text-[12px] font-body text-red-600">{pwError}</p>
            </div>
          )}

          <button type="submit" disabled={pwLoading}
            className="w-full sm:w-fit inline-flex items-center justify-center gap-2 bg-[#0D1F17] text-white font-body text-[11.5px] font-bold uppercase tracking-[0.12em] px-6 py-3 rounded-xl hover:bg-[#203A2B] transition-colors disabled:opacity-50">
            {pwLoading && <Loader2 size={13} className="animate-spin" />}
            {pwLoading ? "Updating…" : "Update Password"}
          </button>
        </form>
        )}
      </div>

      {/* ── Danger zone ─────────────────────────────────────────────────── */}
      <div className="bg-white border border-red-100 rounded-3xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-red-100/80 flex items-center gap-2.5">
          <div className="w-7 h-7 bg-red-50 rounded-xl flex items-center justify-center shrink-0">
            <Trash2 size={13} className="text-red-500" strokeWidth={2} />
          </div>
          <h2 className="font-heading text-[14px] font-semibold text-[#111]">Danger Zone</h2>
        </div>
        <div className="px-5 sm:px-6 py-5 flex flex-col gap-4">
          <p className="text-[13px] font-body text-[#888] leading-relaxed max-w-lg">
            Permanently delete your account and all associated data — including orders, downloads, and your library.
            <strong className="text-red-500 font-semibold"> This cannot be undone.</strong>
          </p>
          <button onClick={() => { setShowDeleteModal(true); if (isGoogleUser) sendDeleteOtp(); }}
            className="w-full sm:w-fit inline-flex items-center justify-center gap-2 text-[11px] font-body font-bold uppercase tracking-[0.1em] border border-red-300 text-red-500 px-5 py-2.5 rounded-xl hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors">
            <Trash2 size={13} /> Delete My Account
          </button>
        </div>
      </div>

      {/* ── Delete modal ────────────────────────────────────────────────── */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 px-0 sm:px-4 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) closeDeleteModal(); }}>
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-black/[0.05]">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 bg-red-50 rounded-xl flex items-center justify-center">
                  <Trash2 size={13} className="text-red-500" strokeWidth={2} />
                </div>
                <h3 className="font-heading text-[15px] font-bold text-[#111]">Delete Account</h3>
              </div>
              <button onClick={closeDeleteModal} className="text-[#B8B3AB] hover:text-[#111] transition-colors p-1">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleDeleteAccount} className="px-5 sm:px-6 py-5 flex flex-col gap-4">
              <p className="text-[13px] font-body text-[#888] leading-relaxed">
                This will permanently erase your profile, orders, download history, and all data.
                <strong className="text-red-500 font-semibold"> This cannot be undone.</strong>
              </p>

              {isGoogleUser ? (
                <div className="flex flex-col gap-4">
                  {/* Loading spinner while sending */}
                  {otpSending && !otpSent && (
                    <div className="flex items-center justify-center gap-2 py-4 text-[13px] font-body text-[#888]">
                      <Loader2 size={14} className="animate-spin" /> Sending verification code…
                    </div>
                  )}
                  {/* OTP input — shown once code has been sent */}
                  {otpSent && (
                    <>
                      <p className="text-[12px] font-body text-[#888] text-center leading-relaxed">
                        A 6-digit code was sent to<br />
                        <span className="font-semibold text-[#111]">{user?.email}</span>
                      </p>
                      <OtpInput value={deleteOtp} onChange={setDeleteOtp} disabled={deleteLoading || otpSending} />
                      <div className="text-center">
                        {resendCooldown > 0 ? (
                          <p className="text-[12px] font-body text-[#999]">
                            Resend in <span className="font-semibold text-[#555]">{resendCooldown}s</span>
                          </p>
                        ) : (
                          <button
                            type="button"
                            onClick={sendDeleteOtp}
                            disabled={otpSending || deleteLoading}
                            className="text-[12px] font-body text-[#555] hover:text-[#111] transition-colors flex items-center gap-1.5 mx-auto disabled:opacity-50"
                          >
                            <RotateCcw size={12} /> Resend code
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10.5px] font-body font-bold uppercase tracking-[0.12em] text-[#999]">Confirm your password</label>
                  <div className="relative">
                    <input type={showDeletePw ? "text" : "password"} value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)} required autoComplete="current-password"
                      placeholder="Enter your password" className={`${inputCls} pr-11`} />
                    <button type="button" onClick={() => setShowDeletePw(v => !v)} tabIndex={-1}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#C0BBB3]">
                      {showDeletePw ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              )}

              {deleteError && (
                <div className="flex items-center gap-2.5 bg-red-50 border border-red-200/80 px-4 py-3 rounded-xl">
                  <X size={14} className="text-red-500 shrink-0" />
                  <p className="text-[12px] font-body text-red-600">{deleteError}</p>
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <button type="button" disabled={deleteLoading} onClick={closeDeleteModal}
                  className="flex-1 border border-black/[0.08] text-[12px] font-body font-bold uppercase tracking-[0.08em] text-[#555] px-4 py-3 rounded-xl hover:bg-[#F5F2EE] transition-colors disabled:opacity-50">
                  Cancel
                </button>
                <button type="submit" disabled={deleteLoading || (isGoogleUser ? (deleteOtp.length !== 6 || !otpSent) : !deletePassword)}
                  className="flex-1 bg-red-500 text-white text-[12px] font-body font-bold uppercase tracking-[0.08em] px-4 py-3 rounded-xl hover:bg-red-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                  {deleteLoading && <Loader2 size={12} className="animate-spin" />}
                  {deleteLoading ? "Deleting…" : "Delete Forever"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
