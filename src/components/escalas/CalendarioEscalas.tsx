"use client";

import { useMemo } from "react";
import {
  addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, isToday,
  startOfMonth, startOfWeek, subMonths,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import clsx from "clsx";
import { corVisivel } from "@/lib/cores";
import { CULTO_LABELS, escalaPublicada, type Equipe, type Escala } from "@/lib/types";

const DIAS = ["D", "S", "T", "Q", "Q", "S", "S"];

/** Calendário do mês com as escalas em cada dia (cor da equipe; tracejado = em elaboração). */
export default function CalendarioEscalas({
  mes, onMes, escalas, equipes, podeCriar, onAbrir, onNovaData,
}: {
  mes: Date;
  onMes: (d: Date) => void;
  escalas: Escala[];
  equipes: Equipe[];
  podeCriar: boolean;
  onAbrir: (e: Escala) => void;
  onNovaData: (dataISO: string) => void;
}) {
  const dias = useMemo(() => eachDayOfInterval({
    start: startOfWeek(startOfMonth(mes), { weekStartsOn: 0 }),
    end: endOfWeek(endOfMonth(mes), { weekStartsOn: 0 }),
  }), [mes]);

  const porDia = useMemo(() => {
    const mapa = new Map<string, Escala[]>();
    for (const e of escalas) {
      const k = e.data.slice(0, 10);
      mapa.set(k, [...(mapa.get(k) ?? []), e]);
    }
    return mapa;
  }, [escalas]);

  const doMes = escalas.filter(e => e.data.slice(0, 7) === format(mes, "yyyy-MM"));
  const emElaboracao = doMes.filter(e => !escalaPublicada(e)).length;

  return (
    <div className="card p-3 sm:p-5 space-y-3">
      {/* Cabeçalho do mês */}
      <div className="flex items-center gap-2">
        <button onClick={() => onMes(subMonths(mes, 1))} className="p-2 rounded-xl hover:bg-white/5" aria-label="Mês anterior"><ChevronLeft size={18} /></button>
        <div className="flex-1 text-center">
          <p className="font-bold text-gray-900 capitalize">{format(mes, "MMMM 'de' yyyy", { locale: ptBR })}</p>
          <p className="text-xs text-gray-400">
            {doMes.length} culto{doMes.length !== 1 ? "s" : ""}{emElaboracao > 0 && ` · ${emElaboracao} em elaboração`}
          </p>
        </div>
        <button onClick={() => onMes(addMonths(mes, 1))} className="p-2 rounded-xl hover:bg-white/5" aria-label="Próximo mês"><ChevronRight size={18} /></button>
      </div>
      <div className="flex justify-center">
        <button onClick={() => onMes(new Date())} className="text-xs font-semibold text-primary-600 hover:underline">Hoje</button>
      </div>

      {/* Grade */}
      <div className="grid grid-cols-7 gap-1">
        {DIAS.map((d, i) => (
          <div key={i} className="text-center text-[11px] font-semibold text-gray-400 pb-1">{d}</div>
        ))}
        {dias.map(dia => {
          const k = format(dia, "yyyy-MM-dd");
          const lista = porDia.get(k) ?? [];
          const foraDoMes = !isSameMonth(dia, mes);
          const hoje = isToday(dia);
          const vazio = lista.length === 0;
          return (
            <div
              key={k}
              className={clsx("relative min-h-[64px] sm:min-h-[92px] rounded-xl p-1 flex flex-col gap-1 border transition-colors",
                foraDoMes ? "opacity-35 border-transparent" : "border-white/5",
                hoje && "border-primary-400/60",
                vazio && podeCriar && !foraDoMes && "group hover:bg-white/5 cursor-pointer")}
              onClick={() => vazio && podeCriar && !foraDoMes && onNovaData(k)}
              role={vazio && podeCriar && !foraDoMes ? "button" : undefined}
              aria-label={vazio && podeCriar && !foraDoMes ? `Criar escala em ${format(dia, "dd/MM")}` : undefined}
            >
              <span className={clsx("text-[11px] font-semibold self-end px-1 rounded-md",
                hoje ? "bg-primary-500 text-white" : "text-gray-500")}>
                {format(dia, "d")}
              </span>
              {lista.map(e => {
                const eq = equipes.find(x => x.id === e.equipeId);
                const cor = corVisivel(eq?.cor);
                const rascunho = !escalaPublicada(e);
                return (
                  <button key={e.id} onClick={ev => { ev.stopPropagation(); onAbrir(e); }}
                    title={`${CULTO_LABELS[e.tipoCulto] ?? e.tipoCulto}${e.equipeName ? ` · ${e.equipeName}` : ""}${rascunho ? " · em elaboração" : ""}`}
                    className={clsx("w-full text-left rounded-md px-1 py-0.5 text-[10px] sm:text-[11px] font-semibold leading-tight truncate border",
                      rascunho ? "border-dashed" : "border-transparent")}
                    style={{ backgroundColor: `${cor}${rascunho ? "14" : "2e"}`, color: cor, borderColor: rascunho ? `${cor}99` : undefined }}>
                    <span className="hidden sm:inline">{e.equipeName ?? CULTO_LABELS[e.tipoCulto]}</span>
                    <span className="sm:hidden">{(e.equipeName ?? CULTO_LABELS[e.tipoCulto] ?? "").replace(/^Equipe\s+/i, "")}</span>
                  </button>
                );
              })}
              {vazio && podeCriar && !foraDoMes && (
                <Plus size={14} className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />
              )}
              {/* Dia com escala: ainda dá para criar outra (ex.: Louvor Kids no mesmo dia) */}
              {!vazio && podeCriar && !foraDoMes && (
                <button onClick={ev => { ev.stopPropagation(); onNovaData(k); }}
                  className="mt-auto self-center p-0.5 rounded-md text-gray-300 hover:text-primary-500 hover:bg-white/5"
                  aria-label={`Criar outra escala em ${format(dia, "dd/MM")}`} title="Outra escala neste dia">
                  <Plus size={12} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-400 pt-1">
        <span className="flex items-center gap-1.5"><span className="w-4 h-2.5 rounded-sm bg-primary-500/40" /> Publicada</span>
        <span className="flex items-center gap-1.5"><span className="w-4 h-2.5 rounded-sm border border-dashed border-primary-400" /> Em elaboração</span>
        {podeCriar && <span>Toque num dia vazio (ou no +) para criar uma escala</span>}
      </div>
    </div>
  );
}
