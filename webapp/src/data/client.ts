import { createClient } from "@supabase/supabase-js";

/**
 * The same project and publishable key the iPhone app ships in its
 * Info.plist. Neither is a secret: row level security decides what a signed-in
 * person can reach. The service_role key must never appear here.
 */
const url = import.meta.env.VITE_SUPABASE_URL || "https://dfjhmkzvchooubyhpufs.supabase.co";
const key =
  import.meta.env.VITE_SUPABASE_KEY || "sb_publishable_Mf-jSoQSJ4y8pLpLsdbuJg_bcNnpKe4";

export const supabase = createClient(url, key, { auth: { flowType: "pkce" } });
