import Link from "next/link";

export default function Home() {
  return (
    <div className="shell" style={{ display: "grid", placeItems: "center", minHeight: "80vh" }}>
      <div style={{ textAlign: "center", maxWidth: 480 }}>
        <div className="brand" style={{ justifyContent: "center", fontSize: 26, marginBottom: 18 }}>
          <span className="mark">QR</span> Quickster
        </div>
        <p style={{ color: "var(--ink-soft)", marginBottom: 28, fontSize: 15 }}>
          Cada empleado lleva su credencial QR. El supervisor la escanea y la
          asistencia queda registrada al instante, con hora y fecha exactas.
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
          <Link href="/auth/login" className="btn">
            Iniciar sesión
          </Link>
          <Link href="/auth/register" className="btn secondary">
            Crear cuenta
          </Link>
        </div>
      </div>
    </div>
  );
}
