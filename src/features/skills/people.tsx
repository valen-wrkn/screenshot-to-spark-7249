import { useState } from "react";
import type { ReactElement } from "react";
import { Search, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSkills } from "./context";
import { teamFor } from "./model";
import { PageTitle, PeopleTable, Restricted } from "./shared";

export function PeoplePage(): ReactElement {
  const { viewer, people } = useSkills();
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("all");
  const [status, setStatus] = useState("active");
  if (viewer.role === "colaborador") {
    return <Restricted />;
  }
  const scope =
    viewer.role === "superadmin"
      ? people.filter(
          (person) => status === "all" || (status === "active" ? person.active : !person.active),
        )
      : teamFor(viewer, people);
  const filtered = scope.filter(
    (person) =>
      (level === "all" || String(person.level) === level) &&
      `${person.name} ${person.job} ${person.area}`
        .toLocaleLowerCase("es")
        .includes(search.toLocaleLowerCase("es")),
  );
  return (
    <>
      <PageTitle
        eyebrow="PERSONAS Y CRECIMIENTO"
        title={viewer.role === "lider" ? "Mi equipo" : "Personas"}
        description={
          viewer.role === "lider"
            ? "Tu equipo directo e indirecto, en un mismo lugar."
            : "Cada persona, su recorrido y su próxima conversación."
        }
        action={
          <span className="cycle-pill">
            <Users size={14} />
            {scope.length} personas
          </span>
        }
      />
      <div className="filters">
        <div className="search-field">
          <Search size={15} />
          <Input
            aria-label="Buscar personas"
            placeholder="Buscá por nombre, rol o área"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </div>
        <Select value={level} onValueChange={setLevel}>
          <SelectTrigger className="filter-select" aria-label="Filtrar por nivel">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los niveles</SelectItem>
            {[1, 2, 3].map((item) => (
              <SelectItem value={String(item)} key={item}>
                Nivel {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {viewer.role === "superadmin" && (
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="filter-select" aria-label="Filtrar por estado">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Personas activas</SelectItem>
              <SelectItem value="inactive">Personas de baja</SelectItem>
              <SelectItem value="all">Todas las personas</SelectItem>
            </SelectContent>
          </Select>
        )}
        <span className="result-count">{filtered.length} resultados</span>
      </div>
      <div className="table-section">
        <PeopleTable people={filtered} showLeader />
      </div>
    </>
  );
}
