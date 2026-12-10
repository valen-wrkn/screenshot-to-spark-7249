import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { Mail, ArrowRight, LogOut, KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { hasFailedAuthLink, passwordProblem } from "./auth-events";
import { WorkanaLogo, WorkanaRing } from "./brand";

export function AuthPage(): ReactElement {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
  async function signIn(): Promise<void> {
    setBusy(true);
    setError("");
    try {
      const result = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (result.error === null) {
        setSignedIn(true);
        window.location.replace("/");
      } else {
        setError("El email o la contraseña no coinciden. Revisalos y volvé a intentar.");
      }
    } catch {
      setError("No pudimos conectar. Volvé a intentar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <section className="auth-brand-panel" aria-label="Workana">
        <WorkanaLogo inverse className="auth-logo" />
        <div className="auth-brand-copy">
          <p className="auth-kicker">PEOPLE & CULTURE</p>
          <p className="auth-brand-title">El crecimiento es compartido.</p>
          <p className="auth-brand-subtitle">Una conversación a la vez.</p>
        </div>
        <WorkanaRing className="auth-ring" />
        <p className="auth-brand-footer">Workana · Ciclo de evaluación</p>
      </section>
      <section className="auth-form-panel" aria-label="Ingreso a Pirámide de Skills">
        <div className="auth-form-content">
          <p className="eyebrow">CICLO DE EVALUACIÓN</p>
          <h1 className="auth-title">Pirámide de Skills</h1>
          <p className="auth-description">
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
                void signIn();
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
              <div>
                <label htmlFor="login-password" className="form-label">
                  Contraseña
                </label>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                  }}
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Ingresando…" : "Ingresar"}
                <ArrowRight />
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={busy || email.trim() === ""}
                onClick={() => {
                  void send();
                }}
              >
                <Mail />
                Recibir link de ingreso por email
              </Button>
            </form>
          )}
          {error !== "" && (
            <p role="alert" className="text-destructive mt-5">
              {error}
            </p>
          )}
        </div>
      </section>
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

export function ChangePasswordButton(): ReactElement {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  async function save(): Promise<void> {
    const problem = passwordProblem(password, confirmation);
    if (problem !== "") {
      setError(problem);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await supabase.auth.updateUser({ password });
      if (result.error === null) {
        setDone(true);
        setPassword("");
        setConfirmation("");
      } else {
        setError("No se pudo cambiar la contraseña. Probá con otra más difícil de adivinar.");
      }
    } catch {
      setError("No pudimos conectar. Volvé a intentar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setDone(false);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          title="Cambiar contraseña"
          aria-label="Cambiar contraseña"
        >
          <KeyRound size={17} />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cambiar contraseña</DialogTitle>
          <DialogDescription>
            Elegí una contraseña de al menos 10 caracteres que no uses en otro lugar.
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <p role="status">Listo. La próxima vez ingresá con tu nueva contraseña.</p>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <div>
              <label htmlFor="new-password" className="form-label">
                Nueva contraseña
              </label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                }}
              />
            </div>
            <div>
              <label htmlFor="confirm-password" className="form-label">
                Repetí la contraseña
              </label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                required
                value={confirmation}
                onChange={(event) => {
                  setConfirmation(event.target.value);
                }}
              />
            </div>
            {error !== "" && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={busy}>
                {busy ? "Guardando…" : "Guardar contraseña"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
