import { NextRequest, NextResponse } from "next/server";
import { createServerClientWithToken } from "@/lib/supabaseAdmin";
import { generateQrToken, msUntilNextWindow } from "@/lib/qrToken";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");
  if (!accessToken) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const supabase = createServerClientWithToken(accessToken);
  const { data: userData, error: userError } = await supabase.auth.getUser(accessToken);
  if (userError || !userData.user) {
    return NextResponse.json({ error: "Sesión inválida." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", userData.user.id)
    .single();

  if (!profile || profile.role !== "empleado") {
    return NextResponse.json({ error: "Solo los empleados tienen credencial QR." }, { status: 403 });
  }

  const token = generateQrToken(profile.id);
  const expiresInMs = msUntilNextWindow();

  return NextResponse.json({ token, expiresInMs });
}
