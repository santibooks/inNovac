"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase";
import type { Area, Profile } from "@/lib/supabase";

function randomJoinCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export default function AdminPage() {
  const router = useRouter();
  const supabase = createClient();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [areas, setAreas] = useState<Area[]>([]);
  const [newAreaName, setNewAreaName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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

      if (!profileData || profileData.role !== "administrador") {
        router.push(profileData?.role === "empleado" ? "/employee" : "/auth/login");
        return;
      }

      setProfile(profileData);
      await loadAreas(profileData.id);
      setLoading(false);
    })();
  }, []);

  async function loadAreas(adminId: string) {
    const { data } = await supabase
      .from("areas")
      .select("*")
      .eq("admin_id", adminId)
      .order("created_at", { ascending: false });
    setAreas(data ?? []);
  }

  async function handleCreateArea(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    setCreating(true);

    const { data, error } = await supabase
      .from("areas")
      .insert({ admin_id: profile.id, name: newAreaName, join_code: randomJoinCode() })
      .select()
      .single();

    setCreating(false);

    if (error) {
      setError("No se pudo crear el área. Intenta de nuevo.");
      return;
    }

    setNewAreaName("");
    setAreas((a) => [data, ...a]);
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

  return (
    <div>
      <div className="topbar">
        <div className="brand">
          <span className="mark">QR</span> Quickster
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span className="badge profesor">Administrador</span>
          <button onClick={handleLogout} className="btn secondary">
            Salir
          </button>
        </div>
      </div>

      <div className="shell">
        <h1 style={{ fontSize: 22, marginBottom: 4 }}>Tus áreas / sucursales</h1>
        <p style={{ color: "var(--ink-soft)", fontSize: 14, marginBottom: 24 }}>
          Cada área tiene un código para que los empleados se inscriban, y puedes
          escanear su credencial para registrar su entrada.
        </p>

        {areas.length === 0 ? (
          <div className="card empty-state" style={{ marginBottom: 24 }}>
            Aún no has creado ninguna área
          </div>
        ) : (
          <div style={{ display: "grid", gap: 10, marginBottom: 24 }}>
            {areas.map((a) => (
              <Link
                key={a.id}
                href={`/admin/${a.id}`}
                className="card"
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 18px", textDecoration: "none", color: "inherit" }}
              >
                <span style={{ fontWeight: 600 }}>{a.name}</span>
                <span className="mono" style={{ fontSize: 13, color: "var(--gold)" }}>{a.join_code}</span>
              </Link>
            ))}
          </div>
        )}

        <form onSubmit={handleCreateArea} className="card" style={{ padding: 18, maxWidth: 380 }}>
          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="areaName">Crear nueva área / sucursal</label>
            <input
              id="areaName"
              value={newAreaName}
              onChange={(e) => setNewAreaName(e.target.value)}
              placeholder="Ej. Sucursal Centro"
              required
            />
          </div>
          {error && <p className="error-text">{error}</p>}
          <button type="submit" className="btn" disabled={creating} style={{ width: "100%" }}>
            {creating ? "Creando…" : "Crear área"}
          </button>
        </form>
      </div>
    </div>
  );
}
