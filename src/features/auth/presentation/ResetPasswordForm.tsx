"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { useT } from "@/shared/i18n/client";

type Feedback = {
  tone: "error" | "success";
  message: string;
};

export function ResetPasswordForm() {
  const t = useT();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    if (password.length < 8) {
      setFeedback({
        tone: "error",
        message: t("Le mot de passe doit contenir au moins {n} caractères.", { n: 8 }),
      });
      return;
    }

    if (password !== confirmPassword) {
      setFeedback({
        tone: "error",
        message: t("Les deux mots de passe ne correspondent pas."),
      });
      return;
    }

    setIsSubmitting(true);
    const { error } = await getSupabaseBrowserClient().auth.updateUser({ password });
    setIsSubmitting(false);

    setFeedback({
      tone: error ? "error" : "success",
      message: error
        ? t("Lien invalide ou expiré. Demande un nouveau lien.")
        : t("Mot de passe mis à jour. Tu peux te connecter."),
    });
  }

  return (
    <section className="auth-content login-content">
      <header className="screen-header">
        <Link className="back-button" href="/auth/login" aria-label={t("Retour")}>
          <ArrowLeft size={25} strokeWidth={2.5} />
        </Link>
        <p><Wordmark /></p>
      </header>

      <div className="auth-intro reset-intro">
        <h1>{t("Nouveau mot de passe.")}</h1>
        <p>{t("Choisis un mot de passe sécurisé pour retrouver ton compte AlmaDwell.")}</p>
      </div>

      <form onSubmit={handleSubmit} className="auth-form login-form">
        <label className="field-label">
          {t("Nouveau mot de passe")}
          <span className="icon-input">
            <Lock size={17} aria-hidden="true" />
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder={t("Minimum {n} caractères", { n: 8 })}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              aria-label={showPassword ? t("Masquer le mot de passe") : t("Afficher le mot de passe")}
              className="password-toggle"
              onClick={() => setShowPassword((value) => !value)}
              type="button"
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </span>
        </label>

        <label className="field-label">
          {t("Confirmer le mot de passe")}
          <span className="icon-input">
            <Lock size={17} aria-hidden="true" />
            <input
              name="confirmPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder={t("Répète le mot de passe")}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
            />
          </span>
        </label>

        {feedback && (
          <p role="status" className={`auth-feedback ${feedback.tone}`}>
            {feedback.message}
          </p>
        )}

        <button className="primary-button" disabled={isSubmitting} type="submit">
          {isSubmitting ? <Loader2 className="spin-icon" size={18} /> : null}
          {t("Mettre à jour")}
        </button>
      </form>

      <Link className="guest-link" href="/auth/login">
        {t("Retour à la connexion")}
      </Link>
    </section>
  );
}
