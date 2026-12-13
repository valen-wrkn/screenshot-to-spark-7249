import { createContext, useContext, useState, startTransition } from "react";
import type { ReactNode, ReactElement } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { snapshotOptions } from "./queries";
import { saveCycleAction, saveSkillsAction } from "./data.functions";
import type { CycleAction, SaveAction, SkillsSnapshot } from "./contracts";
import { currentCycle } from "./model";
import type { Cycle, Person, Skill } from "./model";
import type { Bet, BetAction } from "./bets-model";
import { BET_TEST_MODE_ENABLED } from "./bets-model";
import { saveBetAction } from "./bets.functions";

interface SkillsContextValue {
  betNoticesEnabled: boolean;
  bets: Array<Bet>;
  cycle: Cycle;
  cycles: Array<Cycle>;
  focusSkills: SkillsSnapshot["focusSkills"];
  saveCycle: (action: CycleAction, message: string) => Promise<boolean>;
  saveBet: (action: BetAction) => Promise<string | null>;
  today: string;
  testToday: string;
  setTestToday: (value: string) => void;
  people: Array<Person>;
  skills: Array<Skill>;
  viewer: Person;
  viewerId: string;
  actor: Person;
  choices: SkillsSnapshot["choices"];
  saving: boolean;
  savePerson: (id: string, action: SaveAction, message: string) => Promise<boolean>;
  setViewerId: (id: string) => void;
  updatePerson: (id: string, update: Partial<Person>) => void;
  talentEnabled: Array<string>;
  toggleTalent: (id: string) => void;
  notice: string;
  notify: (message: string) => void;
}

const SkillsContext = createContext<SkillsContextValue | null>(null);

export function SkillsProvider({
  children,
  userId,
}: {
  children: ReactNode;
  userId: string;
}): ReactElement {
  const [simulation, setSimulation] = useState<string | null>(null);
  const { data } = useSuspenseQuery(snapshotOptions(userId, simulation));
  const [drafts, setDrafts] = useState<Record<string, Partial<Person>>>({});
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const persist = useServerFn(saveSkillsAction);
  const persistBet = useServerFn(saveBetAction);
  const persistCycle = useServerFn(saveCycleAction);
  const [testToday, setTestToday] = useState("");
  const [notice, notify] = useState("");
  const people = data.people.map((person) => ({
    ...person,
    ...drafts[`${data.viewerId}:${person.id}`],
  }));
  const viewerId = data.viewerId;
  const viewer = people.find((person) => person.id === viewerId);
  if (viewer === undefined) {
    throw new Error("No se encontró la persona de esta sesión.");
  }
  function setViewerId(id: string): void {
    if (data.actor.role !== "superadmin") {
      return;
    }
    setDrafts({});
    startTransition(() => {
      setSimulation(id === data.actor.id ? null : id);
    });
  }
  function updatePerson(id: string, update: Partial<Person>): void {
    const key = `${viewerId}:${id}`;
    setDrafts((current) => ({ ...current, [key]: { ...current[key], ...update } }));
  }
  async function savePerson(id: string, action: SaveAction, message: string): Promise<boolean> {
    if (saving) {
      return false;
    }
    setSaving(true);
    try {
      const note = await persist({ data: { viewerId: simulation, personId: id, action } });
      await queryClient.invalidateQueries({ queryKey: ["skills", userId] });
      setDrafts((current) => {
        const next = { ...current };
        delete next[`${viewerId}:${id}`];
        return next;
      });
      notify(note === "" ? message : `${message} ${note}`);
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "No se pudo guardar. Volvé a intentar.");
      return false;
    } finally {
      setSaving(false);
    }
  }
  function toggleTalent(id: string): void {
    void savePerson(
      id,
      { kind: "permission", enabled: !data.talentEnabled.includes(id) },
      "Permiso de talento actualizado.",
    );
  }
  async function saveCycle(action: CycleAction, message: string): Promise<boolean> {
    if (saving) {
      return false;
    }
    setSaving(true);
    try {
      await persistCycle({ data: { viewerId: simulation, action } });
      await queryClient.invalidateQueries({ queryKey: ["skills", userId] });
      setDrafts({});
      notify(message);
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "No se pudo cambiar el ciclo.");
      return false;
    } finally {
      setSaving(false);
    }
  }
  async function saveBet(action: BetAction): Promise<string | null> {
    if (saving) {
      return null;
    }
    setSaving(true);
    try {
      const saved = await persistBet({ data: { viewerId: simulation, action } });
      await queryClient.invalidateQueries({ queryKey: ["skills", userId] });
      notify(saved.note === "" ? "Bet actualizado." : `Bet actualizado. ${saved.note}`);
      return saved.id;
    } catch (error) {
      notify(error instanceof Error ? error.message : "No se pudo guardar.");
      return null;
    } finally {
      setSaving(false);
    }
  }
  return (
    <SkillsContext
      value={{
        betNoticesEnabled: data.betNoticesEnabled,
        focusSkills: data.focusSkills,
        bets: data.bets,
        cycle: currentCycle(data.cycles),
        cycles: data.cycles,
        saveCycle,
        saveBet,
        today:
          BET_TEST_MODE_ENABLED &&
          viewer.role === "superadmin" &&
          data.actor.role === "superadmin" &&
          testToday !== ""
            ? testToday
            : new Date().toISOString().slice(0, 10),
        testToday,
        setTestToday,
        people,
        skills: data.skills,
        actor: data.actor,
        choices: data.choices,
        saving,
        savePerson,
        viewer,
        viewerId,
        setViewerId,
        updatePerson,
        talentEnabled: data.talentEnabled,
        toggleTalent,
        notice,
        notify,
      }}
    >
      {children}
    </SkillsContext>
  );
}

export function useSkills(): SkillsContextValue {
  const context = useContext(SkillsContext);
  if (context === null) {
    throw new Error("Falta el contexto de Pirámide de Skills.");
  }
  return context;
}
