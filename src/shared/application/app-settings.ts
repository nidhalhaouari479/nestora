"use client";

import { useEffect, useState } from "react";
import { env } from "@/shared/config/env";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";

// Set by the team in the backoffice (Réglages): bank, company RIB, price of a paid visit, wallet amounts (TND).
export type AppSettings = {
  companyBankName: string; companyRib: string; visitFeeTnd: number;
  startWallet: number; referralOwnerReward: number; referralUserReward: number;
};

const FALLBACK: AppSettings = {
  companyBankName: env.companyBank, companyRib: env.companyRib, visitFeeTnd: 0,
  startWallet: 0, referralOwnerReward: 0, referralUserReward: 0,
};

let cache: Promise<AppSettings> | null = null;

export function loadAppSettings(): Promise<AppSettings> {
  cache ??= (async () => {
    try {
      const { data, error } = await getSupabaseBrowserClient().rpc("public_app_settings");
      const row = data as {
        company_bank_name?: string; company_rib?: string; visit_fee_tnd?: number;
        start_wallet?: number; referral_owner_reward?: number; referral_user_reward?: number;
      } | null;
      if (error || !row) return FALLBACK;
      return {
        companyBankName: row.company_bank_name || FALLBACK.companyBankName,
        companyRib: row.company_rib || FALLBACK.companyRib,
        visitFeeTnd: row.visit_fee_tnd ?? 0,
        startWallet: Number(row.start_wallet ?? 0),
        referralOwnerReward: Number(row.referral_owner_reward ?? 0),
        referralUserReward: Number(row.referral_user_reward ?? 0),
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
