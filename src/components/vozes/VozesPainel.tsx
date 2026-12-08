"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import clsx from "clsx";
import { Mic2, Pencil, Plus, Trash2, Mic, Loader2, Users } from "lucide-react";
import { getVoz, salvarVoz, getAudiosVoz, salvarAudioVoz, excluirAudioVoz } from "@/lib/firestore";
import { mensagemErro } from "@/lib/errors";
import { analisarLinha } from "@/lib/cifra";
import { PARTES_PADRAO, type AppUser, type AudioVoz, type Equipe, type ParteVoz, type Voz } from "@/lib/types";
import { COR_SECAO } from "@/components/cifra/CifraVisual";
import { Esqueleto } from "@/components/ui/Esqueleto";
import GravadorAudio, { type AudioGravado } from "./GravadorAudio";

const SECOES_SUGERIDAS = ["Verso", "Pré-refrão", "Refrão", "Ponte", "Coro", "Final"];

/** Divisão das vozes no formato do mapa: "R: 1ª Ana · 2ª Paula". */
export function DivisaoVisual({ texto, tamanho = 15 }: { texto: string; tamanho?: number }) {
  const linhas = useMemo(() => texto.replace(/\r\n/g, "\n").split("\n"), [texto]);
  return (
    <div className="space-y-1 leading-relaxed text-gray-800" style={{ fontSize: tamanho }}>
      {linhas.map((l, i) => {
        const a = analisarLinha(l);
        if (a.tipo === "vazia") return <div key={i} className="h-2" />;
        if (a.tipo === "secao") {
          return (
            <div key={i} className="flex items-start gap-2">
              <span className={clsx("shrink-0 rounded-md px-1.5 py-0.5 text-[0.8em] font-bold", COR_SECAO[a.secao ?? "outro"])}>{a.rotulo}</span>
              <span className="whitespace-pre-wrap">{a.resto}</span>
            </div>
          );
        }
        return <div key={i} className="whitespace-pre-wrap">{l}</div>;
      })}
    </div>
  );
}

/** Vozes da música por equipe: quem canta cada voz, divisão por seção e áudios de até 30 s. */
export default function VozesPainel({
  musicaId, equipes, user, equipeInicial, compacto,
}: {
  musicaId: string;
  equipes: Equipe[];          // equipes que o usuário pode ver
  user: AppUser;
  equipeInicial?: string;
  compacto?: boolean;         // estante: sem edição da divisão, só ouvir e gravar
}) {
  const isDiretor = user.roles.some(r => ["super_admin", "pastor", "diretor_musical"].includes(r));
  const [equipeId, setEquipeId] = useState(equipeInicial && equipes.some(e => e.id === equipeInicial) ? equipeInicial : equipes[0]?.id ?? "");
  const [voz, setVoz] = useState<Voz | null>(null);
  const [audios, setAudios] = useState<AudioVoz[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [editando, setEditando] = useState(false);
  const [partes, setPartes] = useState<ParteVoz[]>(PARTES_PADRAO);
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [gravandoParte, setGravandoParte] = useState<string | null>(null);
  const [secao, setSecao] = useState("");
  const [salvandoAudio, setSalvandoAudio] = useState(false);

  const equipe = equipes.find(e => e.id === equipeId);
  const lider = !!equipe && equipe.liderId === user.uid;
  const podeEditar = !!equipe && (isDiretor || lider || equipe.membros?.includes(user.uid));
  const podeApagarTodos = isDiretor || lider;

  useEffect(() => {
    if (!equipeId) { setCarregando(false); return; }
    let vivo = true;
    setCarregando(true);
    setEditando(false);
    setGravandoParte(null);
    Promise.all([getVoz(musicaId, equipeId), getAudiosVoz(musicaId, equipeId, user.igrejaId)])
      .then(([v, a]) => { if (!vivo) return; setVoz(v); setAudios(a); })
      .catch(e => toast.error(mensagemErro(e, "Erro ao carregar as vozes")))
      .finally(() => vivo && setCarregando(false));
    return () => { vivo = false; };
  }, [musicaId, equipeId, user.igrejaId]);

  // Partes exibidas: as cadastradas + qualquer voz que já tenha áudio
  const partesExibidas = useMemo((): ParteVoz[] => {
    const base = voz?.partes?.length ? voz.partes : PARTES_PADRAO;
    const extras = audios.map(a => a.parte).filter(p => !base.some(b => b.nome === p));
    return [...base, ...Array.from(new Set(extras)).map(nome => ({ nome }))];
  }, [voz, audios]);

  function abrirEdicao() {
    setPartes(voz?.partes?.length ? voz.partes.map(p => ({ ...p })) : PARTES_PADRAO.map(p => ({ ...p })));
    setTexto(voz?.texto ?? "");
    setEditando(true);
  }

  async function salvar() {
    if (!equipe) return;
    // o Firestore não aceita campos undefined dentro da lista
    const limpas: ParteVoz[] = partes
      .map(p => (p.cantores?.trim() ? { nome: p.nome.trim(), cantores: p.cantores.trim() } : { nome: p.nome.trim() }))
      .filter(p => p.nome);
    if (!limpas.length) { toast.error("Informe ao menos uma voz"); return; }
    setSalvando(true);
    try {
      const dados = { musicaId, equipeId: equipe.id, equipeName: equipe.name, igrejaId: equipe.igrejaId ?? user.igrejaId, partes: limpas, texto: texto.trim() };
      await salvarVoz(dados, { uid: user.uid, name: user.name });
      setVoz({ ...dados, id: `${musicaId}__${equipe.id}`, updatedAt: new Date(), updatedBy: user.uid, updatedByName: user.name });
      setEditando(false);
      toast.success("Vozes salvas!");
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao salvar as vozes"));
    } finally {
      setSalvando(false);
    }
  }

  async function salvarAudio(parte: string, g: AudioGravado) {
    if (!equipe) return;
    setSalvandoAudio(true);
    try {
      const dados = {
        musicaId, equipeId: equipe.id, igrejaId: equipe.igrejaId ?? user.igrejaId,
        parte, secao: secao.trim() || undefined, audio: g.audio, mime: g.mime, duracaoSeg: g.duracaoSeg,
        createdBy: user.uid, createdByName: user.name,
      };
      const ref = await salvarAudioVoz(dados);
      setAudios(a => [...a, { ...dados, id: ref.id, vozId: `${musicaId}__${equipe.id}`, createdAt: new Date() }]);
      setGravandoParte(null);
      setSecao("");
      toast.success("Áudio salvo!");
    } catch (e) {
      // erros do envio já vêm com mensagem em português; falha de rede vira TypeError
      const err = e as Error & { code?: string };
      toast.error(err?.code ? mensagemErro(e, "Erro ao salvar o áudio")
        : err instanceof TypeError ? "Sem conexão. Verifique sua internet e tente novamente."
        : err?.message || "Erro ao salvar o áudio");
    } finally {
      setSalvandoAudio(false);
    }
  }

  async function apagarAudio(a: AudioVoz) {
    if (!confirm(`Apagar o áudio da ${a.parte}${a.secao ? ` (${a.secao})` : ""}?`)) return;
    try {
      await excluirAudioVoz(a.id);
      setAudios(lista => lista.filter(x => x.id !== a.id));
      toast.success("Áudio apagado");
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao apagar o áudio"));
    }
  }

  if (equipes.length === 0) {
    return <p className={clsx("text-sm text-gray-500", !compacto && "p-4")}>Você ainda não faz parte de nenhuma equipe. As vozes são organizadas por equipe.</p>;
  }

  return (
    <div className={clsx("space-y-4", !compacto && "p-4")}>
      {equipes.length > 1 && (
        <div className="flex gap-2 flex-wrap">
          {equipes.map(e => (
            <button key={e.id} onClick={() => setEquipeId(e.id)}
              className={clsx("px-3 py-1.5 rounded-xl text-xs font-medium transition-all",
                equipeId === e.id ? "bg-primary-500 text-white" : "bg-white/5 text-gray-600 hover:bg-white/10")}>
              {e.name}
            </button>
          ))}
        </div>
      )}

      {carregando ? (
        <div className="space-y-2"><Esqueleto className="h-8 w-48" /><Esqueleto className="h-32 w-full" /></div>
      ) : editando ? (
        /* ── Edição da divisão ── */
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-gray-800">Vozes e quem canta</p>
            {partes.map((p, i) => (
              <div key={i} className="flex gap-2">
                <input value={p.nome} onChange={e => setPartes(ps => ps.map((x, j) => j === i ? { ...x, nome: e.target.value } : x))}
                  placeholder="1ª voz" className="input w-28 sm:w-36 shrink-0" />
                <input value={p.cantores ?? ""} onChange={e => setPartes(ps => ps.map((x, j) => j === i ? { ...x, cantores: e.target.value } : x))}
                  placeholder="Quem canta (ex.: Ana, Paula)" className="input flex-1 min-w-0" />
                <button onClick={() => setPartes(ps => ps.filter((_, j) => j !== i))} className="p-2 rounded-lg text-gray-400 hover:text-red-500" aria-label="Remover voz"><Trash2 size={15} /></button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setPartes(ps => [...ps, { nome: `${ps.length + 1}ª voz` }])} className="btn-secondary text-xs py-1.5"><Plus size={13} /> Voz</button>
              <button onClick={() => setPartes([{ nome: "Soprano" }, { nome: "Contralto" }, { nome: "Tenor" }])} className="btn-secondary text-xs py-1.5">Soprano / Contralto / Tenor</button>
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-gray-800">Divisão por seção</p>
            <p className="text-xs text-gray-500">Uma linha por seção, como no mapa. Ex.: <code>R: 1ª Ana · 2ª Paula · 3ª João</code> ou <code>P: todos em uníssono</code></p>
            <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={8} className="input font-mono text-sm w-full"
              placeholder={"V1: só 1ª voz\nR: 1ª Ana · 2ª Paula · 3ª João\nP: abre em 3 vozes na 2ª vez"} />
            {texto.trim() && (
              <div className="rounded-xl bg-black/10 border border-white/5 p-3"><DivisaoVisual texto={texto} /></div>
            )}
          </div>
          <div className="flex gap-2">
            <button onClick={salvar} disabled={salvando} className="btn-primary text-sm">{salvando && <Loader2 size={14} className="animate-spin" />} Salvar</button>
            <button onClick={() => setEditando(false)} disabled={salvando} className="btn-secondary text-sm">Cancelar</button>
          </div>
        </div>
      ) : (
        <>
          {/* ── Visualização ── */}
          {(voz?.texto || voz?.partes?.some(p => p.cantores)) ? (
            <div className="space-y-3">
              {voz?.partes?.some(p => p.cantores) && (
                <div className="flex flex-wrap gap-2">
                  {voz.partes.map(p => (
                    <span key={p.nome} className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-2.5 py-1.5 text-xs">
                      <span className="font-bold text-primary-600">{p.nome}</span>
                      {p.cantores && <span className="text-gray-700">{p.cantores}</span>}
                    </span>
                  ))}
                </div>
              )}
              {voz?.texto && (
                <div className="rounded-2xl bg-black/10 border border-white/5 p-4"><DivisaoVisual texto={voz.texto} tamanho={compacto ? 17 : 15} /></div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-4">
              <div className="w-10 h-10 bg-primary-50 rounded-xl flex items-center justify-center shrink-0"><Mic2 size={20} className="text-primary-500" /></div>
              <p className="text-sm text-gray-600 flex-1">{equipe ? `A equipe ${equipe.name} ainda não definiu as vozes desta música.` : "Sem divisão de vozes."}</p>
            </div>
          )}

          {podeEditar && !compacto && (
            <button onClick={abrirEdicao} className="btn-secondary text-sm py-2"><Pencil size={14} /> {voz ? "Editar vozes" : "Definir vozes"}</button>
          )}

          {/* ── Áudios por voz ── */}
          <div className="space-y-3 pt-1">
            <p className="text-sm font-semibold text-gray-800 flex items-center gap-1.5"><Mic size={14} /> Áudios de referência</p>
            {partesExibidas.map(p => {
              const daParte = audios.filter(a => a.parte === p.nome);
              if (!daParte.length && !podeEditar) return null;
              return (
                <div key={p.nome} className="rounded-xl border border-white/5 bg-white/[0.03] p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-primary-600">{p.nome}</span>
                    {p.cantores && <span className="text-xs text-gray-500 flex items-center gap-1 min-w-0 truncate"><Users size={11} /> {p.cantores}</span>}
                    {podeEditar && gravandoParte !== p.nome && (
                      <button onClick={() => { setGravandoParte(p.nome); setSecao(""); }} className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:bg-white/10 rounded-lg px-2 py-1">
                        <Mic size={12} /> Gravar
                      </button>
                    )}
                  </div>
                  {daParte.map(a => (
                    <div key={a.id} className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-gray-500">
                        {a.secao && <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-medium text-gray-700">{a.secao}</span>}
                        <span className="truncate">{a.createdByName} · {a.duracaoSeg}s</span>
                        {(a.createdBy === user.uid || podeApagarTodos) && (
                          <button onClick={() => apagarAudio(a)} className="ml-auto p-1 rounded text-gray-400 hover:text-red-500" aria-label="Apagar áudio"><Trash2 size={13} /></button>
                        )}
                      </div>
                      <audio src={a.audio} controls preload="none" className="w-full h-10" />
                    </div>
                  ))}
                  {!daParte.length && gravandoParte !== p.nome && <p className="text-xs text-gray-400">Nenhum áudio ainda.</p>}
                  {gravandoParte === p.nome && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {SECOES_SUGERIDAS.map(s => (
                          <button key={s} onClick={() => setSecao(x => x === s ? "" : s)}
                            className={clsx("px-2 py-1 rounded-lg text-[11px] font-medium", secao === s ? "bg-primary-500 text-white" : "bg-white/5 text-gray-600")}>
                            {s}
                          </button>
                        ))}
                        <input value={secao} onChange={e => setSecao(e.target.value)} placeholder="Trecho (opcional)" className="input text-xs py-1 w-36" />
                      </div>
                      <GravadorAudio salvando={salvandoAudio} onSalvar={g => salvarAudio(p.nome, g)} onCancelar={() => setGravandoParte(null)} />
                    </div>
                  )}
                </div>
              );
            })}
            {!audios.length && !podeEditar && <p className="text-xs text-gray-400">Nenhum áudio gravado para esta música.</p>}
          </div>

          {voz?.updatedByName && <p className="text-[11px] text-gray-400">Atualizado por {voz.updatedByName}</p>}
        </>
      )}
    </div>
  );
}
