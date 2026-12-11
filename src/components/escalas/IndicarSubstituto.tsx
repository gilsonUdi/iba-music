"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import clsx from "clsx";
import { Loader2, Search, UserRoundCheck } from "lucide-react";
import Sheet from "@/components/ui/Sheet";
import { getAllMusicos, getEquipes, getEscalas, getEquipe, indicarSubstituto } from "@/lib/firestore";
import { mensagemErro } from "@/lib/errors";
import { tituloEscala } from "@/lib/exportar";
import { INSTRUMENTO_LABELS, CULTO_LABELS, type AppUser, type Equipe, type Escala } from "@/lib/types";

/**
 * Músico que não pode ir: recusa a escala indicando quem vai no lugar dele.
 * O substituto pode ser de qualquer equipe; ele entra só nesta escala e precisa dar o aceite.
 */
export default function IndicarSubstituto({
  escala, user, aberto, onFechar, onFeito,
}: {
  escala: Escala;
  user: AppUser;
  aberto: boolean;
  onFechar: () => void;
  onFeito: () => void;
}) {
  const [musicos, setMusicos] = useState<AppUser[]>([]);
  const [equipes, setEquipes] = useState<Equipe[]>([]);
  const [ocupados, setOcupados] = useState<Map<string, string>>(new Map());
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [escolhido, setEscolhido] = useState<AppUser | null>(null);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    setCarregando(true);
    setEscolhido(null);
    setBusca("");
    setMotivo("");
    const igreja = escala.igrejaId ?? user.igrejaId;
    Promise.all([getAllMusicos(igreja), getEquipes(igreja), getEscalas(igreja)])
      .then(([ms, eqs, escs]) => {
        setMusicos(ms);
        setEquipes(eqs);
        // Quem já está em outra escala no mesmo dia não pode ser indicado
        const dia = escala.data.slice(0, 10);
        const mapa = new Map<string, string>();
        for (const e of escs) {
          if (e.data.slice(0, 10) !== dia) continue;
          const onde = e.id === escala.id ? "nesta escala" : `${e.equipeName ?? "outra equipe"} · ${CULTO_LABELS[e.tipoCulto] ?? e.tipoCulto}`;
          for (const m of e.membros) if (!mapa.has(m.uid)) mapa.set(m.uid, onde);
        }
        setOcupados(mapa);
      })
      .catch(e => toast.error(mensagemErro(e, "Erro ao carregar os músicos")))
      .finally(() => setCarregando(false));
  }, [aberto, escala, user.igrejaId]);

  const meuInstrumento = escala.membros.find(m => m.uid === user.uid)?.instrumento;
  const equipesDe = (uid: string) => equipes.filter(e => e.membros.includes(uid)).map(e => e.name);

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return musicos
      .filter(m => m.uid !== user.uid && m.ativo !== false)
      .filter(m => !q || m.name.toLowerCase().includes(q))
      // primeiro quem toca o mesmo instrumento e está livre
      .sort((a, b) => {
        const livreA = ocupados.has(a.uid) ? 1 : 0, livreB = ocupados.has(b.uid) ? 1 : 0;
        if (livreA !== livreB) return livreA - livreB;
        const instA = (a.instrumentos ?? [a.instrumento]).includes(meuInstrumento) ? 0 : 1;
        const instB = (b.instrumentos ?? [b.instrumento]).includes(meuInstrumento) ? 0 : 1;
        if (instA !== instB) return instA - instB;
        return a.name.localeCompare(b.name, "pt-BR");
      });
  }, [musicos, busca, ocupados, meuInstrumento, user.uid]);

  async function confirmar() {
    if (!escolhido) { toast.error("Escolha quem vai no seu lugar"); return; }
    setEnviando(true);
    try {
      const lider = escala.equipeId ? (await getEquipe(escala.equipeId).catch(() => null))?.liderId : undefined;
      const instrumento = (escolhido.instrumentos ?? []).includes(meuInstrumento!) ? meuInstrumento
        : escolhido.instrumentoPrincipal ?? escolhido.instrumento ?? meuInstrumento;
      await indicarSubstituto(escala, { uid: user.uid, name: user.name },
        { uid: escolhido.uid, name: escolhido.name, instrumento, motivo: motivo.trim() || undefined },
        tituloEscala(escala), lider);
      toast.success(`${escolhido.name.split(" ")[0]} foi indicado(a) e vai receber o aviso para confirmar.`);
      onFeito();
      onFechar();
    } catch (e) {
      toast.error(mensagemErro(e, "Não foi possível registrar a substituição"));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Sheet aberto={aberto} onFechar={onFechar} className="sm:max-w-md">
      <div className="p-5 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Não vou poder ir</h2>
          <p className="text-sm text-gray-500 mt-1">
            Indique quem vai no seu lugar em <strong>{tituloEscala(escala)}</strong>. Pode ser de outra equipe:
            ele entra só nesta escala e recebe o aviso para confirmar.
          </p>
        </div>

        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar músico…" className="input pl-9" />
        </div>

        {carregando ? (
          <div className="flex justify-center py-6"><Loader2 className="animate-spin text-primary-500" /></div>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {lista.length === 0 && <p className="text-sm text-gray-400 text-center py-4">Nenhum músico encontrado</p>}
            {lista.map(m => {
              const onde = ocupados.get(m.uid);
              const sel = escolhido?.uid === m.uid;
              const instrs = (m.instrumentos?.length ? m.instrumentos : m.instrumento ? [m.instrumento] : []);
              return (
                <button key={m.uid} type="button" disabled={!!onde} onClick={() => setEscolhido(m)}
                  className={clsx("w-full text-left flex items-center gap-3 p-2.5 rounded-xl border transition-colors",
                    sel ? "border-primary-400 bg-primary-500/15" : "border-transparent hover:bg-white/5",
                    onde && "opacity-50 cursor-not-allowed")}>
                  <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center shrink-0">
                    <span className="text-primary-700 text-xs font-bold">{m.name[0]}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{m.name}</p>
                    <p className="text-xs text-gray-400 truncate">
                      {instrs.map(i => INSTRUMENTO_LABELS[i]).join(", ") || "—"}
                      {equipesDe(m.uid).length > 0 && <span> · {equipesDe(m.uid).join(", ")}</span>}
                    </p>
                    {onde && <p className="text-[11px] text-amber-600">Já escalado(a): {onde}</p>}
                  </div>
                  {sel && <UserRoundCheck size={18} className="text-primary-500 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}

        <div>
          <label className="label">Motivo (opcional)</label>
          <input value={motivo} onChange={e => setMotivo(e.target.value)} className="input" placeholder="Ex.: viagem, trabalho…" maxLength={120} />
        </div>

        <div className="flex gap-2">
          <button onClick={onFechar} disabled={enviando} className="btn-secondary flex-1">Cancelar</button>
          <button onClick={confirmar} disabled={enviando || !escolhido} className="btn-primary flex-1">
            {enviando ? <Loader2 size={15} className="animate-spin" /> : null}
            {escolhido ? `Indicar ${escolhido.name.split(" ")[0]}` : "Escolha um músico"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
