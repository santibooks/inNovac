import { NextRequest, NextResponse } from "next/server";
import { createServerClientWithToken, createAdminClient } from "@/lib/supabaseAdmin";

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");
  if (!accessToken) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const { joinCode } = await req.json();
  if (!joinCode) {
    return NextResponse.json({ error: "Falta el código del área." }, { status: 400 });
  }

  const supabase = createServerClientWithToken(accessToken);
  const { data: userData, error: userError } = await supabase.auth.getUser(accessToken);
  if (userError || !userData.user) {
    return NextResponse.json({ error: "Sesión inválida." }, { status: 401 });
  }

  const admin = createAdminClient();

  const { data: area } = await admin
    .from("areas")
    .select("id, name")
    .eq("join_code", joinCode.trim().toUpperCase())
    .maybeSingle();

  if (!area) {
    return NextResponse.json({ error: "No existe ninguna área con ese código." }, { status: 404 });
  }

  const { error: insertError } = await admin.from("area_employees").insert({
    area_id: area.id,
    employee_id: userData.user.id,
  });

  if (insertError) {
    if (insertError.code === "23505") {
      return NextResponse.json({ error: "Ya estás inscrito en esa área." }, { status: 409 });
    }
    return NextResponse.json({ error: "No se pudo completar la inscripción." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, area });
}
