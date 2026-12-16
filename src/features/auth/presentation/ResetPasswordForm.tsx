"use client";

import { type FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Info, Loader2, Mail } from "lucide-react";
import { env } from "@/shared/config/env";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { useT } from "@/shared/i18n/client";
import { getSelectedUniversity } from "@/features/onboarding/application/universities";
import { PASSWORD_MIN_LENGTH, isValidEmail, normalizeEmail } from "../application/credentials";
import { normalizeOtp, requestPasswordResetCode, verifyRecoveryOtp } from "../application/otp";
import { PasswordField } from "./PasswordField";

type Step = "email" | "code" | "password" | "done";
type Feedback = { tone: "error" | "success"; message: string };

function formatClock(seconds: number) {
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

// « Mot de passe oublié » : 1. email → 2. 6-digit code received by email → 3. new password. No link.
export function ResetPasswordForm({ initialEmail = "" }: { initialEmail?: string }) {
  const t = useT();
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [codeLength, setCodeLength] = useState(env.otpLength);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [expiresIn, setExpiresIn] = useState(env.otpExpirySeconds);
  const [resendIn, setResendIn] = useState(env.otpResendSeconds);

  useEffect(() => {
    if (step !== "code") return;
    const timer = window.setInterval(() => {
      setExpiresIn((value) => Math.max(0, value - 1));
      setResendIn((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  useEffect(() => {
    if (step !== "done") return;
    const timer = window.setTimeout(() => {
      router.push(getSelectedUniversity() ? "/explore" : "/onboarding/university");
      router.refresh();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [step, router]);

  async function sendCode() {
    const address = normalizeEmail(email);
    if (!isValidEmail(address)) {
      setFeedback({ tone: "error", message: t("Entre une adresse email valide.") });
      return false;
    }
    setBusy(true);
    setFeedback(null);
    const result = await requestPasswordResetCode(address);
    setBusy(false);
    if (!result.ok) {
      setFeedback({ tone: "error", message: t(result.message) });
      return false;
    }
    if (result.codeLength) setCodeLength(result.codeLength);
    setEmail(address);
    setOtp("");
    setExpiresIn(env.otpExpirySeconds);
    setResendIn(env.otpResendSeconds);
    return true;
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (await sendCode()) setStep("code");
  }

  async function resend() {
    if (busy || resendIn > 0) return;
    if (await sendCode()) setFeedback({ tone: "success", message: t("Nouveau code envoyé.") });
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (otp.length !== codeLength) {
      setFeedback({ tone: "error", message: t("Entre les {n} chiffres du code.", { n: codeLength }) });
      return;
    }
    setBusy(true);
    setFeedback(null);
    const result = await verifyRecoveryOtp(email, otp);
    setBusy(false);
    if (!result.ok) {
      setFeedback({ tone: "error", message: t(result.message) });
      return;
    }
    setStep("password");
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (password.length < PASSWORD_MIN_LENGTH) {
      setFeedback({ tone: "error", message: t("Le mot de passe doit contenir au moins {n} caractères.", { n: PASSWORD_MIN_LENGTH }) });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ tone: "error", message: t("Les deux mots de passe ne correspondent pas.") });
      return;
    }
    setBusy(true);
    setFeedback(null);
    const { error } = await getSupabaseBrowserClient().auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setFeedback({
        tone: "error",
        message: error.code === "same_password"
          ? t("Choisis un mot de passe différent de l’ancien.")
          : error.code === "weak_password"
            ? t("Mot de passe trop faible. Ajoute des chiffres ou des lettres.")
            : t("Impossible de mettre à jour le mot de passe. Demande un nouveau code."),
      });
      return;
    }
    setStep("done");
    setFeedback({ tone: "success", message: t("Mot de passe mis à jour. Bienvenue sur AlmaDwell.") });
  }

  const activeIndex = Math.min(otp.length, codeLength - 1);
  const back = step === "code"
    ? <button type="button" className="back-button" onClick={() => { setStep("email"); setFeedback(null); }} aria-label={t("Retour")}><ArrowLeft size={25} strokeWidth={2.5} /></button>
    : <Link className="back-button" href="/auth/login" aria-label={t("Retour")}><ArrowLeft size={25} strokeWidth={2.5} /></Link>;

  return (
    <section className="auth-content login-content">
      <header className="screen-header">
        {back}
        <p><Wordmark /></p>
      </header>

      {step === "email" && (
        <>
          <div className="auth-intro reset-intro">
            <h1>{t("Mot de passe oublié ?")}</h1>
            <p>{t("Entre l’email de ton compte : nous t’envoyons un code pour choisir un nouveau mot de passe.")}</p>
          </div>
          <form onSubmit={submitEmail} className="auth-form login-form">
            <label className="field-label">
              {t("Email")}
              <span className="icon-input">
                <Mail size={17} aria-hidden="true" />
                <input name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} inputMode="email"
                  placeholder={t("mariem@email.com")} value={email} autoFocus
                  onChange={(event) => { setEmail(event.target.value); setFeedback(null); }} required />
              </span>
            </label>
            {feedback && <p role={feedback.tone === "error" ? "alert" : "status"} className={`auth-feedback ${feedback.tone}`}>{feedback.message}</p>}
            <button className="primary-button" disabled={busy} type="submit">
              {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}
              {t("Recevoir le code")}
            </button>
          </form>
        </>
      )}

      {step === "code" && (
        <div className="verify-content reset-code">
          <div className="verify-intro">
            <div className="phone-icon"><Mail size={28} /></div>
            <h1>{t("Entre le code reçu")}</h1>
            <p>{t("Si un compte existe, nous avons envoyé un code par email à")}<strong>{email}</strong></p>
          </div>
          <form onSubmit={submitCode}>
            <label className="otp-entry">
              <span className="sr-only">{t("Code de vérification")}</span>
              <input autoComplete="one-time-code" inputMode="numeric" maxLength={codeLength} value={otp} autoFocus
                onChange={(event) => { setOtp(normalizeOtp(event.target.value, codeLength)); setFeedback(null); }} />
              <span className="otp-digits" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${codeLength}, minmax(0, 1fr))` }}>
                {Array.from({ length: codeLength }, (_, index) => (
                  <span className={`otp-digit ${index === activeIndex ? "is-active" : ""}`} key={index}>{otp[index] ?? ""}</span>
                ))}
              </span>
            </label>
            <div className="otp-meta">
              <p>{expiresIn > 0 ? t("Code valable encore {time}", { time: formatClock(expiresIn) }) : t("Code expiré")}</p>
              <button onClick={resend} type="button" disabled={resendIn > 0 || busy}>
                {resendIn > 0 ? t("Renvoyer ({s}s)", { s: resendIn }) : t("Renvoyer")}
              </button>
            </div>
            <button className="primary-button verify-submit" type="submit" disabled={busy}>
              {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}
              {t("Continuer")}
            </button>
          </form>
          {feedback && <p role="status" className={`otp-feedback ${feedback.tone}`}>{feedback.message}</p>}
          <button className="sms-fallback" onClick={resend} type="button" disabled={resendIn > 0 || busy}>
            <Info size={17} /><span>{t("Tu n’as rien reçu ? Vérifie tes spams ou")} <b>{resendIn > 0 ? t("renvoie le code dans {s}s", { s: resendIn }) : t("renvoie le code")}</b></span>
          </button>
        </div>
      )}

      {(step === "password" || step === "done") && (
        <>
          <div className="auth-intro reset-intro">
            <h1>{t("Nouveau mot de passe.")}</h1>
            <p>{t("Choisis un mot de passe sécurisé pour retrouver ton compte AlmaDwell.")}</p>
          </div>
          <form onSubmit={submitPassword} className="auth-form login-form">
            <PasswordField label={t("Nouveau mot de passe")} name="password" autoComplete="new-password"
              placeholder={t("Minimum {n} caractères", { n: PASSWORD_MIN_LENGTH })} value={password}
              onChange={(value) => { setPassword(value); setFeedback(null); }} />
            <PasswordField label={t("Confirmer le mot de passe")} name="confirmPassword" autoComplete="new-password"
              placeholder={t("Répète le mot de passe")} value={confirmPassword}
              onChange={(value) => { setConfirmPassword(value); setFeedback(null); }} />
            {feedback && <p role={feedback.tone === "error" ? "alert" : "status"} className={`auth-feedback ${feedback.tone}`}>{feedback.message}</p>}
            <button className="primary-button" disabled={busy || step === "done"} type="submit">
              {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}
              {t("Mettre à jour")}
            </button>
          </form>
        </>
      )}

      {step !== "done" && <Link className="guest-link" href="/auth/login">{t("Retour à la connexion")}</Link>}
    </section>
  );
}
