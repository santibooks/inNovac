"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase";
import type { Area, AttendanceRecord, Profile } from "@/lib/supabase";

type Present = { id: string; full_name: string; scanned_at: string; scanned_out_at: string | null };

export default function AreaDetailPage() {
  const router = useRouter();
  const params = useParams<{ areaId: string }>();
  const supabase = createClient();

  const scannerBoxRef = useRef<HTMLDivElement>(null);
  const html5QrRef = useRef<any>(null);
  const busyRef = useRef(false);

  const audioCtxRef = useRef<AudioContext | null>(null);

  const [adminId, setAdminId] = useState<string | null>(null);
  const [area, setArea] = useState<Area | null>(null);
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [todayPresent, setTodayPresent] = useState<Present[]>([]);
  const [scanning, setScanning] = useState(false);
  const [flash, setFlash] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [scanMode, setScanMode] = useState<"entrada" | "salida">("entrada");

  const todayStr = new Date().toISOString().slice(0, 10);
  const firstOfMonthStr = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);
  const [dateFrom, setDateFrom] = useState(firstOfMonthStr);
  const [dateTo, setDateTo] = useState(todayStr);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        router.push("/auth/login");
        return;
      }
      setAdminId(auth.user.id);

      const { data: areaData } = await supabase
        .from("areas")
        .select("*")
        .eq("id", params.areaId)
        .single();

      if (!areaData || areaData.admin_id !== auth.user.id) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setArea(areaData);

      await loadEmployees();
      await loadToday();
      setLoading(false);
    })();

    return () => {
      stopScanner();
    };
  }, [params.areaId]);

  async function loadEmployees() {
    const { data } = await supabase
      .from("area_employees")
      .select("profiles(*)")
      .eq("area_id", params.areaId);
    setEmployees((data ?? []).map((r: any) => r.profiles).filter(Boolean));
  }

  async function loadToday() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const { data, error } = await supabase
      .from("attendance")
      .select("employee_id, scanned_at, scanned_out_at, profiles!attendance_employee_id_fkey(full_name)")
      .eq("area_id", params.areaId)
      .gte("scanned_at", startOfDay.toISOString())
      .order("scanned_at", { ascending: false });

    if (error) console.error("loadToday error:", error);

    setTodayPresent(
      (data ?? []).map((r: any) => ({
        id: r.employee_id,
        full_name: r.profiles?.full_name ?? "Empleado",
        scanned_at: r.scanned_at,
        scanned_out_at: r.scanned_out_at,
      }))
    );
  }

  async function startScanner() {
    if (!scannerBoxRef.current) return;

    // Crear/desbloquear el audio aquí, en el mismo click del usuario —
    // los navegadores bloquean el sonido si se crea después, de forma
    // asíncrona dentro del callback de la cámara.
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current?.state === "suspended") {
      await audioCtxRef.current.resume();
    }

    const { Html5Qrcode } = await import("html5-qrcode");
    const instance = new Html5Qrcode(scannerBoxRef.current.id);
    html5QrRef.current = instance;
    setScanning(true);
    setFlash(null);

    try {
      await instance.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: 240 },
        async (decodedText: string) => {
          if (busyRef.current) return;
          busyRef.current = true;
          await handleScan(decodedText);
        },
        () => {}
      );
    } catch {
      setFlash({ type: "err", text: "No se pudo acceder a la cámara." });
      setScanning(false);
    }
  }

  async function stopScanner() {
    const instance = html5QrRef.current;
    if (instance) {
      try {
        await instance.stop();
        await instance.clear();
      } catch {}
    }
    setScanning(false);
    busyRef.current = false;
  }

  function playBeep() {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    try {
      const playTone = (freq: number, startAt: number, duration: number) => {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = "square";
        oscillator.frequency.setValueAtTime(freq, ctx.currentTime + startAt);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime + startAt);
        gain.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + startAt + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startAt + duration);
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.start(ctx.currentTime + startAt);
        oscillator.stop(ctx.currentTime + startAt + duration + 0.02);
      };
      // Doble beep, fuerte y agudo — fácil de escuchar en un lugar con ruido
      playTone(1046, 0, 0.13);
      playTone(1318, 0.15, 0.16);
    } catch {
      // no es crítico si el navegador bloquea el audio
    }
  }

  async function handleScan(qrText: string) {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) {
      busyRef.current = false;
      return;
    }

    const res = await fetch("/api/attendance/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ qrText, areaId: params.areaId, mode: scanMode }),
    });
    const body = await res.json();

    if (!res.ok) {
      setFlash({ type: "err", text: body.error ?? "No se pudo registrar." });
      busyRef.current = false;
      return;
    }

    const label = body.type === "salida" ? "Salida registrada" : "Entrada registrada";
    setFlash({ type: "ok", text: `✔ ${label}: ${body.employee.full_name} — cámara apagada, actívala para el siguiente` });
    playBeep();

    setTodayPresent((prev) => {
      if (body.type === "salida") {
        const withoutIt = prev.filter((p) => p.id !== body.employee.id);
        const existing = prev.find((p) => p.id === body.employee.id);
        return [
          { id: body.employee.id, full_name: body.employee.full_name, scanned_at: existing?.scanned_at ?? new Date().toISOString(), scanned_out_at: new Date().toISOString() },
          ...withoutIt,
        ];
      }
      return [
        { id: body.employee.id, full_name: body.employee.full_name, scanned_at: new Date().toISOString(), scanned_out_at: null },
        ...prev,
      ];
    });

    // Apagar la cámara sola tras un escaneo exitoso, para que no vuelva a
    // leer el mismo QR por accidente antes de que quiten la credencial.
    await stopScanner();
  }

  async function handleExport() {
    setExporting(true);
    const { data, error } = await supabase
      .from("attendance")
      .select("scanned_at, scanned_out_at, scanned_date, profiles!attendance_employee_id_fkey(full_name, employee_code)")
      .eq("area_id", params.areaId)
      .gte("scanned_date", dateFrom)
      .lte("scanned_date", dateTo)
      .order("scanned_at", { ascending: false });

    if (error) {
      console.error("export error:", error);
      alert("No se pudo generar el Excel: " + error.message);
      setExporting(false);
      return;
    }

    if (!data || data.length === 0) {
      alert("No hay entradas registradas en ese rango de fechas para esta área.");
      setExporting(false);
      return;
    }

    const fileName = `asistencia-${area?.name.replace(/\s+/g, "_") ?? "area"}-${dateFrom}_a_${dateTo}.xlsx`;

    const rows = (data ?? []).map((r: any) => {
      const d = new Date(r.scanned_at);
      const salida = r.scanned_out_at ? new Date(r.scanned_out_at) : null;
      return {
        Empleado: r.profiles?.full_name ?? "—",
        "No. empleado": r.profiles?.employee_code ?? "—",
        Día: d.getDate(),
        Mes: d.getMonth() + 1,
        Año: d.getFullYear(),
        "Hora Entrada": d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        "Hora Salida": salida
          ? salida.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
          : "—",
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet["!cols"] = [{ wch: 24 }, { wch: 14 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 12 }, { wch: 12 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Asistencia");

    XLSX.writeFile(workbook, fileName);
    setExporting(false);
  }

  if (loading) {
    return (
      <div className="shell">
        <p style={{ color: "var(--ink-soft)" }}>Cargando…</p>
      </div>
    );
  }

  if (notFound || !area) {
    return (
      <div className="shell">
        <p>No se encontró esta área, o no te pertenece.</p>
        <Link href="/admin" className="btn secondary" style={{ marginTop: 16 }}>
          Volver a mis áreas
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="topbar">
        <div className="brand">
          <span className="mark">QR</span> Quickster
        </div>
        <Link href="/admin" className="btn secondary">
          Mis áreas
        </Link>
      </div>

      <div className="shell" style={{ maxWidth: 520 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
          <h1 style={{ fontSize: 22 }}>{area.name}</h1>
          <span className="mono badge profesor" style={{ fontSize: 13 }}>
            Código: {area.join_code}
          </span>
        </div>
        <p style={{ color: "var(--ink-soft)", fontSize: 14, marginBottom: 20 }}>
          Comparte el código con tus empleados para que se inscriban desde su panel.
        </p>

        <h2 style={{ fontSize: 18, marginBottom: 10 }}>Escanear entrada / salida</h2>

        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <button
            type="button"
            onClick={() => !scanning && setScanMode("entrada")}
            disabled={scanning}
            style={{
              flex: 1,
              padding: "12px 0",
              borderRadius: 4,
              border: scanMode === "entrada" ? "1px solid var(--ink)" : "1px solid var(--line)",
              background: scanMode === "entrada" ? "var(--ink)" : "transparent",
              color: scanMode === "entrada" ? "var(--parchment)" : "var(--ink)",
              fontWeight: 600,
              cursor: scanning ? "not-allowed" : "pointer",
              opacity: scanning && scanMode !== "entrada" ? 0.5 : 1,
            }}
          >
            → Registrar Entrada
          </button>
          <button
            type="button"
            onClick={() => !scanning && setScanMode("salida")}
            disabled={scanning}
            style={{
              flex: 1,
              padding: "12px 0",
              borderRadius: 4,
              border: scanMode === "salida" ? "1px solid var(--ink)" : "1px solid var(--line)",
              background: scanMode === "salida" ? "var(--ink)" : "transparent",
              color: scanMode === "salida" ? "var(--parchment)" : "var(--ink)",
              fontWeight: 600,
              cursor: scanning ? "not-allowed" : "pointer",
              opacity: scanning && scanMode !== "salida" ? 0.5 : 1,
            }}
          >
            ← Registrar Salida
          </button>
        </div>

        {flash && <div className={`flash ${flash.type === "ok" ? "ok" : "err"}`}>{flash.text}</div>}

        <div id="qr-reader" ref={scannerBoxRef} className="scanner-frame" style={{ minHeight: scanning ? "auto" : 0, marginBottom: 14 }} />

        {!scanning ? (
          <button className="btn" style={{ width: "100%", marginBottom: 28 }} onClick={startScanner}>
            📷 Activar cámara — modo {scanMode === "entrada" ? "Entrada" : "Salida"}
          </button>
        ) : (
          <button className="btn secondary" style={{ width: "100%", marginBottom: 28 }} onClick={stopScanner}>
            Detener cámara
          </button>
        )}

        <div style={{ marginBottom: 10 }}>
          <h2 style={{ fontSize: 18, marginBottom: 10 }}>Registrados hoy ({todayPresent.length})</h2>
        </div>

        <div className="card" style={{ padding: 14, marginBottom: 14 }}>
          <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-soft)", marginBottom: 10 }}>
            Exportar rango de fechas
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div className="field" style={{ margin: 0, flex: 1, minWidth: 130 }}>
              <label htmlFor="dateFrom">Desde</label>
              <input id="dateFrom" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="field" style={{ margin: 0, flex: 1, minWidth: 130 }}>
              <label htmlFor="dateTo">Hasta</label>
              <input id="dateTo" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            <button className="btn secondary" onClick={handleExport} disabled={exporting} style={{ fontSize: 13, padding: "10px 14px", whiteSpace: "nowrap" }}>
              {exporting ? "Generando…" : "⬇ Exportar a Excel"}
            </button>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button
              type="button"
              onClick={() => {
                const d = new Date();
                const day = d.getDay();
                const monday = new Date(d);
                monday.setDate(d.getDate() - ((day + 6) % 7));
                setDateFrom(monday.toISOString().slice(0, 10));
                setDateTo(todayStr);
              }}
              style={{ fontSize: 12, background: "none", border: "1px solid var(--line)", borderRadius: 20, padding: "4px 10px", cursor: "pointer", color: "var(--ink-soft)" }}
            >
              Esta semana
            </button>
            <button
              type="button"
              onClick={() => {
                setDateFrom(firstOfMonthStr);
                setDateTo(todayStr);
              }}
              style={{ fontSize: 12, background: "none", border: "1px solid var(--line)", borderRadius: 20, padding: "4px 10px", cursor: "pointer", color: "var(--ink-soft)" }}
            >
              Este mes
            </button>
            <button
              type="button"
              onClick={() => {
                setDateFrom("2020-01-01");
                setDateTo(todayStr);
              }}
              style={{ fontSize: 12, background: "none", border: "1px solid var(--line)", borderRadius: 20, padding: "4px 10px", cursor: "pointer", color: "var(--ink-soft)" }}
            >
              Todo
            </button>
          </div>
        </div>

        {todayPresent.length === 0 ? (
          <div className="card empty-state" style={{ marginBottom: 28 }}>Ninguno aún</div>
        ) : (
          <div className="card" style={{ marginBottom: 28, padding: 4 }}>
            {todayPresent.map((p, i) => (
              <div key={`${p.id}-${i}`} style={{ padding: "10px 14px", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>{p.full_name}</span>
                <span className="mono" style={{ fontSize: 12, color: "var(--ink-soft)", display: "flex", gap: 10 }}>
                  <span>→ {new Date(p.scanned_at).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}</span>
                  {p.scanned_out_at ? (
                    <span>← {new Date(p.scanned_out_at).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}</span>
                  ) : (
                    <span style={{ opacity: 0.5 }}>← —</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}

        <h2 style={{ fontSize: 18, marginBottom: 12 }}>Empleados inscritos ({employees.length})</h2>
        {employees.length === 0 ? (
          <div className="card empty-state">Nadie se ha inscrito todavía</div>
        ) : (
          <div className="card" style={{ padding: 4 }}>
            {employees.map((e) => (
              <div key={e.id} style={{ padding: "10px 14px", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between" }}>
                <span>{e.full_name}</span>
                <span className="mono" style={{ fontSize: 12, color: "var(--ink-soft)" }}>{e.employee_code ?? "—"}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
