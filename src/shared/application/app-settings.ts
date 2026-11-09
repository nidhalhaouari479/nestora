"use client";

import { useEffect, useState } from "react";
import { env } from "@/shared/config/env";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";

// Set by the team in the backoffice (Réglages): bank, company RIB, price of a paid visit.
export type AppSettings = { companyBankName: string; companyRib: string; visitFeeTnd: number };

const FALLBACK: AppSettings = { companyBankName: env.companyBank, companyRib: env.companyRib, visitFeeTnd: 0 };

let cache: Promise<AppSettings> | null = null;

export function loadAppSettings(): Promise<AppSettings> {
  cache ??= (async () => {
    try {
      const { data, error } = await getSupabaseBrowserClient().rpc("public_app_settings");
      const row = data as { company_bank_name?: string; company_rib?: string; visit_fee_tnd?: number } | null;
      if (error || !row) return FALLBACK;
      return {
        companyBankName: row.company_bank_name || FALLBACK.companyBankName,
        companyRib: row.company_rib || FALLBACK.companyRib,
        visitFeeTnd: row.visit_fee_tnd ?? 0,
      };
    } catch {
      return FALLBACK;
    }
  })();
  return cache;
}

// null while loading.
export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  useEffect(() => {
    let alive = true;
    void loadAppSettings().then((value) => { if (alive) setSettings(value); });
    return () => { alive = false; };
  }, []);
  return settings;
}
