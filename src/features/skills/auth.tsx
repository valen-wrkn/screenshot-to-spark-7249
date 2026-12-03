import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { Layers3, Mail, ArrowRight, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { hasFailedAuthLink } from "./auth-events";

export function AuthPage(): ReactElement {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let active = true;
    const failedLink = hasFailedAuthLink(window.location.hash, window.location.search);
    const check = async (): Promise<void> => {
      try {
        await consumeAuthLink(window.location.hash, window.location.search);
        const result = await supabase.auth.getUser();
        if (!active) {
          return;
        }
        if (result.data.user !== null) {
          setSignedIn(true);
          window.location.replace("/");
          return;
        }
        if (failedLink) {
          setError(
            "Este link ya fue usado o venció. Pedí uno nuevo y abrí solamente el último email recibido.",
          );
          window.history.replaceState(null, "", window.location.pathname);
        }
      } catch {
        if (active) {
          setError("No pudimos verificar tu sesión. Volvé a intentar.");
        }
      }
    };
    void check();
    return () => {
      active = false;
    };
  }, []);
  async function send(): Promise<void> {
    setBusy(true);
    setError("");
    try {
      const result = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth` },
      });
      if (result.error === null) {
        setSent(true);
      } else {
        setError(
          "No pudimos enviar el link. Revisá tu email o consultá a quien administra el ciclo.",
        );
      }
    } catch {
      setError("No pudimos conectar. Volvé a intentar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="min-h-screen bg-background flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <Layers3 size={42} className="text-primary mb-6" />
        <p className="text-muted-foreground mb-3">Ciclo Q4 2026</p>
        <h1 className="text-3xl font-semibold text-primary mb-3">Pirámide de Skills</h1>
        <p className="text-muted-foreground mb-8">
          {sent
            ? "Revisá tu email para continuar."
            : "Ingresá a tu evaluación y a las conversaciones de tu equipo."}
        </p>
        {signedIn ? (
          <div role="status" className="space-y-5">
            <p>Ya ingresaste. Te estamos llevando a la plataforma…</p>
            <Button
              onClick={() => {
                window.location.replace("/");
              }}
            >
              Entrar a la plataforma
              <ArrowRight />
            </Button>
          </div>
        ) : sent ? (
          <div role="status" className="space-y-5">
            <Mail className="text-primary" />
            <p>
              Si tu cuenta está habilitada, vas a recibir un link en{" "}
              <strong className="break-all">{email}</strong>.
            </p>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                void send();
              }}
            >
              <Mail />
              {busy ? "Enviando…" : "Enviar un nuevo link"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setSent(false);
              }}
            >
              Usar otro email
            </Button>
          </div>
        ) : (
          <form
            className="space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <div>
              <label htmlFor="login-email" className="form-label">
                Email
              </label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                }}
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              <Mail />
              {busy ? "Enviando…" : "Recibir link de ingreso"}
              <ArrowRight />
            </Button>
            <Button variant="outline" className="w-full" disabled>
              Ingresar con Google · Próximamente
            </Button>
          </form>
        )}
        {error !== "" && (
          <p role="alert" className="text-destructive mt-5">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}

async function consumeAuthLink(hash: string, search: string): Promise<void> {
  const fragment = new URLSearchParams(hash.replace(/^#/u, ""));
  const accessToken = fragment.get("access_token");
  const refreshToken = fragment.get("refresh_token");
  if (accessToken !== null && refreshToken !== null) {
    await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    window.history.replaceState(null, "", window.location.pathname);
    return;
  }
  const code = new URLSearchParams(search).get("code");
  if (code !== null) {
    await supabase.auth.exchangeCodeForSession(code);
    window.history.replaceState(null, "", window.location.pathname);
  }
}

export function SignOutButton(): ReactElement {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function signOut(): Promise<void> {
    setBusy(true);
    const result = await supabase.auth.signOut();
    if (result.error !== null) {
      setError("No se pudo cerrar la sesión.");
    }
    setBusy(false);
  }
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        title="Cerrar sesión"
        aria-label="Cerrar sesión"
        disabled={busy}
        onClick={() => {
          void signOut();
        }}
      >
        <LogOut size={17} />
      </Button>
      {error !== "" && <span role="alert">{error}</span>}
    </>
  );
}
