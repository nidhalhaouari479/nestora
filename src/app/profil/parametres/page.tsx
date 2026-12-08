import { redirect } from "next/navigation";

// Former « Paramètres du compte » page: now « Mes informations » (Profil V4).
export default function ProfileSettingsPage() {
  redirect("/profil/informations");
}
