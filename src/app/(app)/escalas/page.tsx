"use client";

import { useEffect, useState } from "react";
import { corVisivel } from "@/lib/cores";
import { EsqueletoLista } from "@/components/ui/Esqueleto";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { getEscalas, createEscala, updateEscala, deleteEscala, getEquipes, getMusicas, confirmarPresenca, publicarEscala, getConfigRepertorio, getAllUsers, assumirApoioNaEscala, definirEquipesDoMusico } from "@/lib/firestore";
import { usoDasMusicas } from "@/lib/estatisticas";
import CalendarioEscalas from "@/components/escalas/CalendarioEscalas";
import PlanejarDatas from "@/components/escalas/PlanejarDatas";
import IndicarSubstituto from "@/components/escalas/IndicarSubstituto";
import { tituloEscala } from "@/lib/exportar";
import PaletaPicker, { PaletaResumo, nomeCor } from "@/components/escalas/PaletaPicker";
import SetlistEditor from "@/components/escalas/SetlistEditor";
import EscalaAcoes, { AvisarWhatsapp } from "@/components/escalas/EscalaAcoes";
import { resolverSetlist } from "@/lib/exportar";
import { mensagemErro } from "@/lib/errors";
import {
  CULTO_LABELS, INSTRUMENTO_LABELS, itensDoSetlist, escalaPublicada, escalasVisiveis,
  type Escala, type EscalaMembro, type AppUser, type TipoCulto, type Musica, type Equipe, type Instrumento, type SetlistItem,
} from "@/lib/types";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import Sheet from "@/components/ui/Sheet";
import {
  Calendar, Plus, X, Trash2, CheckCircle2, XCircle, Clock, Pencil,
  ChevronDown, ChevronUp, Music2, ListMusic, Users2, ChevronRight, Shirt, ExternalLink, PenLine,
  CalendarDays, List as ListIcon, CalendarPlus, Send, Hammer, Save, Headphones, Megaphone, LogOut as Sair,
} from "lucide-react";

import clsx from "clsx";

// ── Página principal ───────────────────────────────────────────────────────────
export default function EscalasPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [escalas, setEscalas] = useState<Escala[]>([]);
  const [equipes, setEquipes] = useState<Equipe[]>([]);
  const [todasMusicas, setTodasMusicas] = useState<Musica[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editando, setEditando] = useState<Escala | null>(null); // null = nova escala
  const [planejando, setPlanejando] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visao, setVisao] = useState<"lista" | "calendario">("lista");
  const [substituirEm, setSubstituirEm] = useState<Escala | null>(null); // escala em que vou indicar substituto
  const [filtroAno, setFiltroAno] = useState<number | null>(null);
  const [filtroMes, setFiltroMes] = useState<number | null>(null);     // 0–11
  const [mesCal, setMesCal] = useState(new Date());
  const [publicando, setPublicando] = useState<string | null>(null);
  const [diasRepeticao, setDiasRepeticao] = useState(30);

  // Form
  const [data, setData] = useState("");
  const [tipoCulto, setTipoCulto] = useState<TipoCulto>("domingo");
  const [equipeId, setEquipeId] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [tecnicoSom, setTecnicoSom] = useState("");
  const [comunicacao, setComunicacao] = useState("");
  const [outrasEquipes, setOutrasEquipes] = useState(false);   // mostrar músicos de outras equipes
  const [incluirNaEquipe, setIncluirNaEquipe] = useState(true); // quem vem de fora entra na equipe ao salvar
  const [apoioUsers, setApoioUsers] = useState<AppUser[]>([]);
  const [assumindo, setAssumindo] = useState<string | null>(null);
  const [selectedMusicos, setSelectedMusicos] = useState<AppUser[]>([]);
  const [selectedSetlist, setSelectedSetlist] = useState<SetlistItem[]>([]);
  const [selectedPaleta, setSelectedPaleta] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Edição de paleta de cores de escala existente
  const [editingPaletaId, setEditingPaletaId] = useState<string | null>(null);
  const [editPaleta, setEditPaleta] = useState<string[]>([]);
  const [savingPaleta, setSavingPaleta] = useState(false);

  // Edição de setlist de escala existente
  const [editingSetlistId, setEditingSetlistId] = useState<string | null>(null);
  const [editSetlist, setEditSetlist] = useState<SetlistItem[]>([]);
  const [editInstrucoes, setEditInstrucoes] = useState("");
  const [savingSetlist, setSavingSetlist] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [esc, eq, musicas, cfg] = await Promise.all([getEscalas(user?.igrejaId), getEquipes(user?.igrejaId), getMusicas(user?.igrejaId), getConfigRepertorio()]);
      setDiasRepeticao(cfg.diasRepeticao);
      setEscalas(esc);
      setEquipes(eq.filter(e => e.ativo));
      setTodasMusicas(musicas.filter(m => m.ativo !== false));
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao carregar as escalas"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // ?abrir=<id> (vindo da página da equipe) já expande a escala
    const abrir = new URLSearchParams(window.location.search).get("abrir");
    if (abrir) setExpandedId(abrir);
    try { const v = localStorage.getItem("escalas-visao"); if (v === "lista" || v === "calendario") setVisao(v); } catch { /* sem storage */ }
  }, []);

  function mudarVisao(v: "lista" | "calendario") {
    setVisao(v);
    try { localStorage.setItem("escalas-visao", v); } catch { /* sem storage */ }
  }

  /** Abre a escala na lista (vindo do calendário) e rola até ela. */
  function abrirNaLista(e: Escala) {
    mudarVisao("lista");
    setExpandedId(e.id);
    setTimeout(() => document.getElementById(`escala-${e.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }

  function openNew(dataInicial = "") {
    setEditando(null);
    setData(dataInicial);
    setTipoCulto("domingo");
    setEquipeId("");
    setObservacoes("");
    setTecnicoSom("");
    setComunicacao("");
    setOutrasEquipes(false);
    setIncluirNaEquipe(true);
    setSelectedMusicos([]);
    setSelectedSetlist([]);
    setSelectedPaleta([]);
    setShowModal(true);
  }

  function openEdit(escala: Escala) {
    setEditando(escala);
    setData(escala.data.slice(0, 10));
    setTipoCulto(escala.tipoCulto);
    setEquipeId(escala.equipeId ?? "");
    setObservacoes(escala.observacoes ?? "");
    setTecnicoSom(escala.tecnicoSom ?? "");
    setComunicacao(escala.comunicacao ?? "");
    // músicos já escalados (mesmo que não estejam mais na lista de músicos ativos)
    setSelectedMusicos(escala.membros.map(m => todosUsers.find(u => u.uid === m.uid)
      ?? ({ uid: m.uid, name: m.name, instrumento: m.instrumento, roles: ["musico"], email: "", ativo: true, createdAt: new Date() } as AppUser)));
    setSelectedSetlist(itensDoSetlist(escala).map(i => {
      const m = i.musicaId ? todasMusicas.find(x => x.id === i.musicaId) : undefined;
      return { ...i, titulo: i.titulo || m?.titulo || "", artista: i.artista || m?.artista };
    }));
    setSelectedPaleta(escala.paletaCores ?? []);
    setShowModal(true);
  }

  // Ao selecionar equipe: auto-preenche os músicos
  function handleEquipeChange(id: string) {
    setEquipeId(id);
    if (!id) { setSelectedMusicos([]); return; }
    const equipe = equipes.find(e => e.id === id);
    if (!equipe) return;
    // Monta lista de AppUser a partir dos UIDs da equipe
    // Vamos guardar como objetos simplificados vindos dos membros
    setSelectedMusicos([]); // será preenchido abaixo via equipe.membros
    // Busca os usuários reais — já temos getAllUsers no load, mas equipe.membros são só UIDs
    // Vamos reutilizar os dados que chegam das equipes (só temos uid na equipe)
    // A solução mais limpa: buscamos de um getEquipeMembros ou do equipe.membros
    // Como membros é string[], precisamos recuperar via getAllUsers que já chamamos
    // Mas aqui não temos todos os users, só musicos. Vamos adicionar getAllUsers no load.
    _preencherMusicosEquipe(equipe);
  }

  function _preencherMusicosEquipe(equipe: Equipe) {
    const daEquipe = todosUsers.filter(u => equipe.membros.includes(u.uid));
    const ocupados = ocupadosNoDia(data);
    const livres = daEquipe.filter(u => !ocupados.has(u.uid));
    const deFora = daEquipe.filter(u => ocupados.has(u.uid));
    setSelectedMusicos(livres);
    if (deFora.length) {
      toast.info(`Já escalados em outra escala neste dia (não marcados): ${deFora.map(u => u.name.split(" ")[0]).join(", ")}`);
    }
  }

  /** Músicos já escalados em OUTRA escala na mesma data → onde estão. */
  function ocupadosNoDia(dia: string): Map<string, string> {
    const mapa = new Map<string, string>();
    if (!dia) return mapa;
    for (const e of escalas) {
      if (e.id === editando?.id || e.data.slice(0, 10) !== dia) continue;
      const onde = `${e.equipeName ?? "Sem equipe"} · ${CULTO_LABELS[e.tipoCulto] ?? e.tipoCulto}`;
      for (const m of e.membros) if (!mapa.has(m.uid)) mapa.set(m.uid, onde);
    }
    return mapa;
  }

  // Todos os usuários (músicos) — carregado junto com equipes
  const [todosUsers, setTodosUsers] = useState<AppUser[]>([]);

  useEffect(() => {
    // Carrega apenas músicos para a lista
    import("@/lib/firestore").then(({ getAllMusicos }) => {
      getAllMusicos(user?.igrejaId).then(setTodosUsers);
    });
    // Contas de técnico de som e comunicação (sugestões no formulário)
    if (user?.roles?.some(r => ["super_admin", "pastor", "diretor_musical", "lider_equipe"].includes(r))) {
      getAllUsers(user?.igrejaId).then(us => setApoioUsers(us.filter(u => u.ativo !== false && u.roles.some(r => r === "tecnico_som" || r === "comunicacao")))).catch(() => {});
    }
  }, []);

  /** O que falta para publicar (vazio = pode publicar). */
  function pendenciasParaPublicar(membros: number, musicas: number): string[] {
    const faltas: string[] = [];
    if (!membros) faltas.push("os músicos");
    if (!musicas) faltas.push("as músicas do setlist");
    return faltas;
  }

  /**
   * Salva a escala do formulário.
   * publicar=false → fica (ou continua) em elaboração; publicar=true → valida e publica.
   */
  async function handleSalvar(publicar: boolean) {
    if (!data) { toast.error("Selecione a data do culto"); return; }
    // Pode haver várias escalas no mesmo dia (ex.: Louvor Principal e Louvor Kids), mas não a mesma equipe duas vezes
    const mesmaEquipe = equipeId && escalas.find(e => e.id !== editando?.id && e.data.slice(0, 10) === data && e.equipeId === equipeId);
    if (mesmaEquipe) {
      toast.error(`A equipe ${mesmaEquipe.equipeName ?? ""} já tem escala em ${format(parseISO(data), "dd/MM/yyyy")}.`);
      return;
    }
    // Um músico não pode estar em duas escalas no mesmo dia
    const ocupados = ocupadosNoDia(data);
    const emConflito = selectedMusicos.filter(m => ocupados.has(m.uid));
    if (emConflito.length) {
      toast.error(`Já escalados em outra escala neste dia: ${emConflito.map(m => `${m.name} (${ocupados.get(m.uid)})`).join("; ")}. Desmarque para continuar.`);
      return;
    }
    const jaPublicada = !!editando && escalaPublicada(editando);
    if (publicar || jaPublicada) {
      const faltas = pendenciasParaPublicar(selectedMusicos.length, selectedSetlist.length);
      if (faltas.length) {
        toast.error(`Para publicar, defina ${faltas.join(" e ")}. Ou salve em elaboração.`);
        return;
      }
    }
    setSaving(true);
    try {
      const equipe = equipes.find(e => e.id === equipeId);
      // Mantém a confirmação de quem continua escalado
      const membros: EscalaMembro[] = selectedMusicos.map(m => {
        const antes = editando?.membros.find(x => x.uid === m.uid);
        return {
          uid: m.uid,
          name: m.name,
          instrumento: (antes?.instrumento ?? m.instrumentoPrincipal ?? m.instrumento ?? "outro") as Instrumento,
          confirmado: antes?.confirmado ?? null,
        };
      });
      const dados = {
        data,
        tipoCulto,
        equipeId: equipeId || undefined,
        equipeName: equipe?.name,
        membros,
        observacoes,
        tecnicoSom: tecnicoSom.trim(),
        tecnicoSomUid: uidApoio(tecnicoSom, "tecnico_som", editando?.tecnicoSom, editando?.tecnicoSomUid),
        comunicacao: comunicacao.trim(),
        comunicacaoUid: uidApoio(comunicacao, "comunicacao", editando?.comunicacao, editando?.comunicacaoUid),
        setlistItens: selectedSetlist,
        setlist: selectedSetlist.map(i => i.musicaId).filter((x): x is string => !!x),
        paletaCores: selectedPaleta,
      };
      let id = editando?.id;
      if (editando) {
        await updateEscala(editando.id, { ...dados, equipeId: equipeId || "", equipeName: equipe?.name ?? "" });
      } else {
        const ref = await createEscala({
          ...dados, status: "elaboracao", igrejaId: user?.igrejaId, createdBy: user!.uid,
        });
        id = ref.id;
      }
      if (publicar && !jaPublicada && id) {
        const escala = { ...(editando ?? {}), ...dados, id, igrejaId: editando?.igrejaId ?? user?.igrejaId } as Escala;
        const avisados = await publicarEscala(escala, user!.uid, tituloEscala(escala));
        toast.success(`Escala publicada! ${avisados} músico(s) avisado(s) no app.`);
      } else {
        toast.success(jaPublicada ? "Escala atualizada!" : "Escala salva em elaboração");
      }
      // Quem veio de outra equipe passa a fazer parte também desta equipe
      if (incluirNaEquipe && equipeId && deFora.length) {
        await Promise.all(deFora.map(m => definirEquipesDoMusico(m.uid, [equipeId], [])))
          .then(() => toast.success(`${deFora.length} músico(s) incluído(s) na equipe ${equipes.find(e => e.id === equipeId)?.name ?? ""}`))
          .catch(e => toast.error(mensagemErro(e, "Escala salva, mas não foi possível incluir na equipe")));
      }
      setShowModal(false);
      await load();
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao salvar a escala"));
    } finally {
      setSaving(false);
    }
  }

  /** Publica direto pela lista (sem abrir o formulário). */
  async function handlePublicar(escala: Escala) {
    const faltas = pendenciasParaPublicar(escala.membros.length, itensDoSetlist(escala).length);
    if (faltas.length) { toast.error(`Para publicar, defina ${faltas.join(" e ")}.`); return; }
    if (!confirm(`Publicar a escala de ${tituloEscala(escala)}? Os ${escala.membros.length} músicos serão avisados no app.`)) return;
    setPublicando(escala.id);
    try {
      const avisados = await publicarEscala(escala, user!.uid, tituloEscala(escala));
      toast.success(`Escala publicada! ${avisados} músico(s) avisado(s) no app.`);
      await load();
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao publicar a escala"));
    } finally {
      setPublicando(null);
    }
  }

  async function handleConfirmar(escalaId: string, uid: string, confirmado: boolean) {
    try {
      await confirmarPresenca(escalaId, uid, confirmado);
      toast.success(confirmado ? "Presença confirmada!" : "Ausência registrada");
      await load();
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao registrar sua resposta"));
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Excluir esta escala?")) return;
    try {
      await deleteEscala(id);
      toast.success("Escala excluída");
      await load();
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao excluir a escala"));
    }
  }

  function openEditPaleta(escala: Escala) {
    setEditingPaletaId(escala.id);
    setEditPaleta(escala.paletaCores ?? []);
  }

  async function savePaleta() {
    if (!editingPaletaId) return;
    setSavingPaleta(true);
    try {
      await updateEscala(editingPaletaId, { paletaCores: editPaleta });
      toast.success("Paleta de cores atualizada!");
      setEditingPaletaId(null);
      await load();
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao salvar a paleta"));
    } finally {
      setSavingPaleta(false);
    }
  }

  function openEditSetlist(escala: Escala) {
    setEditingSetlistId(escala.id);
    setEditSetlist(itensDoSetlist(escala).map(i => {
      const m = i.musicaId ? todasMusicas.find(x => x.id === i.musicaId) : undefined;
      return { ...i, titulo: i.titulo || m?.titulo || "", artista: i.artista || m?.artista };
    }));
    setEditInstrucoes(escala.observacoes ?? "");
  }

  async function saveSetlist() {
    if (!editingSetlistId) return;
    setSavingSetlist(true);
    try {
      await updateEscala(editingSetlistId, {
        setlistItens: editSetlist,
        setlist: editSetlist.map(i => i.musicaId).filter((x): x is string => !!x),
        observacoes: editInstrucoes,
      });
      toast.success("Setlist atualizado!");
      setEditingSetlistId(null);
      await load();
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao salvar o setlist"));
    } finally {
      setSavingSetlist(false);
    }
  }

  function toggleMusico(u: AppUser) {
    const jaSelecionado = selectedMusicos.some(m => m.uid === u.uid);
    const onde = ocupadosNoDia(data).get(u.uid);
    if (!jaSelecionado && onde) {
      toast.error(`${u.name.split(" ")[0]} já está escalado(a) neste dia: ${onde}`);
      return;
    }
    setSelectedMusicos(prev =>
      prev.some(m => m.uid === u.uid)
        ? prev.filter(m => m.uid !== u.uid)
        : [...prev, u]
    );
  }

  /** Ministro do culto = líder da equipe escalada. */
  function ministroDe(eqId?: string) {
    const eq = equipes.find(e => e.id === eqId);
    return eq?.liderId ? { uid: eq.liderId, nome: eq.liderName || "Líder" } : undefined;
  }

  /** Uso das músicas nas outras escalas (sem contar a que está sendo editada). */
  function usoOutras(excluirId?: string) {
    return usoDasMusicas(escalas.filter(e => e.id !== excluirId));
  }

  function getMusicaById(id: string) {
    return todasMusicas.find(m => m.id === id);
  }

  // Músicos disponíveis: com equipe escolhida, os dela (ou todos, se pedir os de outras equipes);
  // os já escalados continuam aparecendo
  const membrosDaEquipe = equipes.find(e => e.id === equipeId)?.membros ?? [];
  const musicosDisponiveis = !equipeId || outrasEquipes
    ? todosUsers
    : todosUsers.filter(u => membrosDaEquipe.includes(u.uid) || selectedMusicos.some(s => s.uid === u.uid));
  /** Escolhidos que não são da equipe da escala. */
  const deFora = equipeId ? selectedMusicos.filter(m => !membrosDaEquipe.includes(m.uid)) : [];
  const equipesDe = (uid: string) => equipes.filter(e => e.membros.includes(uid)).map(e => e.name);

  const canEdit = user?.roles?.includes("pastor") || user?.roles?.includes("diretor_musical") || user?.roles?.includes("lider_equipe");

  // O que cada perfil enxerga (músico: só as escalas em que está; comunicação: as publicadas).
  // A lista completa continua em `escalas` para checar conflitos de data.
  const visiveis = escalasVisiveis(escalas, user, equipes.filter(e => e.liderId === user?.uid).map(e => e.id));
  // Filtro de mês/ano (só na lista)
  const anosComEscala = Array.from(new Set(visiveis.map(e => Number(e.data.slice(0, 4))))).sort((a, b) => a - b);
  const doAno = filtroAno ? visiveis.filter(e => Number(e.data.slice(0, 4)) === filtroAno) : visiveis;
  const porMes = (m: number) => doAno.filter(e => Number(e.data.slice(5, 7)) - 1 === m).length;
  const filtradas = filtroMes === null ? doAno : doAno.filter(e => Number(e.data.slice(5, 7)) - 1 === filtroMes);
  const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  // Sugestões: quem tem conta de técnico/comunicação + nomes já usados
  const sugestoes = (papel: "tecnico_som" | "comunicacao", usados: (string | undefined)[]) =>
    Array.from(new Set([...apoioUsers.filter(u => u.roles.includes(papel)).map(u => u.name), ...usados.map(x => x?.trim())]
      .filter((x): x is string => !!x))).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const tecnicosUsados = sugestoes("tecnico_som", escalas.map(e => e.tecnicoSom));
  const comunicacaoUsados = sugestoes("comunicacao", escalas.map(e => e.comunicacao));

  /** Liga o nome digitado à conta da pessoa (se houver), mantendo o vínculo quando o nome não mudou. */
  function uidApoio(nome: string, papel: "tecnico_som" | "comunicacao", nomeAntes?: string, uidAntes?: string) {
    const n = nome.trim();
    if (!n) return "";
    if (n === (nomeAntes ?? "").trim() && uidAntes) return uidAntes;
    return apoioUsers.find(u => u.roles.includes(papel) && u.name.trim().toLowerCase() === n.toLowerCase())?.uid ?? "";
  }

  const souTecnico = !!user?.roles?.includes("tecnico_som");
  const souComunicacao = !!user?.roles?.includes("comunicacao");

  /** Técnico de som / comunicação assume ou deixa a escala. */
  async function assumir(escala: Escala, funcao: "som" | "comunicacao", entrar: boolean) {
    if (!user) return;
    setAssumindo(`${escala.id}-${funcao}`);
    try {
      await assumirApoioNaEscala(escala.id, funcao, entrar ? { uid: user.uid, name: user.name } : null);
      toast.success(entrar ? "Você está nesta escala!" : "Você saiu desta escala");
      await load();
    } catch (e) {
      toast.error(mensagemErro(e, entrar ? "Outra pessoa já assumiu esta função" : "Não foi possível sair"));
    } finally {
      setAssumindo(null);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Calendar size={24} className="text-primary-500" /> Escalas
          </h1>
          <p className="text-gray-500 mt-1">
            {visiveis.length} escala{visiveis.length !== 1 ? "s" : ""}{visiveis.some(e => !escalaPublicada(e)) && ` · ${visiveis.filter(e => !escalaPublicada(e)).length} em elaboração`}
          </p>
        </div>
        {canEdit && (
          <div className="flex gap-2 flex-wrap">
            <button onClick={() => setPlanejando(true)} className="btn-secondary flex items-center gap-2" title="Criar várias datas de uma vez">
              <CalendarPlus size={16} /> <span className="hidden sm:inline">Planejar datas</span>
            </button>
            <button onClick={() => openNew()} className="btn-primary flex items-center gap-2">
              <Plus size={16} /> Nova Escala
            </button>
          </div>
        )}
      </div>

      {/* Lista ou calendário */}
      <div className="flex bg-white/5 border border-white/10 rounded-xl p-0.5 w-fit" role="group" aria-label="Forma de exibir">
        <button onClick={() => mudarVisao("lista")} aria-pressed={visao === "lista"}
          className={clsx("px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5", visao === "lista" ? "bg-primary-500 text-white" : "text-gray-500")}>
          <ListIcon size={15} /> Lista
        </button>
        <button onClick={() => mudarVisao("calendario")} aria-pressed={visao === "calendario"}
          className={clsx("px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5", visao === "calendario" ? "bg-primary-500 text-white" : "text-gray-500")}>
          <CalendarDays size={15} /> Calendário
        </button>
      </div>

      {/* Filtro por ano e mês */}
      {visao === "lista" && !loading && visiveis.length > 0 && (
        <div className="space-y-2">
          {anosComEscala.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ano">
              {[null, ...anosComEscala].map(a => (
                <button key={a ?? "todos"} onClick={() => { setFiltroAno(a); setFiltroMes(null); }} aria-pressed={filtroAno === a}
                  className={clsx("px-3 py-1 rounded-lg text-xs font-semibold border transition-colors",
                    filtroAno === a ? "bg-primary-500 text-white border-primary-500" : "bg-white/5 text-gray-500 border-white/10 hover:bg-white/10")}>
                  {a ?? "Todos os anos"}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" role="group" aria-label="Mês">
            <button onClick={() => setFiltroMes(null)} aria-pressed={filtroMes === null}
              className={clsx("shrink-0 px-3 py-1.5 rounded-xl text-sm font-medium border transition-colors",
                filtroMes === null ? "bg-primary-500 text-white border-primary-500" : "bg-white/5 text-gray-500 border-white/10 hover:bg-white/10")}>
              Todos <span className="opacity-70 text-xs">{doAno.length}</span>
            </button>
            {MESES_CURTOS.map((nome, m) => {
              const n = porMes(m);
              return (
                <button key={nome} disabled={n === 0} onClick={() => setFiltroMes(filtroMes === m ? null : m)} aria-pressed={filtroMes === m}
                  className={clsx("shrink-0 px-3 py-1.5 rounded-xl text-sm font-medium border transition-colors",
                    filtroMes === m ? "bg-primary-500 text-white border-primary-500"
                      : n === 0 ? "bg-transparent text-gray-300 border-white/5 cursor-not-allowed"
                      : "bg-white/5 text-gray-600 border-white/10 hover:bg-white/10")}>
                  {nome}{n > 0 && <span className="ml-1 opacity-70 text-xs">{n}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Lista de escalas */}
      {loading ? (
        <EsqueletoLista />
      ) : visao === "calendario" ? (
        <CalendarioEscalas mes={mesCal} onMes={setMesCal} escalas={visiveis} equipes={equipes}
          podeCriar={!!canEdit} onAbrir={abrirNaLista} onNovaData={d => openNew(d)} />
      ) : visiveis.length === 0 ? (
        <div className="card p-12 text-center text-gray-400">
          <Calendar size={40} className="mx-auto mb-3 opacity-40" />
          <p>{escalas.length ? "Você ainda não está em nenhuma escala" : "Nenhuma escala cadastrada"}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtradas.length === 0 && (
            <p className="card p-8 text-center text-sm text-gray-400">Nenhuma escala neste período.</p>
          )}
          {filtradas.map(escala => {
            const meuStatus = escala.membros.find(m => m.uid === user?.uid);
            const expanded = expandedId === escala.id;
            const confirmados = escala.membros.filter(m => m.confirmado === true).length;
            const pendentes = escala.membros.filter(m => m.confirmado === null).length;
            const setlistMusicas = resolverSetlist(escala, todasMusicas);

            const equipeCor = equipes.find(e => e.id === escala.equipeId)?.cor;
            const publicada = escalaPublicada(escala);
            return (
              <div key={escala.id} id={`escala-${escala.id}`} className={clsx("card overflow-hidden scroll-mt-4", !publicada && "border-dashed")}
                style={equipeCor ? { borderLeft: `4px ${publicada ? "solid" : "dashed"} ${equipeCor}` } : {}}>
                {/* Cabeçalho */}
                <div
                  className="flex items-center gap-4 p-5 cursor-pointer hover:bg-gray-50 transition-colors"
                  onClick={() => setExpandedId(expanded ? null : escala.id)}
                >
                  {/* Data */}
                  <div className="w-14 h-14 rounded-2xl flex flex-col items-center justify-center shrink-0" style={{ backgroundColor: equipeCor ? `${equipeCor}22` : undefined, border: equipeCor ? `1.5px solid ${equipeCor}44` : undefined }}>
                    <span className="font-bold text-lg leading-none" style={{ color: corVisivel(equipeCor) }}>
                      {format(parseISO(escala.data), "dd")}
                    </span>
                    <span className="text-xs capitalize" style={{ color: corVisivel(equipeCor) }}>
                      {format(parseISO(escala.data), "MMM", { locale: ptBR })}
                    </span>
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-gray-900">
                        {CULTO_LABELS[escala.tipoCulto] ?? escala.tipoCulto}
                      </span>
                      {escala.equipeName && (
                        <span className="badge bg-primary-50 text-primary-600 flex items-center gap-1">
                          <Users2 size={10} /> {escala.equipeName}
                        </span>
                      )}
                      {ministroDe(escala.equipeId) && (
                        <span className="text-xs text-gray-500">Ministro: <strong className="text-gray-700">{ministroDe(escala.equipeId)!.nome.split(" ")[0]}</strong></span>
                      )}
                      {escala.tecnicoSom && (
                        <span className="text-xs text-gray-500 flex items-center gap-1"><Headphones size={11} /> Som: <strong className="text-gray-700">{escala.tecnicoSom.split(" ")[0]}</strong></span>
                      )}
                      {escala.comunicacao && (
                        <span className="text-xs text-gray-500 flex items-center gap-1"><Megaphone size={11} /> Comunicação: <strong className="text-gray-700">{escala.comunicacao.split(" ")[0]}</strong></span>
                      )}
                      <span className="text-gray-400 text-sm">
                        {format(parseISO(escala.data), "EEEE", { locale: ptBR })}
                      </span>
                      {!publicada && (
                        <span className="badge bg-amber-100 text-amber-700"><Hammer size={10} /> Em elaboração</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1 flex-wrap">
                      {publicada ? (
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <CheckCircle2 size={12} className="text-green-500" /> {confirmados} confirmados
                        </span>
                      ) : (
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <Music2 size={12} className="text-primary-400" /> {escala.membros.length} músico{escala.membros.length !== 1 ? "s" : ""}
                        </span>
                      )}
                      {publicada && pendentes > 0 && (
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <Clock size={12} className="text-amber-500" /> {pendentes} aguardando
                        </span>
                      )}
                      {setlistMusicas.length > 0 && (
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <ListMusic size={12} className="text-primary-400" /> {setlistMusicas.length} música{setlistMusicas.length !== 1 ? "s" : ""}
                        </span>
                      )}
                      <PaletaResumo cores={escala.paletaCores ?? []} />
                    </div>
                  </div>

                  {/* Minha confirmação */}
                  {meuStatus && publicada && (
                    <div className="shrink-0">
                      {meuStatus.confirmado === true && <span className="badge bg-green-100 text-green-700"><CheckCircle2 size={11} /> Confirmado</span>}
                      {meuStatus.confirmado === false && <span className="badge bg-red-100 text-red-700"><XCircle size={11} /> Recusado</span>}
                      {meuStatus.confirmado === null && <span className="badge bg-amber-100 text-amber-700"><Clock size={11} /> Pendente</span>}
                    </div>
                  )}

                  {canEdit && (
                    <button
                      onClick={e => { e.stopPropagation(); handleDelete(escala.id); }}
                      className="p-1.5 text-gray-300 hover:text-red-500 transition-colors shrink-0"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                  {expanded
                    ? <ChevronUp size={16} className="text-gray-400 shrink-0" />
                    : <ChevronDown size={16} className="text-gray-400 shrink-0" />}
                </div>

                {/* Conteúdo expandido */}
                {expanded && (
                  <div className="border-t border-gray-100 px-5 py-4 bg-gray-50 space-y-4">
                    {!publicada && (
                      <div className="rounded-2xl bg-amber-50 border border-amber-100 p-3 text-sm text-amber-700 flex items-start gap-2">
                        <Hammer size={15} className="shrink-0 mt-0.5" />
                        <p>Escala <strong>em elaboração</strong>. A equipe já pode ver, mas a confirmação de presença abre quando ela for publicada.</p>
                      </div>
                    )}
                    {canEdit && (
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => openEdit(escala)} className="btn-secondary text-sm py-2"><Pencil size={14} /> Editar escala</button>
                        {!publicada && (
                          <button onClick={() => handlePublicar(escala)} disabled={publicando === escala.id} className="btn-primary text-sm py-2">
                            <Send size={14} /> {publicando === escala.id ? "Publicando…" : "Publicar"}
                          </button>
                        )}
                      </div>
                    )}
                    <EscalaAcoes escala={escala} itens={setlistMusicas} />

                    {/* Apoio: técnico de som e comunicação */}
                    {(souTecnico || souComunicacao || escala.tecnicoSom || escala.comunicacao) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {([
                          { funcao: "som" as const, titulo: "Técnico de som", nome: escala.tecnicoSom, uid: escala.tecnicoSomUid, posso: souTecnico, Icone: Headphones },
                          { funcao: "comunicacao" as const, titulo: "Comunicação", nome: escala.comunicacao, uid: escala.comunicacaoUid, posso: souComunicacao, Icone: Megaphone },
                        ]).filter(f => f.posso || f.nome).map(f => {
                          const meu = f.uid === user?.uid;
                          const ocupando = assumindo === `${escala.id}-${f.funcao}`;
                          return (
                            <div key={f.funcao} className={clsx("rounded-2xl border p-3 flex items-center gap-3", meu ? "border-primary-300 bg-primary-50" : "border-white/10 bg-white/[0.03]")}>
                              <f.Icone size={18} className="text-primary-500 shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide">{f.titulo}</p>
                                <p className="text-sm font-medium text-gray-800 truncate">{f.nome || "Ninguém ainda"}</p>
                              </div>
                              {f.posso && publicada && !f.nome && (
                                <button onClick={() => assumir(escala, f.funcao, true)} disabled={ocupando} className="btn-primary text-xs py-1.5 px-3 shrink-0">
                                  {ocupando ? "…" : "Assumir"}
                                </button>
                              )}
                              {f.posso && meu && (
                                <button onClick={() => assumir(escala, f.funcao, false)} disabled={ocupando} className="text-xs text-gray-500 hover:text-red-500 flex items-center gap-1 shrink-0">
                                  <Sair size={12} /> Sair
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {escala.observacoes && editingSetlistId !== escala.id && (
                      <div className="text-sm text-gray-600 border-l-2 border-primary-200 pl-3">
                        <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Instruções gerais</p>
                        <p className="whitespace-pre-wrap">{escala.observacoes}</p>
                      </div>
                    )}

                    {/* Setlist */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide flex items-center gap-1.5">
                          <ListMusic size={13} /> Setlist
                          {setlistMusicas.length > 0 && (
                            <span className="text-gray-300 font-normal normal-case">({setlistMusicas.length})</span>
                          )}
                        </p>
                        {canEdit && editingSetlistId !== escala.id && (
                          <button
                            onClick={() => openEditSetlist(escala)}
                            className="text-xs text-primary-500 hover:text-primary-700 flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors"
                          >
                            <Pencil size={11} /> Editar setlist
                          </button>
                        )}
                      </div>

                      {/* Modo edição de setlist */}
                      {editingSetlistId === escala.id ? (
                        <div className="space-y-2">
                          <SetlistEditor musicas={todasMusicas} itens={editSetlist} onChange={setEditSetlist}
                            uso={usoOutras(escala.id)} diasRepeticao={diasRepeticao} tipoCulto={escala.tipoCulto}
                            ministro={ministroDe(escala.equipeId)} />
                          <div>
                            <label className="label">Instruções gerais da celebração</label>
                            <textarea value={editInstrucoes} onChange={e => setEditInstrucoes(e.target.value)}
                              className="input resize-none text-sm" rows={3}
                              placeholder="Ex: ministração após a 3ª música, Santa Ceia no final..." />
                          </div>
                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => setEditingSetlistId(null)}
                              className="btn-secondary text-sm flex-1"
                            >
                              Cancelar
                            </button>
                            <button
                              onClick={saveSetlist}
                              disabled={savingSetlist}
                              className="btn-primary text-sm flex-1"
                            >
                              {savingSetlist ? "Salvando..." : "Salvar setlist"}
                            </button>
                          </div>
                        </div>
                      ) : setlistMusicas.length > 0 ? (
                        <div className="space-y-1.5">
                          {setlistMusicas.map((m, idx) => (
                            <button
                              key={m.id}
                              onClick={() => m.musicaId ? router.push(`/repertorio/${m.musicaId}`) : m.link && window.open(m.link, "_blank", "noopener")}
                              className="w-full flex items-center gap-3 bg-white rounded-xl px-3 py-2.5 border border-gray-100 hover:border-primary-200 hover:bg-primary-50 transition-all group text-left"
                            >
                              <span className="text-xs font-bold text-gray-300 w-5 text-center group-hover:text-primary-400 transition-colors">
                                {idx + 1}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-800 truncate group-hover:text-primary-700 transition-colors flex items-center gap-1.5">
                                  {!m.musicaId && <PenLine size={11} className="text-amber-500 shrink-0" aria-label="Avulsa" />}
                                  {m.titulo}
                                  {m.reserva && <span className="badge bg-amber-100 text-amber-700 text-[10px] shrink-0">Reserva</span>}
                                </p>
                                <p className="text-xs text-gray-400 truncate">{m.artista}</p>
                              </div>
                              {m.tomFinal && (
                                <span className="badge bg-primary-50 text-primary-600 shrink-0 group-hover:bg-primary-100">
                                  Tom: {m.tomFinal}
                                </span>
                              )}
                              {m.musicaId
                                ? <ChevronRight size={14} className="text-gray-300 group-hover:text-primary-400 shrink-0" />
                                : m.link && <ExternalLink size={13} className="text-gray-300 shrink-0" />}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-gray-400 italic">Nenhuma música no setlist ainda.</p>
                      )}
                    </div>

                    {/* Paleta de cores */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide flex items-center gap-1.5">
                          <Shirt size={13} /> Combinação de Roupas
                        </p>
                        {canEdit && editingPaletaId !== escala.id && (
                          <button
                            onClick={() => openEditPaleta(escala)}
                            className="text-xs text-primary-500 hover:text-primary-700 flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors"
                          >
                            <Pencil size={11} /> Editar cores
                          </button>
                        )}
                      </div>
                      {editingPaletaId === escala.id ? (
                        <div className="bg-white rounded-2xl p-4 border border-gray-100 space-y-3">
                          <PaletaPicker selected={editPaleta} onChange={setEditPaleta} igrejaId={user?.igrejaId} uid={user!.uid} />
                          <div className="flex gap-2 pt-1">
                            <button onClick={() => setEditingPaletaId(null)} className="btn-secondary text-sm flex-1">Cancelar</button>
                            <button onClick={savePaleta} disabled={savingPaleta} className="btn-primary text-sm flex-1">
                              {savingPaleta ? "Salvando..." : "Salvar cores"}
                            </button>
                          </div>
                        </div>
                      ) : (escala.paletaCores ?? []).length > 0 ? (
                        <div className="bg-white rounded-2xl p-4 border border-gray-100">
                          <div className="flex flex-wrap gap-2">
                            {escala.paletaCores!.map(hex => (
                              <span key={hex} className="inline-flex items-center gap-2 text-sm bg-gray-50 rounded-full px-3 py-1.5 border border-gray-100">
                                <span className="w-4 h-4 rounded-full ring-1 ring-black/10 shrink-0" style={{ backgroundColor: hex }} />
                                {nomeCor(hex)}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-gray-400 italic">
                          {canEdit ? "Nenhuma cor definida ainda." : "Combinação de roupas não definida."}
                        </p>
                      )}
                    </div>

                    {/* Músicos */}
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                        <Music2 size={13} /> Músicos
                      </p>
                      {escala.membros.length === 0 && (
                        <p className="text-sm text-gray-400 italic">Músicos ainda não definidos.</p>
                      )}
                      <div className="grid grid-cols-1 gap-2">
                        {escala.membros.map(m => (
                          <div key={m.uid} className="flex items-center gap-3 bg-white rounded-xl p-3 border border-gray-100">
                            <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center shrink-0">
                              <span className="text-primary-700 text-xs font-bold">{m.name[0]}</span>
                            </div>
                            <div className="flex-1">
                              <p className="text-sm font-medium text-gray-900">{m.name}</p>
                              <p className="text-xs text-gray-400">
                                {INSTRUMENTO_LABELS[m.instrumento]}
                                {m.substitutoDe && <span className="text-amber-600"> · no lugar de {m.substitutoDe.split(" ")[0]}</span>}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {publicada && m.confirmado === true && <span className="badge bg-green-100 text-green-700">Confirmado</span>}
                              {publicada && m.confirmado === false && <span className="badge bg-red-100 text-red-700">Ausente</span>}
                              {publicada && m.confirmado === null && <span className="badge bg-amber-100 text-amber-700">Aguardando</span>}
                              {canEdit && m.uid !== user?.uid && (
                                <AvisarWhatsapp nome={m.name} telefone={todosUsers.find(u => u.uid === m.uid)?.telefone} escala={escala} />
                              )}

                              {publicada && m.uid === user?.uid && m.confirmado === null && (
                                <>
                                  <button
                                    onClick={() => handleConfirmar(escala.id, m.uid, true)}
                                    className="p-1.5 text-green-500 hover:bg-green-50 rounded-lg transition-colors"
                                    title="Confirmar presença"
                                  >
                                    <CheckCircle2 size={16} />
                                  </button>
                                  <button
                                    onClick={() => setSubstituirEm(escala)}
                                    className="p-1.5 text-red-400 hover:bg-red-50 rounded-lg transition-colors"
                                    title="Não poderei ir — indicar substituto"
                                  >
                                    <XCircle size={16} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {substituirEm && user && (
        <IndicarSubstituto escala={substituirEm} user={user} aberto={!!substituirEm}
          onFechar={() => setSubstituirEm(null)} onFeito={load} />
      )}

      {planejando && (
        <PlanejarDatas equipes={equipes} escalasExistentes={escalas} igrejaId={user?.igrejaId} uid={user!.uid}
          onFechar={() => setPlanejando(false)} onSalvo={() => { setPlanejando(false); load(); }} />
      )}

      {/* ── Modal Nova Escala ─────────────────────────────────────────────────── */}
      {showModal && (
        <Sheet aberto onFechar={() => setShowModal(false)} className="sm:max-w-lg">
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <h2 className="font-bold text-gray-900 text-lg">{editando ? "Editar escala" : "Nova escala"}</h2>
          <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-5">

          {/* Data + Tipo */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Data do culto *</label>
              <input
                type="date"
                value={data}
                onChange={e => setData(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label className="label">Tipo de culto</label>
              <select
                value={tipoCulto}
                onChange={e => setTipoCulto(e.target.value as TipoCulto)}
                className="input"
              >
                {Object.entries(CULTO_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Equipe */}
          <div>
            <label className="label flex items-center gap-1.5">
              <Users2 size={14} className="text-primary-500" /> Equipe que vai ministrar
            </label>
            <select
              value={equipeId}
              onChange={e => handleEquipeChange(e.target.value)}
              className="input"
            >
              <option value="">Selecione a equipe...</option>
              {equipes.map(e => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
            {equipeId && (
              <p className="text-xs text-primary-600 mt-1.5 flex items-center gap-1">
                <CheckCircle2 size={11} />
                Músicos da equipe carregados automaticamente
              </p>
            )}
          </div>

          {/* Músicos */}
          <div>
            <label className="label flex items-center gap-1.5">
              <Music2 size={14} className="text-primary-500" /> Músicos escalados
            </label>
            <p className="text-xs text-gray-400 mb-2">Pode deixar para depois: salve em elaboração e complete quando souber.</p>
            {equipeId && (
              <label className="flex items-center gap-2 text-xs text-gray-600 mb-2 cursor-pointer w-fit">
                <input type="checkbox" checked={outrasEquipes} onChange={e => setOutrasEquipes(e.target.checked)} className="w-4 h-4 accent-primary-500" />
                Mostrar músicos de outras equipes
              </label>
            )}
            {musicosDisponiveis.length === 0 ? (
              <p className="text-sm text-gray-400 border border-dashed border-gray-200 rounded-2xl p-4 text-center">
                {equipeId ? "Nenhum músico cadastrado nesta equipe" : "Selecione uma equipe ou aguarde o carregamento"}
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto border border-gray-100 rounded-2xl p-2">
                {musicosDisponiveis.map(m => {
                  const sel = selectedMusicos.some(x => x.uid === m.uid);
                  const onde = ocupadosNoDia(data).get(m.uid);
                  const bloqueado = !!onde && !sel;
                  return (
                    <label
                      key={m.uid}
                      className={clsx(
                        "flex items-center gap-3 p-2.5 rounded-xl transition-colors",
                        bloqueado ? "opacity-55 cursor-not-allowed" : "cursor-pointer",
                        sel ? (onde ? "bg-red-50" : "bg-primary-50") : !bloqueado && "hover:bg-gray-50"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={sel}
                        disabled={bloqueado}
                        onChange={() => toggleMusico(m)}
                        className="w-4 h-4 accent-primary-500"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800">{m.name}</p>
                        <p className="text-xs text-gray-400">
                          {INSTRUMENTO_LABELS[m.instrumento!] ?? "—"}
                          {equipeId && !membrosDaEquipe.includes(m.uid) && (
                            <span className="text-primary-500"> · {equipesDe(m.uid).join(", ") || "sem equipe"}</span>
                          )}
                        </p>
                        {onde && (
                          <p className={clsx("text-[11px] font-medium", sel ? "text-red-600" : "text-amber-600")}>
                            {sel ? "Conflito — já escalado(a) em " : "Já escalado(a): "}{onde}
                          </p>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
            {selectedMusicos.length > 0 && (
              <p className="text-xs text-gray-500 mt-1">{selectedMusicos.length} selecionado(s)</p>
            )}
            {deFora.length > 0 && (
              <label className="mt-2 flex items-start gap-2 rounded-xl bg-primary-50 border border-primary-100 p-2.5 text-xs text-gray-700 cursor-pointer">
                <input type="checkbox" checked={incluirNaEquipe} onChange={e => setIncluirNaEquipe(e.target.checked)} className="w-4 h-4 mt-0.5 accent-primary-500" />
                <span>
                  Incluir <strong>{deFora.map(m => m.name.split(" ")[0]).join(", ")}</strong> também na equipe{" "}
                  <strong>{equipes.find(e => e.id === equipeId)?.name}</strong> (continua nas equipes de origem)
                </span>
              </label>
            )}
          </div>

          {/* Técnico de som */}
          <div>
            <label className="label flex items-center gap-1.5">
              <Headphones size={14} className="text-primary-500" /> Técnico de som responsável
            </label>
            <input value={tecnicoSom} onChange={e => setTecnicoSom(e.target.value)} list="tecnicos-som"
              className="input" placeholder="Nome do técnico de som" />
            <datalist id="tecnicos-som">
              {tecnicosUsados.map(t => <option key={t} value={t} />)}
            </datalist>
          </div>

          {/* Comunicação */}
          <div>
            <label className="label flex items-center gap-1.5">
              <Megaphone size={14} className="text-primary-500" /> Comunicação responsável
            </label>
            <input value={comunicacao} onChange={e => setComunicacao(e.target.value)} list="comunicacao-escala"
              className="input" placeholder="Nome de quem cuida da comunicação" />
            <datalist id="comunicacao-escala">
              {comunicacaoUsados.map(t => <option key={t} value={t} />)}
            </datalist>
            <p className="text-xs text-gray-400 mt-1">Ou deixe em branco: quem é da Comunicação ou do Som pode assumir a escala publicada pelo app.</p>
          </div>

          {/* Setlist */}
          <div>
            <label className="label flex items-center gap-1.5">
              <ListMusic size={14} className="text-primary-500" /> Setlist
            </label>
            <p className="text-xs text-gray-400 mb-2">Do repertório ou avulsas — arraste para ordenar</p>
            <SetlistEditor musicas={todasMusicas} itens={selectedSetlist} onChange={setSelectedSetlist}
              uso={usoOutras(editando?.id)} diasRepeticao={diasRepeticao} tipoCulto={tipoCulto}
              ministro={ministroDe(equipeId)} />
          </div>

          {/* Paleta de cores */}
          <div>
            <label className="label flex items-center gap-1.5">
              <Shirt size={14} className="text-primary-500" /> Combinação de roupas
            </label>
            <p className="text-xs text-gray-400 mb-3">Selecione os tons que a equipe vai usar</p>
            <PaletaPicker selected={selectedPaleta} onChange={setSelectedPaleta} igrejaId={user?.igrejaId} uid={user!.uid} />
          </div>

          {/* Observações */}
          <div>
            <label className="label">Instruções gerais da celebração (opcional)</label>
            <textarea
              value={observacoes}
              onChange={e => setObservacoes(e.target.value)}
              className="input resize-none"
              rows={2}
              placeholder="Ex: ministração após a 3ª música, Santa Ceia no final..."
            />
          </div>

          {editando && escalaPublicada(editando) ? (
            <div className="flex gap-3 pt-1">
              <button onClick={() => setShowModal(false)} className="btn-secondary flex-1">Cancelar</button>
              <button onClick={() => handleSalvar(false)} disabled={saving} className="btn-primary flex-1">
                <Save size={15} /> {saving ? "Salvando..." : "Salvar alterações"}
              </button>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <div className="flex gap-3">
                <button onClick={() => handleSalvar(false)} disabled={saving} className="btn-secondary flex-1">
                  <Hammer size={15} /> {saving ? "Salvando..." : "Salvar em elaboração"}
                </button>
                <button onClick={() => handleSalvar(true)} disabled={saving} className="btn-primary flex-1">
                  <Send size={15} /> Publicar
                </button>
              </div>
              <p className="text-[11px] text-gray-400 text-center">Publicar exige músicos e músicas, e avisa os escalados no app.</p>
            </div>
          )}
        </div>
        </Sheet>
      )}
    </div>
  );
}
