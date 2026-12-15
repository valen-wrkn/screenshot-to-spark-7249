import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReopenEvaluationButton } from "@/features/skills/reopen-evaluation";

afterEach(cleanup);

describe("Reopening a final evaluation", () => {
  it("requires confirmation before reopening and cancellation leaves it untouched", () => {
    const reopen = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
    render(
      <ReopenEvaluationButton personName="Persona de prueba" disabled={false} onReopen={reopen} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Reabrir evaluación" }));
    expect(reopen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(reopen).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("reopens once after confirmation and closes only on success", async () => {
    const reopen = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
    render(
      <ReopenEvaluationButton personName="Persona de prueba" disabled={false} onReopen={reopen} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Reabrir evaluación" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar reapertura" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(reopen).toHaveBeenCalledExactlyOnceWith();
  });
  it("keeps the confirmation open if the authorized write fails", async () => {
    const reopen = vi.fn<() => Promise<boolean>>().mockResolvedValue(false);
    render(
      <ReopenEvaluationButton personName="Persona de prueba" disabled={false} onReopen={reopen} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Reabrir evaluación" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar reapertura" }));
    await waitFor(() => {
      expect(reopen).toHaveBeenCalledOnce();
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
  it("cannot reopen while the cycle is closed or another write is pending", () => {
    const reopen = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
    render(
      <ReopenEvaluationButton personName="Persona de prueba" disabled={true} onReopen={reopen} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Reabrir evaluación" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(reopen).not.toHaveBeenCalled();
  });
});
