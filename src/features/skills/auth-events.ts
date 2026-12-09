import type { AuthChangeEvent } from "@supabase/supabase-js";

export function deferAuthTransition(event: AuthChangeEvent, transition: () => void): void {
  if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") {
    return;
  }
  setTimeout(transition, 0);
}

export function hasFailedAuthLink(hash: string, search: string): boolean {
  const fragment = new URLSearchParams(hash.replace(/^#/u, ""));
  const query = new URLSearchParams(search);
  return (
    fragment.has("error") ||
    fragment.has("error_code") ||
    query.has("error") ||
    query.has("error_code")
  );
}

export const MIN_PASSWORD_LENGTH = 10;

export function passwordProblem(password: string, confirmation: string): string {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (password !== confirmation) {
    return "Las dos contraseñas no coinciden.";
  }
  return "";
}
