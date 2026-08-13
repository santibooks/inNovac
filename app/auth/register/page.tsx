"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

export default function RegisterPage() {
  const router = useRouter();
  const supabase = createClient();

  const [fullName, setFullName] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [role, setRole] = useState<"empleado" | "administrador">("empleado");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role,
          employee_code: role === "empleado" ? employeeCode : null,
        },
      },
    });

    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    router.push(role === "administrador" ? "/admin" : "/employee");
    router.refresh();
  }

  return (
    <div className="shell" style={{ maxWidth: 400, paddingTop: 60 }}>
      <div className="brand" style={{ marginBottom: 28 }}>
        <span className="mark">QR</span> Quickster
      </div>

      <h1 style={{ fontSize: 24, marginBottom: 6 }}>Crear cuenta</h1>
      <p style={{ color: "var(--ink-soft)", fontSize: 14, marginBottom: 20 }}>
        Elige tu rol para continuar
      </p>

      <div style={{ display: "flex", gap: 10, marginBottom: 24 }}>
        <button
          type="button"
          onClick={() => setRole("empleado")}
          className="card"
          style={{
            flex: 1,
            padding: "16px 10px",
            textAlign: "center",
            cursor: "pointer",
            border: role === "empleado" ? "1.5px solid var(--gold)" : "1px solid var(--line)",
            background: role === "empleado" ? "rgba(182,134,44,0.08)" : "#fffdf8",
          }}
        >
          <div style={{ fontSize: 22, marginBottom: 4 }}>🧑‍💼</div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>Empleado</div>
        </button>
        <button
          type="button"
          onClick={() => setRole("administrador")}
          className="card"
          style={{
            flex: 1,
            padding: "16px 10px",
            textAlign: "center",
            cursor: "pointer",
            border: role === "administrador" ? "1.5px solid var(--gold)" : "1px solid var(--line)",
            background: role === "administrador" ? "rgba(182,134,44,0.08)" : "#fffdf8",
          }}
        >
          <div style={{ fontSize: 22, marginBottom: 4 }}>🗂️</div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>Administrador</div>
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="fullName">Nombre completo</label>
          <input
            id="fullName"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nombre y apellidos"
          />
        </div>

        {role === "empleado" && (
          <div className="field">
            <label htmlFor="employeeCode">Número de empleado</label>
            <input
              id="employeeCode"
              required
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              placeholder="Ej. EMP-045"
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="email">Correo electrónico</label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@correo.com"
          />
        </div>

        <div className="field">
          <label htmlFor="password">Contraseña</label>
          <div style={{ position: "relative" }}>
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              style={{ paddingRight: 40 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              style={{ position: "absolute", right: 10, top: 9, background: "none", border: "none", cursor: "pointer", fontSize: 16 }}
              aria-label="Mostrar/ocultar contraseña"
            >
              👀
            </button>
          </div>
        </div>

        {error && <p className="error-text">{error}</p>}

        <button type="submit" className="btn" disabled={loading} style={{ width: "100%" }}>
          {loading ? "Creando cuenta…" : "Crear cuenta"}
        </button>
      </form>

      <p style={{ marginTop: 20, fontSize: 14, color: "var(--ink-soft)" }}>
        ¿Ya tienes cuenta? <Link href="/auth/login" style={{ color: "var(--gold)" }}>Inicia sesión</Link>
      </p>
    </div>
  );
}
