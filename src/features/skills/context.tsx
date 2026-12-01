import { createContext, useContext, useState } from "react";
import type { ReactNode, ReactElement } from "react";
import { initialPeople, initialSkills } from "./seed";
import type { Person, Skill } from "./model";

interface SkillsContextValue {
  people: Array<Person>;
  skills: Array<Skill>;
  viewer: Person;
  viewerId: string;
  setViewerId: (id: string) => void;
  updatePerson: (id: string, update: Partial<Person>) => void;
  talentEnabled: Array<string>;
  toggleTalent: (id: string) => void;
  notice: string;
  notify: (message: string) => void;
}

const SkillsContext = createContext<SkillsContextValue | null>(null);

export function SkillsProvider({ children }: { children: ReactNode }): ReactElement {
  const [people, setPeople] = useState(initialPeople);
  const [viewerId, setViewerId] = useState("1");
  const [talentEnabled, setTalentEnabled] = useState<Array<string>>([]);
  const [notice, notify] = useState("");
  const viewer = people.find((person) => person.id === viewerId);
  if (viewer === undefined) {
    throw new Error("No se encontró la persona de prueba.");
  }
  function updatePerson(id: string, update: Partial<Person>): void {
    setPeople((current) =>
      current.map((person) => (person.id === id ? { ...person, ...update } : person)),
    );
  }
  function toggleTalent(id: string): void {
    setTalentEnabled((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }
  return (
    <SkillsContext
      value={{
        people,
        skills: initialSkills,
        viewer,
        viewerId,
        setViewerId,
        updatePerson,
        talentEnabled,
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
