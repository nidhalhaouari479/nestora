import { AppShell } from "@/shared/presentation/components/AppShell";
import { ResetPasswordForm } from "@/features/auth/presentation/ResetPasswordForm";

// « Mot de passe oublié » — ?email= prefilled from the login screen.
export default async function ResetPasswordPage({ searchParams }: PageProps<"/auth/reset">) {
  const { email } = await searchParams;
  return (
    <AppShell>
      <main className="min-h-dvh bg-cream text-ink">
        <ResetPasswordForm initialEmail={typeof email === "string" ? email : ""} />
      </main>
    </AppShell>
  );
}
