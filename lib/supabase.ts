import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

export type Profile = {
  id: string;
  full_name: string;
  role: "administrador" | "empleado";
  employee_code: string | null;
  created_at: string;
};

export type Area = {
  id: string;
  admin_id: string;
  name: string;
  join_code: string;
  created_at: string;
};

export type AttendanceRecord = {
  id: string;
  area_id: string;
  employee_id: string;
  scanned_by: string;
  scanned_at: string;
};
