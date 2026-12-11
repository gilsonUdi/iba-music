import {
  doc, getDoc, setDoc, updateDoc, deleteDoc,
  collection, getDocs, query, where, orderBy,
  serverTimestamp, addDoc, Timestamp, arrayUnion, arrayRemove, deleteField, writeBatch,
  type QueryConstraint,
} from "firebase/firestore";
import { auth, db, firebaseConfig } from "./firebase";
import type {
  AppUser, Equipe, Escala, Musica, Notificacao, Igreja,
  PrestacaoPergunta, PrestacaoResposta, PrestacaoControle,
  UserRole, ConfigRepertorio, PaletaModelo, Cifra, Convite, Instrumento, EstadoCivil, TomMusical,
  Voz, AudioVoz, Substituicao, EscalaMembro,
} from "./types";
import { CONFIG_REPERTORIO_PADRAO } from "./types";
import { idCifra } from "./types";

// ── HELPERS ────────────────────────────────────────────────────────────────────
function toDate(v: unknown): Date {
  if (v instanceof Timestamp) return v.toDate();
  if (v instanceof Date) return v;
  return new Date(v as string);
}

// Remove campos undefined para o Firestore não rejeitar
function clean<T extends object>(data: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== undefined)
  ) as Partial<T>;
}

/**
 * Normaliza os campos de papel para o novo formato roles[].
 * Suporte a documentos antigos que usavam `role: string`.
 */
function normalizeRoles(d: Record<string, unknown>): UserRole[] {
  if (Array.isArray(d.roles) && d.roles.length > 0) return d.roles as UserRole[];
  if (typeof d.role === "string") return [d.role as UserRole];
  return ["musico"];
}

/** Filtra lista por igrejaId quando informado (super_admin não passa igrejaId → vê tudo) */
function byIgreja<T extends { igrejaId?: string }>(list: T[], igrejaId?: string): T[] {
  if (!igrejaId) return list; // super_admin ou sem restrição
  return list.filter(item => !item.igrejaId || item.igrejaId === igrejaId);
}

/**
 * Monta a consulta já filtrada pela igreja no Firestore (as regras exigem isso:
 * "rules are not filters"). Sem igrejaId (super_admin) busca a coleção inteira.
 * A ordenação é feita no cliente para não exigir índices compostos.
 */
function porIgreja(col: string, igrejaId?: string, ...extra: QueryConstraint[]) {
  const base = collection(db, col);
  return igrejaId
    ? query(base, where("igrejaId", "==", igrejaId), ...extra)
    : query(base, ...extra);
}

function mapUser(d: { data(): Record<string, unknown>; id: string }): AppUser {
  const data = d.data();
  return {
    ...data,
    uid: d.id,
    roles: normalizeRoles(data),
    createdAt: toDate(data.createdAt),
  } as AppUser;
}

const porTexto = <T,>(campo: (x: T) => string | undefined) => (a: T, b: T) =>
  (campo(a) ?? "").localeCompare(campo(b) ?? "", "pt-BR");

// ── IGREJAS ────────────────────────────────────────────────────────────────────
export async function getIgrejas(): Promise<Igreja[]> {
  const q = query(collection(db, "igrejas"), orderBy("name"));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ ...d.data(), id: d.id, createdAt: toDate(d.data().createdAt) } as Igreja));
}

export async function createIgreja(data: Omit<Igreja, "id" | "createdAt">) {
  return addDoc(collection(db, "igrejas"), { ...clean(data), createdAt: serverTimestamp() });
}

/**
 * Pastor cria uma igreja nova e passa a atendê-la (entra na lista de igrejas dele),
 * para conseguir cadastrar a equipe dela pelo seletor de igrejas.
 */
export async function criarIgrejaPeloPastor(
  data: Pick<Igreja, "name" | "cidade" | "estado">,
  pastor: { uid: string; igrejasIds?: string[] },
): Promise<string> {
  const ref = await addDoc(collection(db, "igrejas"), {
    ...clean(data), ativo: true, createdBy: pastor.uid, createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, "users", pastor.uid), { igrejasIds: [...(pastor.igrejasIds ?? []), ref.id] });
  return ref.id;
}

export async function updateIgreja(id: string, data: Partial<Igreja>) {
  await updateDoc(doc(db, "igrejas", id), clean(data));
}

export async function deleteIgreja(id: string) {
  await deleteDoc(doc(db, "igrejas", id));
}

// ── USERS ──────────────────────────────────────────────────────────────────────
export async function getUser(uid: string): Promise<AppUser | null> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  const d = snap.data() as Record<string, unknown>;
  return {
    ...d,
    uid: snap.id,
    roles: normalizeRoles(d),
    createdAt: toDate(d.createdAt),
  } as AppUser;
}

export async function createUser(uid: string, data: Omit<AppUser, "uid" | "createdAt" | "ativo">) {
  const { ...rest } = data;
  await setDoc(doc(db, "users", uid), {
    ...clean(rest),
    roles: data.roles,
    ativo: true,
    createdAt: serverTimestamp(),
  });
}

export async function updateUser(uid: string, data: Partial<AppUser>) {
  await updateDoc(doc(db, "users", uid), clean(data));
}

export async function getAllMusicos(igrejaId?: string): Promise<AppUser[]> {
  const q = porIgreja("users", igrejaId,
    where("roles", "array-contains", "musico"),
    where("ativo", "==", true),
  );
  const snap = await getDocs(q);
  return snap.docs.map(mapUser).sort(porTexto(u => u.name));
}

export async function getAllUsers(igrejaId?: string): Promise<AppUser[]> {
  const snap = await getDocs(porIgreja("users", igrejaId));
  // Nunca mostra super_admins na lista de membros de uma igreja
  return snap.docs
    .map(mapUser)
    .filter(u => !u.roles.includes("super_admin"))
    .sort(porTexto(u => u.name));
}

export async function getMusicosByLider(liderUid: string): Promise<AppUser[]> {
  const q = query(collection(db, "users"), where("liderUid", "==", liderUid), where("ativo", "==", true));
  const snap = await getDocs(q);
  return snap.docs.map(mapUser);
}

// ── EQUIPES ────────────────────────────────────────────────────────────────────
export async function getEquipes(igrejaId?: string): Promise<Equipe[]> {
  const snap = await getDocs(porIgreja("equipes", igrejaId));
  return snap.docs
    .map(d => ({ ...d.data(), id: d.id, createdAt: toDate(d.data().createdAt) } as Equipe))
    .sort(porTexto(e => e.name));
}

export async function getEquipe(id: string): Promise<Equipe | null> {
  const snap = await getDoc(doc(db, "equipes", id));
  if (!snap.exists()) return null;
  return { ...snap.data(), id: snap.id, createdAt: toDate(snap.data().createdAt) } as Equipe;
}

export async function getEscala(id: string): Promise<Escala | null> {
  const snap = await getDoc(doc(db, "escalas", id));
  if (!snap.exists()) return null;
  return mapEscala(snap);
}

export async function getEquipesByLider(liderId: string, igrejaId?: string): Promise<Equipe[]> {
  const q = porIgreja("equipes", igrejaId, where("liderId", "==", liderId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ ...d.data(), id: d.id, createdAt: toDate(d.data().createdAt) } as Equipe));
}

export async function createEquipe(data: Omit<Equipe, "id" | "createdAt">) {
  return addDoc(collection(db, "equipes"), { ...clean(data), createdAt: serverTimestamp() });
}

/** Coloca o músico nas equipes `entrar` e tira das `sair` (um músico pode estar em várias equipes). */
export async function definirEquipesDoMusico(uid: string, entrar: string[], sair: string[]) {
  await Promise.all([
    ...entrar.map(id => updateDoc(doc(db, "equipes", id), { membros: arrayUnion(uid) })),
    ...sair.map(id => updateDoc(doc(db, "equipes", id), { membros: arrayRemove(uid) })),
  ]);
}

export async function updateEquipe(id: string, data: Partial<Equipe>) {
  await updateDoc(doc(db, "equipes", id), clean(data));
}

export async function deleteEquipe(id: string) {
  await deleteDoc(doc(db, "equipes", id));
}

export async function getMusica(id: string): Promise<Musica | null> {
  const snap = await getDoc(doc(db, "musicas", id));
  if (!snap.exists()) return null;
  return { ...snap.data(), id: snap.id, createdAt: toDate(snap.data().createdAt) } as Musica;
}

// ── ESCALAS ────────────────────────────────────────────────────────────────────
export async function getEscalas(igrejaId?: string): Promise<Escala[]> {
  const snap = await getDocs(porIgreja("escalas", igrejaId));
  return snap.docs.map(mapEscala).sort((a, b) => b.data.localeCompare(a.data));
}

function mapEscala(d: { data(): Record<string, unknown> | undefined; id: string }): Escala {
  const data = d.data() ?? {};
  const confirmacoes = (data.confirmacoes ?? {}) as Record<string, boolean>;
  // Confirmações ficam no mapa confirmacoes.{uid} (cada membro grava só a sua);
  // o campo membros[].confirmado é o valor legado.
  const subs = (data.substituicoes ?? {}) as Record<string, Substituicao>;
  const membros = ((data.membros ?? []) as Escala["membros"]).map(m => {
    let atual: EscalaMembro = { ...m, confirmado: m.uid in confirmacoes ? confirmacoes[m.uid] : m.confirmado };
    // Quem recusou e indicou alguém é trocado pelo substituto (pode haver uma corrente de indicações)
    for (let passo = 0; passo < 5; passo++) {
      const s = subs[atual.uid];
      if (!s || atual.confirmado !== false) break;
      atual = {
        uid: s.uid, name: s.name, instrumento: s.instrumento ?? atual.instrumento,
        confirmado: s.uid in confirmacoes ? confirmacoes[s.uid] : null,
        substitutoDe: atual.name,
      };
    }
    return atual;
  });
  return { ...data, id: d.id, membros, createdAt: toDate(data.createdAt) } as Escala;
}

/**
 * Publica a escala (sai de "em elaboração") e avisa no app cada músico escalado.
 * Devolve quantas pessoas foram avisadas.
 */
export async function publicarEscala(escala: Escala, autorUid: string, titulo: string): Promise<number> {
  await updateDoc(doc(db, "escalas", escala.id), { status: "publicada", publicadaEm: serverTimestamp() });
  const destinatarios = escala.membros.map(m => m.uid);
  if (destinatarios.length) {
    await addDoc(collection(db, "notificacoes"), clean({
      titulo: "Escala publicada",
      mensagem: `${titulo}. Confira o setlist e confirme sua presença em Escalas.`,
      tipo: "escala",
      destinatarios,
      lidos: [],
      igrejaId: escala.igrejaId,
      createdBy: autorUid,
      createdAt: serverTimestamp(),
    }));
  }
  return destinatarios.length;
}

/**
 * Músico não pode ir: recusa e indica quem vai no lugar dele (só nesta escala).
 * O substituto passa a ver a escala e recebe um aviso para dar o aceite; o líder da equipe também é avisado.
 */
export async function indicarSubstituto(
  escala: Escala, quem: { uid: string; name: string }, sub: Substituicao, titulo: string, liderUid?: string,
) {
  await updateDoc(doc(db, "escalas", escala.id), {
    [`confirmacoes.${quem.uid}`]: false,
    [`substituicoes.${quem.uid}`]: clean(sub),
  });
  const destinatarios = Array.from(new Set([sub.uid, ...(liderUid && liderUid !== quem.uid ? [liderUid] : [])]));
  await addDoc(collection(db, "notificacoes"), clean({
    titulo: "Você foi indicado(a) para uma escala",
    mensagem: `${quem.name.split(" ")[0]} não poderá ir em ${titulo} e indicou ${sub.name.split(" ")[0]} no lugar. Confirme sua presença em Escalas.`,
    tipo: "substituicao",
    destinatarios,
    lidos: [],
    igrejaId: escala.igrejaId,
    createdBy: quem.uid,
    createdAt: serverTimestamp(),
  })).catch(() => { /* o aviso é um extra: a troca já foi feita */ });
}

/** Membro confirma (true) ou recusa (false) a própria presença numa escala. */
export async function confirmarPresenca(escalaId: string, uid: string, confirmado: boolean) {
  await updateDoc(doc(db, "escalas", escalaId), { [`confirmacoes.${uid}`]: confirmado });
}

export async function createEscala(data: Omit<Escala, "id" | "createdAt">) {
  return addDoc(collection(db, "escalas"), { ...clean(data), createdAt: serverTimestamp() });
}

export async function updateEscala(id: string, data: Partial<Escala>) {
  await updateDoc(doc(db, "escalas", id), data);
}

export async function deleteEscala(id: string) {
  await deleteDoc(doc(db, "escalas", id));
}

// ── MÚSICAS ────────────────────────────────────────────────────────────────────
function mapVotos(raw: Record<string, unknown>): Record<string, import("./types").MusicaVoto> {
  const result: Record<string, import("./types").MusicaVoto> = {};
  for (const [uid, v] of Object.entries(raw)) {
    const voto = v as Record<string, unknown>;
    result[uid] = { ...voto, votadoEm: toDate(voto.votadoEm) } as import("./types").MusicaVoto;
  }
  return result;
}

function mapMusica(d: { data(): Record<string, unknown>; id: string }): Musica {
  const data = d.data();
  return {
    ...data,
    id: d.id,
    createdAt: toDate(data.createdAt),
    aprovadoEm: data.aprovadoEm ? toDate(data.aprovadoEm) : undefined,
    votos: data.votos ? mapVotos(data.votos as Record<string, unknown>) : undefined,
  } as Musica;
}

/** Retorna músicas aprovadas (ou sem status = retrocompat). Usada em repertório e setlists. */
export async function getMusicas(igrejaId?: string): Promise<Musica[]> {
  const q = query(collection(db, "musicas"), orderBy("titulo"));
  const snap = await getDocs(q);
  const all = snap.docs.map(mapMusica);
  const aprovadas = all.filter(m => !m.status || m.status === "aprovada");
  return byIgreja(aprovadas, igrejaId);
}

/** Retorna músicas pendentes de aprovação (todos os pastores votam em todas). */
export async function getMusicasPendentes(): Promise<Musica[]> {
  const q = query(collection(db, "musicas"), where("status", "==", "pendente"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map(mapMusica);
}

/** Retorna todas as músicas criadas por um usuário (qualquer status). */
export async function getMusicasByLider(uid: string, igrejaId?: string): Promise<Musica[]> {
  const q = query(collection(db, "musicas"), where("createdBy", "==", uid), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  const all = snap.docs.map(mapMusica);
  return byIgreja(all, igrejaId);
}

/** Grava (ou apaga, com tom null) o tom em que um ministro canta a música. */
export async function setTomMinistro(musicaId: string, uid: string, nome: string, tom: TomMusical | null) {
  await updateDoc(doc(db, "musicas", musicaId), {
    [`tonsMinistros.${uid}`]: tom ? { nome, tom } : deleteField(),
  });
}

/** Pastor devolve uma música para votação (zera os votos). */
export async function enviarParaVotacao(id: string) {
  await updateDoc(doc(db, "musicas", id), {
    status: "pendente",
    votos: deleteField(),
    mediaVotos: deleteField(),
  });
}

/** Pastor aprova músicas pendentes direto, sem votação. */
export async function aprovarSemVotacao(ids: string[]) {
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db);
    ids.slice(i, i + 400).forEach(id => batch.update(doc(db, "musicas", id), { status: "aprovada", ativo: true }));
    await batch.commit();
  }
}

/** Retira (ativo=false) ou recoloca (ativo=true) uma música no repertório. */
export async function setMusicaAtiva(id: string, ativo: boolean) {
  await updateDoc(doc(db, "musicas", id), { ativo });
}

/** Marca/desmarca uma música como favorita do usuário. */
export async function setFavorita(uid: string, musicaId: string, favorita: boolean) {
  await updateDoc(doc(db, "users", uid), {
    favoritas: favorita ? arrayUnion(musicaId) : arrayRemove(musicaId),
  });
}

// ── CONFIGURAÇÕES ──────────────────────────────────────────────────────────────
export async function getConfigRepertorio(): Promise<ConfigRepertorio> {
  try {
    const snap = await getDoc(doc(db, "configuracoes", "repertorio"));
    const d = snap.exists() ? snap.data() : {};
    return {
      liberacaoDireta: d.liberacaoDireta === true,
      mesesNova: Number(d.mesesNova) > 0 ? Number(d.mesesNova) : CONFIG_REPERTORIO_PADRAO.mesesNova,
      diasRepeticao: Number(d.diasRepeticao) > 0 ? Number(d.diasRepeticao) : CONFIG_REPERTORIO_PADRAO.diasRepeticao,
    };
  } catch {
    // Regras antigas (sem a coleção configuracoes) negam a leitura: usa o padrão
    return CONFIG_REPERTORIO_PADRAO;
  }
}

/** Pastor ajusta os prazos do repertório (meses de "Nova" e aviso de repetição). */
export async function setPrazosRepertorio(prazos: Pick<ConfigRepertorio, "mesesNova" | "diasRepeticao">) {
  await setDoc(doc(db, "configuracoes", "repertorio"), prazos, { merge: true });
}

export async function setLiberacaoDireta(liberacaoDireta: boolean) {
  await setDoc(doc(db, "configuracoes", "repertorio"), { liberacaoDireta }, { merge: true });
}

// ── PALETAS (modelos salvos) ───────────────────────────────────────────────────
export async function getPaletasModelo(igrejaId?: string): Promise<PaletaModelo[]> {
  const snap = await getDocs(porIgreja("paletas_modelo", igrejaId));
  return snap.docs
    .map(d => ({ ...d.data(), id: d.id } as PaletaModelo))
    .sort(porTexto(p => p.nome));
}

export async function createPaletaModelo(data: Omit<PaletaModelo, "id">) {
  return addDoc(collection(db, "paletas_modelo"), { ...clean(data), createdAt: serverTimestamp() });
}

export async function deletePaletaModelo(id: string) {
  await deleteDoc(doc(db, "paletas_modelo", id));
}

export async function createMusica(data: Omit<Musica, "id" | "createdAt">) {
  return addDoc(collection(db, "musicas"), { ...clean(data), createdAt: serverTimestamp() });
}

/** Atualiza a música; campos enviados como undefined são apagados do documento. */
export async function updateMusica(id: string, data: Partial<Musica>) {
  const dados = Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, v === undefined || v === "" ? deleteField() : v])
  );
  await updateDoc(doc(db, "musicas", id), dados);
}

export async function deleteMusica(id: string) {
  await deleteDoc(doc(db, "musicas", id));
}

/** Retorna todos os pastores ativos de todas as igrejas (formato novo: roles array). */
export async function getAllPastores(): Promise<AppUser[]> {
  // Filtra diretamente no Firestore — compatível com a regra de segurança que permite
  // leitura de qualquer usuário com role "pastor" por qualquer membro autenticado
  const q = query(collection(db, "users"), where("roles", "array-contains", "pastor"));
  const snap = await getDocs(q);
  return snap.docs
    .map(d => ({
      ...d.data(),
      uid: d.id,
      roles: normalizeRoles(d.data() as Record<string, unknown>),
      createdAt: toDate(d.data().createdAt),
    } as AppUser))
    .filter(u => u.ativo !== false); // inclui ativos (undefined = ativo por retrocompat)
}

/** Registra o voto de um pastor em uma música e auto-aprova quando todos votaram. */
export async function votarMusica(
  musicaId: string,
  pastor: { uid: string; name: string; igrejaId?: string },
  pontuacao: number,
  comentario: string
): Promise<void> {
  await updateDoc(doc(db, "musicas", musicaId), {
    [`votos.${pastor.uid}`]: clean({
      pastorUid: pastor.uid,
      pastorName: pastor.name,
      igrejaId: pastor.igrejaId,
      pontuacao,
      comentario: comentario || undefined,
      votadoEm: serverTimestamp(),
    }),
  });

  const [musicaSnap, pastores] = await Promise.all([
    getDoc(doc(db, "musicas", musicaId)),
    getAllPastores(),
  ]);

  const votos = (musicaSnap.data()?.votos ?? {}) as Record<string, { pontuacao: number }>;
  const todosVotaram = pastores.length > 0 && pastores.every(p => votos[p.uid]);

  if (todosVotaram) {
    const valores = Object.values(votos);
    const media = valores.reduce((s, v) => s + v.pontuacao, 0) / valores.length;
    const status: import("./types").MusicaStatus = media >= 3.5 ? "aprovada" : "rejeitada";
    await updateDoc(doc(db, "musicas", musicaId), { status, mediaVotos: media });
  }
}

/** Retorna os IDs das músicas do repertório de uma equipe. */
export async function getRepertorioEquipe(equipeId: string): Promise<string[]> {
  const snap = await getDoc(doc(db, "repertorios_equipe", equipeId));
  return snap.exists() ? (snap.data().musicaIds ?? []) : [];
}

/** Salva o repertório de uma equipe. */
export async function setRepertorioEquipe(
  equipeId: string,
  equipeName: string,
  igrejaId: string,
  musicaIds: string[]
): Promise<void> {
  await setDoc(doc(db, "repertorios_equipe", equipeId), {
    equipeId,
    equipeName,
    igrejaId,
    musicaIds,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

// ── NOTIFICAÇÕES ───────────────────────────────────────────────────────────────
export async function getNotificacoes(igrejaId?: string): Promise<Notificacao[]> {
  const limite = new Date();
  limite.setDate(limite.getDate() - 10); // visível por 10 dias
  // Filtro de data no cliente: igrejaId == + createdAt >= exigiria índice composto
  const snap = await getDocs(porIgreja("notificacoes", igrejaId));
  return snap.docs
    .map(d => ({ ...d.data(), id: d.id, lidos: d.data().lidos ?? [], createdAt: toDate(d.data().createdAt) } as Notificacao))
    .filter(n => n.createdAt >= limite)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function createNotificacao(data: Omit<Notificacao, "id" | "createdAt" | "lidos">) {
  return addDoc(collection(db, "notificacoes"), { ...data, lidos: [], createdAt: serverTimestamp() });
}

export async function marcarNotificacaoLida(id: string, uid: string) {
  // arrayUnion é atômico: duas leituras simultâneas não se sobrescrevem
  await updateDoc(doc(db, "notificacoes", id), { lidos: arrayUnion(uid) });
}

// ── PRESTAÇÃO DE CONTAS — PERGUNTAS ────────────────────────────────────────────
export async function getPrestacaoPerguntas(igrejaId?: string): Promise<PrestacaoPergunta[]> {
  return (await getAllPrestacaoPerguntas(igrejaId)).filter(p => p.ativa);
}

export async function getAllPrestacaoPerguntas(igrejaId?: string): Promise<PrestacaoPergunta[]> {
  const snap = await getDocs(porIgreja("prestacao_perguntas", igrejaId));
  return snap.docs
    .map(d => ({ ...d.data(), id: d.id, createdAt: toDate(d.data().createdAt) } as PrestacaoPergunta))
    .sort((a, b) => a.ordem - b.ordem);
}

export async function createPrestacaoPergunta(data: Omit<PrestacaoPergunta, "id" | "createdAt">) {
  return addDoc(collection(db, "prestacao_perguntas"), { ...data, createdAt: serverTimestamp() });
}

export async function updatePrestacaoPergunta(id: string, data: Partial<PrestacaoPergunta>) {
  await updateDoc(doc(db, "prestacao_perguntas", id), data);
}

export async function deletePrestacaoPergunta(id: string) {
  await deleteDoc(doc(db, "prestacao_perguntas", id));
}

// ── PRESTAÇÃO DE CONTAS — RESPOSTAS ────────────────────────────────────────────
export async function getPrestacaoResposta(uid: string, mes: string): Promise<PrestacaoResposta | null> {
  const id = `${uid}_${mes}`;
  const snap = await getDoc(doc(db, "prestacao_respostas", id));
  if (!snap.exists()) return null;
  const d = snap.data();
  return { ...d, id: snap.id, enviadoEm: toDate(d.enviadoEm) } as PrestacaoResposta;
}

export async function savePrestacaoResposta(uid: string, mes: string, data: Omit<PrestacaoResposta, "id" | "enviadoEm">) {
  const id = `${uid}_${mes}`;
  await setDoc(doc(db, "prestacao_respostas", id), { ...data, enviadoEm: serverTimestamp() });
  await registrarRespostaNoControle(uid, mes);
}

export async function getMinhasRespostas(uid: string): Promise<PrestacaoResposta[]> {
  const q = query(
    collection(db, "prestacao_respostas"),
    where("uid", "==", uid),
    orderBy("mes", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ ...d.data(), id: d.id, enviadoEm: toDate(d.data().enviadoEm) } as PrestacaoResposta));
}

export async function getRespostasByLider(liderUid: string, mes: string): Promise<PrestacaoResposta[]> {
  const q = query(
    collection(db, "prestacao_respostas"),
    where("liderUid", "==", liderUid),
    where("mes", "==", mes)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ ...d.data(), id: d.id, enviadoEm: toDate(d.data().enviadoEm) } as PrestacaoResposta));
}

/** Todas as respostas do mês na igreja (visão do pastor). */
export async function getAllRespostasByMes(mes: string, igrejaId?: string): Promise<PrestacaoResposta[]> {
  const q = porIgreja("prestacao_respostas", igrejaId, where("mes", "==", mes));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ ...d.data(), id: d.id, enviadoEm: toDate(d.data().enviadoEm) } as PrestacaoResposta));
}

// ── PRESTAÇÃO DE CONTAS — CONTROLE ─────────────────────────────────────────────
async function registrarRespostaNoControle(uid: string, mes: string) {
  // merge + arrayUnion: cria o doc se não existir e nunca apaga quem já respondeu
  await setDoc(
    doc(db, "prestacao_controle", mes),
    { mes, prazo: `${mes}-15`, responderam: arrayUnion(uid) },
    { merge: true },
  );
}

export async function getPrestacaoControle(mes: string): Promise<PrestacaoControle | null> {
  const snap = await getDoc(doc(db, "prestacao_controle", mes));
  if (!snap.exists()) return null;
  return { ...snap.data(), responderam: snap.data().responderam ?? [], id: snap.id } as PrestacaoControle;
}

export async function initPrestacaoControle(mes: string, totalMusicos: number) {
  const prazo = `${mes}-15`;
  // Não envia `responderam` para não apagar quem já respondeu (merge)
  await setDoc(doc(db, "prestacao_controle", mes), {
    mes, totalMusicos, prazo, aberto: true,
  }, { merge: true });
}

// ── MIGRAÇÃO (super admin) ─────────────────────────────────────────────────────
/** Coleções que pertencem a uma igreja e precisam do campo igrejaId. */
export const COLECOES_POR_IGREJA = [
  "users", "equipes", "escalas", "musicas", "notificacoes", "prestacao_perguntas", "prestacao_respostas",
] as const;

/** Conta, por coleção, os documentos antigos sem igrejaId (ignora super admins). */
export async function contarSemIgreja(): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  for (const col of COLECOES_POR_IGREJA) {
    const snap = await getDocs(collection(db, col));
    result[col] = snap.docs.filter(d => semIgreja(col, d.data())).length;
  }
  return result;
}

/** Vincula todos os documentos sem igrejaId à igreja informada. Retorna o total alterado. */
export async function vincularSemIgreja(igrejaId: string): Promise<number> {
  let total = 0;
  for (const col of COLECOES_POR_IGREJA) {
    const snap = await getDocs(collection(db, col));
    const alvos = snap.docs.filter(d => semIgreja(col, d.data()));
    for (let i = 0; i < alvos.length; i += 400) {
      const batch = writeBatch(db);
      alvos.slice(i, i + 400).forEach(d => batch.update(d.ref, { igrejaId }));
      await batch.commit();
    }
    total += alvos.length;
  }
  return total;
}

function semIgreja(col: string, data: Record<string, unknown>): boolean {
  if (data.igrejaId) return false;
  if (col === "users" && normalizeRoles(data).includes("super_admin")) return false;
  return true;
}

// ── CIFRAS ─────────────────────────────────────────────────────────────────────
function mapCifra(d: { data(): Record<string, unknown> | undefined; id: string }): Cifra {
  const data = d.data() ?? {};
  return { ...data, id: d.id, updatedAt: data.updatedAt ? toDate(data.updatedAt) : new Date(0) } as Cifra;
}

export async function getCifra(musicaId: string, equipeId: string): Promise<Cifra | null> {
  const snap = await getDoc(doc(db, "cifras", idCifra(musicaId, equipeId)));
  return snap.exists() ? mapCifra(snap) : null;
}

/** Cifras de uma música (todas as equipes da igreja). */
export async function getCifrasDaMusica(musicaId: string, igrejaId?: string): Promise<Cifra[]> {
  const snap = await getDocs(porIgreja("cifras", igrejaId, where("musicaId", "==", musicaId)));
  return snap.docs.map(mapCifra);
}

/** Cifras de uma equipe (para a estante e a importação). */
export async function getCifrasDaEquipe(equipeId: string, igrejaId?: string): Promise<Cifra[]> {
  const snap = await getDocs(porIgreja("cifras", igrejaId, where("equipeId", "==", equipeId)));
  return snap.docs.map(mapCifra);
}

export type NovaCifra = Pick<Cifra, "musicaId" | "equipeId" | "texto"> &
  Partial<Pick<Cifra, "equipeName" | "igrejaId" | "tom" | "origem">>;

export async function salvarCifra(c: NovaCifra, autor: { uid: string; name: string }) {
  await setDoc(doc(db, "cifras", idCifra(c.musicaId, c.equipeId)), {
    ...clean(c),
    updatedAt: serverTimestamp(),
    updatedBy: autor.uid,
    updatedByName: autor.name,
  });
}

/** Grava várias cifras de uma vez (importação). */
export async function salvarCifrasEmLote(cifras: NovaCifra[], autor: { uid: string; name: string }) {
  for (let i = 0; i < cifras.length; i += 400) {
    const batch = writeBatch(db);
    cifras.slice(i, i + 400).forEach(c => batch.set(doc(db, "cifras", idCifra(c.musicaId, c.equipeId)), {
      ...clean(c), updatedAt: serverTimestamp(), updatedBy: autor.uid, updatedByName: autor.name,
    }));
    await batch.commit();
  }
}

export async function excluirCifra(musicaId: string, equipeId: string) {
  await deleteDoc(doc(db, "cifras", idCifra(musicaId, equipeId)));
}

// ── CONVITES ───────────────────────────────────────────────────────────────────
function novoCodigo(): string {
  const bytes = new Uint8Array(15);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
}

export async function getConvite(codigo: string): Promise<Convite | null> {
  const snap = await getDoc(doc(db, "convites", codigo));
  if (!snap.exists()) return null;
  return { ...snap.data(), id: snap.id, createdAt: toDate(snap.data().createdAt) } as Convite;
}

/** Devolve o código do convite ativo da equipe, criando um se ainda não existir. */
export async function obterConviteDaEquipe(equipe: Equipe, uid: string): Promise<string> {
  if (equipe.conviteId) return equipe.conviteId;
  return renovarConvite(equipe, uid);
}

/** Gera um link novo para a equipe e desativa o anterior. */
export async function renovarConvite(equipe: Equipe, uid: string): Promise<string> {
  const codigo = novoCodigo();
  await setDoc(doc(db, "convites", codigo), clean({
    equipeId: equipe.id, equipeName: equipe.name, igrejaId: equipe.igrejaId,
    ativo: true, createdBy: uid, createdAt: serverTimestamp(),
  }));
  if (equipe.conviteId) {
    await updateDoc(doc(db, "convites", equipe.conviteId), { ativo: false }).catch(() => {});
  }
  await updateDoc(doc(db, "equipes", equipe.id), { conviteId: codigo });
  return codigo;
}

/**
 * Link de cadastro da Comunicação e do Técnico de Som (sem equipe), um por igreja.
 * O código ativo fica em configuracoes/apoio_{igrejaId}. renovar=true gera outro e desativa o anterior.
 */
export async function obterConviteApoio(igrejaId: string, uid: string, renovar = false): Promise<string> {
  const ref = doc(db, "configuracoes", `apoio_${igrejaId}`);
  const snap = await getDoc(ref);
  const atual: string | undefined = snap.exists() ? snap.data().conviteId : undefined;
  if (atual && !renovar) return atual;
  const codigo = novoCodigo();
  await setDoc(doc(db, "convites", codigo), {
    tipo: "apoio", equipeId: "", equipeName: "Comunicação e Som", igrejaId,
    ativo: true, createdBy: uid, createdAt: serverTimestamp(),
  });
  if (atual) await updateDoc(doc(db, "convites", atual), { ativo: false }).catch(() => {});
  await setDoc(ref, { conviteId: codigo, igrejaId });
  return codigo;
}

/** Cadastro pelo link de apoio: a pessoa escolhe Comunicação ou Técnico de Som. */
export async function cadastrarApoioPorConvite(
  dados: { nome: string; email: string; senha: string; telefone?: string },
  papel: "comunicacao" | "tecnico_som",
  convite: Convite,
) {
  const { createUserWithEmailAndPassword, updateProfile } = await import("firebase/auth");
  const { auth } = await import("./firebase");
  const cred = await createUserWithEmailAndPassword(auth, dados.email.trim(), dados.senha);
  await updateProfile(cred.user, { displayName: dados.nome.trim() }).catch(() => {});
  await setDoc(doc(db, "users", cred.user.uid), clean({
    email: dados.email.trim(),
    name: dados.nome.trim(),
    roles: [papel],
    igrejaId: convite.igrejaId,
    telefone: dados.telefone?.trim() || undefined,
    convite: convite.id,
    ativo: true,
    createdAt: serverTimestamp(),
  }));
  return cred.user.uid;
}

/** Técnico de som / comunicação assume (ou deixa) a escala. */
export async function assumirApoioNaEscala(
  escalaId: string, funcao: "som" | "comunicacao", pessoa: { uid: string; name: string } | null,
) {
  const dados = funcao === "som"
    ? { tecnicoSom: pessoa?.name ?? "", tecnicoSomUid: pessoa?.uid ?? "" }
    : { comunicacao: pessoa?.name ?? "", comunicacaoUid: pessoa?.uid ?? "" };
  await updateDoc(doc(db, "escalas", escalaId), dados);
}

/** Usuário logado entra na equipe do convite. */
export async function entrarNaEquipePorConvite(uid: string, convite: Convite) {
  await updateDoc(doc(db, "users", uid), { convite: convite.id });
  await updateDoc(doc(db, "equipes", convite.equipeId), { membros: arrayUnion(uid) });
}

export interface CadastroConvite {
  nome: string;
  email: string;
  senha: string;
  telefone?: string;
  instrumentos: Instrumento[];
  instrumentoPrincipal?: Instrumento;
  estadoCivil?: EstadoCivil;
  celulaNome?: string;
  liderCelulaNome?: string;
  liderCelulaTelefone?: string;
  liderCelulaEmail?: string;
}

/** Músico novo cria a própria conta pelo link e já entra na equipe. */
export async function cadastrarPorConvite(dados: CadastroConvite, convite: Convite) {
  const { createUserWithEmailAndPassword, updateProfile } = await import("firebase/auth");
  const { auth } = await import("./firebase");
  const cred = await createUserWithEmailAndPassword(auth, dados.email.trim(), dados.senha);
  await updateProfile(cred.user, { displayName: dados.nome.trim() }).catch(() => {});
  const principal = dados.instrumentoPrincipal ?? dados.instrumentos[0];
  await setDoc(doc(db, "users", cred.user.uid), clean({
    email: dados.email.trim(),
    name: dados.nome.trim(),
    roles: ["musico"],
    igrejaId: convite.igrejaId,
    telefone: dados.telefone?.trim() || undefined,
    instrumentos: dados.instrumentos.length ? dados.instrumentos : undefined,
    instrumento: principal,
    instrumentoPrincipal: principal,
    estadoCivil: dados.estadoCivil,
    celulaNome: dados.celulaNome?.trim() || undefined,
    liderCelulaNome: dados.liderCelulaNome?.trim() || undefined,
    liderCelulaTelefone: dados.liderCelulaTelefone?.trim() || undefined,
    liderCelulaEmail: dados.liderCelulaEmail?.trim().toLowerCase() || undefined,
    convite: convite.id,
    ativo: true,
    createdAt: serverTimestamp(),
  }));
  await updateDoc(doc(db, "equipes", convite.equipeId), { membros: arrayUnion(cred.user.uid) });
  return cred.user.uid;
}

// ── VOCAL ──────────────────────────────────────────────────────────────────────
export const idVoz = (musicaId: string, equipeId: string) => `${musicaId}__${equipeId}`;

export async function getVoz(musicaId: string, equipeId: string): Promise<Voz | null> {
  const snap = await getDoc(doc(db, "vozes", idVoz(musicaId, equipeId)));
  if (!snap.exists()) return null;
  const d = snap.data();
  return { ...d, id: snap.id, partes: d.partes ?? [], texto: d.texto ?? "", updatedAt: d.updatedAt ? toDate(d.updatedAt) : new Date(0) } as Voz;
}

/** Vozes de todas as músicas de uma equipe (para a estante). */
export async function getVozesDaEquipe(equipeId: string, igrejaId?: string): Promise<Voz[]> {
  const snap = await getDocs(porIgreja("vozes", igrejaId, where("equipeId", "==", equipeId)));
  return snap.docs.map(d => ({ ...d.data(), id: d.id, partes: d.data().partes ?? [], texto: d.data().texto ?? "" } as Voz));
}

export async function salvarVoz(
  v: Pick<Voz, "musicaId" | "equipeId" | "partes" | "texto"> & Partial<Pick<Voz, "equipeName" | "igrejaId">>,
  autor: { uid: string; name: string },
) {
  await setDoc(doc(db, "vozes", idVoz(v.musicaId, v.equipeId)), {
    ...clean(v), updatedAt: serverTimestamp(), updatedBy: autor.uid, updatedByName: autor.name,
  });
}

export async function getAudiosVoz(musicaId: string, equipeId: string, igrejaId?: string): Promise<AudioVoz[]> {
  const snap = await getDocs(porIgreja("vozes_audios", igrejaId, where("vozId", "==", idVoz(musicaId, equipeId))));
  return snap.docs
    .map(d => ({ ...d.data(), id: d.id, createdAt: toDate(d.data().createdAt) } as AudioVoz))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

/** Valor no formato da API REST do Firestore. */
function valorRest(v: unknown): Record<string, unknown> {
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  return { stringValue: String(v) };
}

/**
 * Salva o áudio por um POST HTTPS comum (API REST do Firestore, com o token do usuário,
 * então as regras de segurança valem igual). O canal em tempo real do SDK costuma
 * travar no celular com documentos grandes (~500 KB) e a promessa nunca termina.
 */
export async function salvarAudioVoz(a: Omit<AudioVoz, "id" | "createdAt" | "vozId">): Promise<{ id: string }> {
  const usuario = auth.currentUser;
  if (!usuario) throw new Error("Faça login novamente para salvar o áudio.");
  const token = await usuario.getIdToken();
  const dados: Record<string, unknown> = { ...clean(a), vozId: idVoz(a.musicaId, a.equipeId), createdAt: new Date() };
  const fields = Object.fromEntries(Object.entries(dados).map(([k, v]) => [k, valorRest(v)]));

  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), 60_000);
  try {
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/vozes_audios`,
      { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ fields }), signal: controle.signal },
    );
    if (!resp.ok) {
      if (resp.status === 403) throw Object.assign(new Error("Você não tem permissão para gravar nesta equipe."), { code: "permission-denied" });
      if (resp.status === 413 || resp.status === 400) throw new Error("O áudio ficou grande demais. Grave um trecho mais curto.");
      throw new Error(`Não foi possível salvar o áudio (erro ${resp.status}).`);
    }
    const doc = await resp.json() as { name: string };
    return { id: doc.name.split("/").pop()! };
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new Error("A conexão está lenta e o áudio não foi enviado. Tente de novo.");
    throw e;
  } finally {
    clearTimeout(limite);
  }
}

export async function excluirAudioVoz(id: string) {
  await deleteDoc(doc(db, "vozes_audios", id));
}
