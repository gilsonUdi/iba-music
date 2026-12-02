"use client";

import { useState } from "react";
import { eachDayOfInterval, endOfMonth, format, getDay, parseISO, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarPlus, Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import Sheet from "@/components/ui/Sheet";
import { createEscala } from "@/lib/firestore";
import { mensagemErro } from "@/lib/errors";
import { CULTO_LABELS, type Equipe, type Escala, type TipoCulto } from "@/lib/types";

interface Linha { data: string; tipoCulto: TipoCulto; equipeId: string }

/**
 * Planejamento rápido: várias datas de uma vez, cada uma com o tipo de culto e a equipe.
 * Todas são salvas como "em elaboração" (sem músicos e sem músicas ainda).
 */
export default function PlanejarDatas({
  equipes, escalasExistentes, igrejaId, uid, onFechar, onSalvo,
}: {
  equipes: Equipe[];
  escalasExistentes: Escala[];
  igrejaId?: string;
  uid: string;
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const [linhas, setLinhas] = useState<Linha[]>([{ data: "", tipoCulto: "domingo", equipeId: "" }]);
  const [mes, setMes] = useState(format(new Date(), "yyyy-MM"));
  const [salvando, setSalvando] = useState(false);

  // Pode haver várias escalas no mesmo dia; só não a mesma equipe duas vezes
  const chave = (data: string, equipeId: string) => `${data}|${equipeId}`;
  const ocupadas = new Set(escalasExistentes.filter(e => e.equipeId).map(e => chave(e.data.slice(0, 10), e.equipeId!)));
  const ocupada = (l: Linha) => !!l.data && !!l.equipeId && ocupadas.has(chave(l.data, l.equipeId));

  function adicionarDiasDaSemana(diaSemana: number, tipo: TipoCulto) {
    const inicio = startOfMonth(parseISO(`${mes}-01`));
    const novas = eachDayOfInterval({ start: inicio, end: endOfMonth(inicio) })
      .filter(d => getDay(d) === diaSemana)
      .map(d => format(d, "yyyy-MM-dd"));
    setLinhas(ls => {
      const ja = new Set(ls.map(l => l.data));
      const base = ls.filter(l => l.data); // descarta linhas vazias
      const extras = novas.filter(d => !ja.has(d)).map(d => ({ data: d, tipoCulto: tipo, equipeId: "" }));
      return [...base, ...extras].sort((a, b) => a.data.localeCompare(b.data));
    });
  }

  function alterar(i: number, m: Partial<Linha>) {
    setLinhas(ls => ls.map((l, j) => (j === i ? { ...l, ...m } : l)));
  }

  async function salvar() {
    const validas = linhas.filter(l => l.data);
    if (!validas.length) { toast.error("Informe ao menos uma data"); return; }
    const igual = (a: Linha, b: Linha) => a.data === b.data && !!a.equipeId && a.equipeId === b.equipeId;
    const conflitos = validas.filter(ocupada);
    const repetidas = validas.filter((l, i) => validas.findIndex(x => igual(x, l)) !== i);
    const criar = validas.filter(l => !ocupada(l)).filter((l, i, arr) => arr.findIndex(x => igual(x, l)) === i || !l.equipeId);
    if (!criar.length) { toast.error("Essas equipes já têm escala nessas datas."); return; }
    setSalvando(true);
    try {
      for (const l of criar) {
        const eq = equipes.find(e => e.id === l.equipeId);
        await createEscala({
          data: l.data, tipoCulto: l.tipoCulto,
          equipeId: l.equipeId || undefined, equipeName: eq?.name,
          membros: [], setlistItens: [], setlist: [], paletaCores: [],
          status: "elaboracao", igrejaId, createdBy: uid,
        });
      }
      toast.success(`${criar.length} escala(s) criada(s) em elaboração`);
      if (conflitos.length || repetidas.length) {
        toast.info(`Ignoradas (equipe já escalada na data ou repetida): ${[...conflitos, ...repetidas].map(l => format(parseISO(l.data), "dd/MM")).join(", ")}`);
      }
      onSalvo();
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao criar as escalas"));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Sheet aberto onFechar={onFechar} className="sm:max-w-xl">
      <div className="p-6 space-y-4">
        <div>
          <h2 className="font-bold text-gray-900 text-lg flex items-center gap-2"><CalendarPlus size={20} className="text-primary-500" /> Planejar datas</h2>
          <p className="text-sm text-gray-500">Defina as datas e a equipe de cada uma. Todas ficam <strong>em elaboração</strong>; músicos e músicas você completa depois.</p>
        </div>

        {/* Atalhos do mês */}
        <div className="rounded-2xl bg-white/[0.04] p-3 space-y-2">
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500 shrink-0">Mês</label>
            <input type="month" value={mes} onChange={e => e.target.value && setMes(e.target.value)} className="input py-2 w-auto" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => adicionarDiasDaSemana(0, "domingo")} className="btn-secondary text-xs py-2">
              + Domingos de {format(parseISO(`${mes}-01`), "MMMM", { locale: ptBR })}
            </button>
            <button type="button" onClick={() => adicionarDiasDaSemana(3, "quarta")} className="btn-secondary text-xs py-2">
              + Quartas de {format(parseISO(`${mes}-01`), "MMMM", { locale: ptBR })}
            </button>
          </div>
        </div>

        {/* Linhas */}
        <div className="space-y-2">
          {linhas.map((l, i) => {
            const jaTem = ocupada(l);
            return (
              <div key={i} className="rounded-2xl border border-white/10 p-2.5 space-y-2">
                <div className="flex gap-2 items-center">
                  <input type="date" value={l.data} onChange={e => alterar(i, { data: e.target.value })} className="input py-2 flex-1" aria-label="Data" />
                  {l.data && (
                    <span className="text-xs text-gray-400 capitalize shrink-0 hidden min-[400px]:inline">
                      {format(parseISO(l.data), "EEE", { locale: ptBR })}
                    </span>
                  )}
                  <button type="button" onClick={() => setLinhas(ls => ls.filter((_, j) => j !== i))} className="p-2 text-gray-400 hover:text-red-500 shrink-0" aria-label="Remover data">
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select value={l.tipoCulto} onChange={e => alterar(i, { tipoCulto: e.target.value as TipoCulto })} className="input py-2" aria-label="Tipo de culto">
                    {Object.entries(CULTO_LABELS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                  <select value={l.equipeId} onChange={e => alterar(i, { equipeId: e.target.value })} className="input py-2" aria-label="Equipe">
                    <option value="">Equipe a definir</option>
                    {equipes.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                </div>
                {jaTem && <p className="text-[11px] text-amber-600">Esta equipe já tem escala nesta data — será ignorada.</p>}
              </div>
            );
          })}
          <button type="button" onClick={() => setLinhas(ls => [...ls, { data: "", tipoCulto: "domingo", equipeId: "" }])}
            className="text-sm text-primary-600 hover:text-primary-700 flex items-center gap-1">
            <Plus size={14} /> Adicionar data
          </button>
        </div>

        <div className="flex gap-3 pt-1">
          <button onClick={onFechar} className="btn-secondary flex-1">Cancelar</button>
          <button onClick={salvar} disabled={salvando} className="btn-primary flex-1">
            {salvando ? <><Loader2 size={15} className="animate-spin" /> Salvando…</> : `Salvar ${linhas.filter(l => l.data).length || ""} em elaboração`}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
