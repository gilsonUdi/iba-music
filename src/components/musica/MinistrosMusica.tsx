"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { Mic2, History, Loader2 } from "lucide-react";
import clsx from "clsx";
import { setTomMinistro } from "@/lib/firestore";
import { mensagemErro } from "@/lib/errors";
import { TONS } from "./MusicaCampos";
import {
  CULTO_LABELS, itensDoSetlist, escalaPublicada,
  type AppUser, type Equipe, type Escala, type Musica, type TomMusical,
} from "@/lib/types";

/**
 * Tom de cada ministro (líder de equipe) nesta música e histórico de ministrações.
 * O líder edita o próprio tom; diretor e pastor editam o de todos.
 */
export default function MinistrosMusica({
  musica, equipes, escalas, user, onAtualizar,
}: {
  musica: Musica;
  equipes: Equipe[];
  escalas: Escala[];
  user: AppUser;
  onAtualizar: (tons: Musica["tonsMinistros"]) => void;
}) {
  const podeTodos = user.roles.some(r => ["super_admin", "pastor", "diretor_musical"].includes(r));
  const [salvando, setSalvando] = useState<string | null>(null);
  const [verTudo, setVerTudo] = useState(false);

  // Ministros = líderes das equipes da igreja (+ quem já tem tom salvo, de outra igreja)
  const ministros = new Map<string, string>();
  equipes.forEach(e => { if (e.liderId) ministros.set(e.liderId, e.liderName || "Líder"); });
  Object.entries(musica.tonsMinistros ?? {}).forEach(([uid, t]) => { if (!ministros.has(uid)) ministros.set(uid, t.nome); });
  const lista = Array.from(ministros.entries()).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));

  async function mudarTom(uid: string, nome: string, tom: TomMusical | null) {
    setSalvando(uid);
    try {
      await setTomMinistro(musica.id, uid, nome, tom);
      const novos = { ...(musica.tonsMinistros ?? {}) };
      if (tom) novos[uid] = { nome, tom }; else delete novos[uid];
      onAtualizar(novos);
      toast.success(tom ? `Tom de ${nome.split(" ")[0]}: ${tom}` : `Tom de ${nome.split(" ")[0]} removido`);
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao salvar o tom"));
    } finally {
      setSalvando(null);
    }
  }

  // Histórico: escalas em que a música aparece (mais recentes primeiro)
  const hoje = format(new Date(), "yyyy-MM-dd");
  const historico = escalas
    .flatMap(e => itensDoSetlist(e)
      .filter(i => i.musicaId === musica.id)
      .map(i => {
        const eq = equipes.find(x => x.id === e.equipeId);
        return {
          id: `${e.id}-${i.id}`, data: e.data.slice(0, 10), culto: CULTO_LABELS[e.tipoCulto] ?? e.tipoCulto,
          equipe: e.equipeName, ministro: eq?.liderName, tom: i.tom || musica.tonsMinistros?.[eq?.liderId ?? ""]?.tom || musica.tom,
          reserva: !!i.reserva, futura: e.data.slice(0, 10) > hoje, rascunho: !escalaPublicada(e),
        };
      }))
    .sort((a, b) => b.data.localeCompare(a.data));
  const visiveis = verTudo ? historico : historico.slice(0, 6);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Tom por ministro */}
      <section className="card p-4 space-y-3">
        <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-1.5"><Mic2 size={15} className="text-primary-500" /> Tom por ministro</h2>
        {lista.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhum líder de equipe definido ainda.</p>
        ) : (
          <ul className="space-y-1.5">
            {lista.map(([uid, nome]) => {
              const tom = musica.tonsMinistros?.[uid]?.tom;
              const pode = podeTodos || uid === user.uid;
              return (
                <li key={uid} className="flex items-center gap-2">
                  <span className={clsx("flex-1 min-w-0 truncate text-sm", uid === user.uid ? "font-semibold text-gray-900" : "text-gray-700")}>
                    {nome}{uid === user.uid && " (você)"}
                  </span>
                  {salvando === uid && <Loader2 size={14} className="animate-spin text-gray-400" />}
                  {pode ? (
                    <select value={tom ?? ""} onChange={e => mudarTom(uid, nome, (e.target.value || null) as TomMusical | null)}
                      className="input py-1.5 w-24 text-sm text-center" aria-label={`Tom de ${nome}`}>
                      <option value="">—</option>
                      {TONS.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  ) : (
                    <span className={clsx("badge", tom ? "bg-primary-100 text-primary-700 font-bold" : "bg-gray-100 text-gray-400")}>{tom ?? "—"}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-[11px] text-gray-400">No setlist, o tom do ministro da escala já vem preenchido. Tom da igreja: {musica.tom}.</p>
      </section>

      {/* Histórico de ministrações */}
      <section className="card p-4 space-y-3">
        <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-1.5"><History size={15} className="text-primary-500" /> Histórico de ministrações</h2>
        {historico.length === 0 ? (
          <p className="text-sm text-gray-400">Ainda não foi ministrada em nenhuma escala.</p>
        ) : (
          <>
            <ul className="divide-y divide-white/5">
              {visiveis.map(h => (
                <li key={h.id} className="py-2 flex items-center gap-3">
                  <div className="w-11 text-center shrink-0">
                    <p className="text-sm font-bold text-gray-900 leading-none">{format(parseISO(h.data), "dd/MM")}</p>
                    <p className="text-[10px] text-gray-400">{format(parseISO(h.data), "yyyy", { locale: ptBR })}</p>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-800 truncate">
                      {h.ministro ?? h.equipe ?? "—"}
                      {h.futura && <span className="ml-1.5 badge bg-primary-100 text-primary-700 text-[10px]">próxima</span>}
                      {h.reserva && <span className="ml-1.5 badge bg-amber-100 text-amber-700 text-[10px]">reserva</span>}
                    </p>
                    <p className="text-xs text-gray-400 truncate">{h.culto}{h.equipe && h.ministro ? ` · ${h.equipe}` : ""}</p>
                  </div>
                  <span className="badge bg-primary-50 text-primary-700 font-bold shrink-0">{h.tom}</span>
                </li>
              ))}
            </ul>
            {historico.length > 6 && (
              <button onClick={() => setVerTudo(v => !v)} className="text-xs font-semibold text-primary-600 hover:underline">
                {verTudo ? "Mostrar menos" : `Ver todas (${historico.length})`}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
