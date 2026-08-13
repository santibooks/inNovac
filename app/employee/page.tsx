"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase";
import type { Area, Profile } from "@/lib/supabase";

export default function EmployeePage() {
  const router = useRouter();
  const supabase = createClient();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [qrStatus, setQrStatus] = useState<"loading" | "active" | "error">("loading");
  const [areas, setAreas] = useState<Area[]>([]);
  const [joinCode, setJoinCode] = useState("");
  const [joinMsg, setJoinMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshTimeout = useRef<NodeJS.Timeout | null>(null);
  const tickInterval = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        router.push("/auth/login");
        return;
      }

      const { data: profileData } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", auth.user.id)
        .single();

      if (!profileData || profileData.role !== "empleado") {
        router.push(profileData?.role === "administrador" ? "/admin" : "/auth/login");
        return;
      }

      setProfile(profileData);
      await loadAreas();
      await refreshQr();
      setLoading(false);
    })();

    return () => {
      if (refreshTimeout.current) clearTimeout(refreshTimeout.current);
      if (tickInterval.current) clearInterval(tickInterval.current);
    };
  }, []);

  async function loadAreas() {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    const { data } = await supabase
      .from("area_employees")
      .select("areas(*)")
      .eq("employee_id", auth.user.id);

    const list = (data ?? []).map((row: any) => row.areas).filter(Boolean) as Area[];
    setAreas(list);
  }

  async function refreshQr() {
    setQrStatus("loading");
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) {
      setQrStatus("error");
      return;
    }

    try {
      const res = await fetch("/api/qr-token", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw new Error("token request failed");
      const { token, expiresInMs } = await res.json();

      const dataUrl = await QRCode.toDataURL(token, {
        margin: 1,
        width: 220,
        color: { dark: "#16233f", light: "#f5f0e4" },
      });
      setQrDataUrl(dataUrl);
      setQrStatus("active");

      const seconds = Math.max(1, Math.round(expiresInMs / 1000));
      setSecondsLeft(seconds);

      if (tickInterval.current) clearInterval(tickInterval.current);
      tickInterval.current = setInterval(() => {
        setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
      }, 1000);

      if (refreshTimeout.current) clearTimeout(refreshTimeout.current);
      refreshTimeout.current = setTimeout(refreshQr, expiresInMs);
    } catch {
      setQrStatus("error");
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setJoinMsg(null);
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) return;

    const res = await fetch("/api/areas/join", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ joinCode }),
    });
    const body = await res.json();

    if (!res.ok) {
      setJoinMsg({ type: "err", text: body.error ?? "No se pudo unir al área." });
      return;
    }

    setJoinMsg({ type: "ok", text: `Te uniste a "${body.area.name}".` });
    setJoinCode("");
    loadAreas();
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/auth/login");
  }

  if (loading || !profile) {
    return (
      <div className="shell">
        <p style={{ color: "var(--ink-soft)" }}>Cargando…</p>
      </div>
    );
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(1, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div>
      <div className="topbar">
        <div className="brand">
          <span className="mark">QR</span> Quickster
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span className="badge alumno">Empleado</span>
          <button onClick={handleLogout} className="btn secondary">
            Salir
          </button>
        </div>
      </div>

      <div className="shell">
        <h1 style={{ fontSize: 20, marginBottom: 18 }}>Tu credencial de asistencia</h1>

        <div className="credential" style={{ maxWidth: 380, marginBottom: 10 }}>
          <div className="top">
            <div>
              <div className="eyebrow">Credencial de asistencia</div>
              <div className="name">{profile.full_name}</div>
            </div>
          </div>

          <div className="qr-wrap" style={{ position: "relative" }}>
            {qrStatus === "active" && qrDataUrl && (
              <img src={qrDataUrl} alt="Código QR de asistencia" width={192} height={192} />
            )}
            {qrStatus === "loading" && (
              <div style={{ width: 192, height: 192, display: "grid", placeItems: "center", color: "var(--ink-soft)" }}>
                Generando…
              </div>
            )}
            {qrStatus === "error" && (
              <div style={{ width: 192, height: 192, display: "grid", placeItems: "center", color: "var(--danger)", fontSize: 13, textAlign: "center", padding: 12 }}>
                No se pudo generar el QR. Intenta recargar.
              </div>
            )}
          </div>

          <div className="matricula" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>No. empleado: {profile.employee_code ?? "—"}</span>
            {qrStatus === "active" && (
              <span className="mono" style={{ color: "var(--gold-bright)" }}>
                {mm}:{ss}
              </span>
            )}
          </div>
        </div>

        {qrStatus === "active" && (
          <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 32 }}>
            ✅ QR activo — se renueva automáticamente cada 5 minutos
          </p>
        )}

        <h2 style={{ fontSize: 18, marginBottom: 12 }}>Mis áreas</h2>

        {areas.length === 0 ? (
          <div className="card empty-state" style={{ marginBottom: 20 }}>
            Aún no estás inscrito en ninguna área
          </div>
        ) : (
          <div className="card" style={{ marginBottom: 20, padding: 4 }}>
            {areas.map((a) => (
              <div key={a.id} style={{ padding: "12px 14px", borderBottom: "1px solid var(--line)" }}>
                {a.name}
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleJoin} className="card" style={{ padding: 18, maxWidth: 380 }}>
          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="joinCode">Unirme a un área</label>
            <input
              id="joinCode"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Código del área, ej. AB12CD"
              required
            />
          </div>
          {joinMsg && <div className={`flash ${joinMsg.type === "ok" ? "ok" : "err"}`}>{joinMsg.text}</div>}
          <button type="submit" className="btn secondary" style={{ width: "100%" }}>
            Unirme
          </button>
        </form>
      </div>
    </div>
  );
}
