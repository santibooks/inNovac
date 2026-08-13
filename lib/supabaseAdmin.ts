import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// ⚠️ Solo se usa dentro de app/api/** (código de servidor).
// Nunca importar este archivo desde un componente "use client".
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

// Cliente "de servidor" que respeta la sesión del usuario que hace la
// petición (para saber quién es auth.uid() dentro de las policies).
export function createServerClientWithToken(accessToken: string) {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    }
  );
}
