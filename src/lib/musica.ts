import { addMonths, format, parseISO } from "date-fns";
import type { ClassificacaoMusica, Musica } from "./types";

/**
 * Classificação que vale hoje: uma música "Nova" passa a contar como "Antiga"
 * quando o prazo (meses) desde novaDesde termina. Nada é gravado: é calculado.
 */
export function classificacaoEfetiva(m: Pick<Musica, "classificacao" | "novaDesde">, mesesNova: number): ClassificacaoMusica | undefined {
  if (m.classificacao !== "nova") return m.classificacao;
  if (!m.novaDesde) return "nova";
  return addMonths(parseISO(m.novaDesde), mesesNova) <= new Date() ? "antiga" : "nova";
}

/** Data em que a música deixa de ser "Nova" (para mostrar ao usuário). */
export function novaAte(m: Pick<Musica, "novaDesde">, mesesNova: number): string | undefined {
  return m.novaDesde ? format(addMonths(parseISO(m.novaDesde), mesesNova), "dd/MM/yyyy") : undefined;
}

/** Tocada recentemente (dentro do prazo de aviso de repetição)? */
export function tocadaRecente(dias: number | undefined, diasRepeticao: number): boolean {
  return dias !== undefined && dias < diasRepeticao;
}
