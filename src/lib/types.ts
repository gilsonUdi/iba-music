// ── ROLES ─────────────────────────────────────────────────────────────────────
export type UserRole = "super_admin" | "pastor" | "diretor_musical" | "lider_equipe" | "lider_celula" | "musico" | "comunicacao" | "tecnico_som";

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin:     "Super Admin",
  pastor:          "Pastor",
  diretor_musical: "Diretor Musical",
  lider_equipe:    "Líder de Equipe",
  lider_celula:    "Líder de Célula",
  musico:          "Músico",
  comunicacao:     "Comunicação",
  tecnico_som:     "Técnico de Som",
};

/** Helper — verifica se o usuário possui um determinado papel */
export function hasRole(user: { roles: UserRole[] } | null | undefined, role: UserRole): boolean {
  return user?.roles?.includes(role) ?? false;
}

/** Retorna o label do papel mais alto do usuário (para exibição resumida) */
export function primaryRoleLabel(roles: UserRole[]): string {
  if (roles.includes("super_admin"))     return ROLE_LABELS.super_admin;
  if (roles.includes("pastor"))          return ROLE_LABELS.pastor;
  if (roles.includes("diretor_musical")) return ROLE_LABELS.diretor_musical;
  if (roles.includes("lider_equipe"))    return ROLE_LABELS.lider_equipe;
  if (roles.includes("lider_celula"))    return ROLE_LABELS.lider_celula;
  if (roles.includes("comunicacao") && !roles.includes("musico")) return ROLE_LABELS.comunicacao;
  if (roles.includes("tecnico_som") && !roles.includes("musico")) return ROLE_LABELS.tecnico_som;
  return ROLE_LABELS.musico;
}

// ── IGREJAS ───────────────────────────────────────────────────────────────────
export interface Igreja {
  id: string;
  name: string;
  cidade?: string;
  estado?: string;
  ativo: boolean;
  createdBy?: string;   // quem criou (super admin ou pastor)
  createdAt: Date;
}

// ── INSTRUMENTS ───────────────────────────────────────────────────────────────
export type Instrumento =
  | "violao"
  | "guitarra"
  | "baixo"
  | "bateria"
  | "teclado"
  | "vocal"
  | "saxofone"
  | "trompete"
  | "flauta"
  | "percussao"
  | "outro";

export const INSTRUMENTO_LABELS: Record<Instrumento, string> = {
  violao: "Violão",
  guitarra: "Guitarra",
  baixo: "Baixo",
  bateria: "Bateria",
  teclado: "Teclado",
  vocal: "Vocal",
  saxofone: "Saxofone",
  trompete: "Trompete",
  flauta: "Flauta",
  percussao: "Percussão",
  outro: "Outro",
};

// ── USERS ─────────────────────────────────────────────────────────────────────
export type EstadoCivil = "solteiro" | "casado" | "divorciado" | "viuvo";

export const ESTADO_CIVIL_LABELS: Record<EstadoCivil, string> = {
  solteiro:   "Solteiro(a)",
  casado:     "Casado(a)",
  divorciado: "Divorciado(a)",
  viuvo:      "Viúvo(a)",
};

export interface AppUser {
  uid: string;
  email: string;
  name: string;
  roles: UserRole[];         // array — um usuário pode ter múltiplos papéis
  igrejaId?: string;         // igreja "de casa" (undefined apenas para super_admin)
  igrejasIds?: string[];     // outras igrejas que atende (pastor/diretor musical) — só o super admin define
  // Campos calculados no app (não são gravados):
  igrejaPrincipal?: string;     // igreja "de casa" original
  igrejasDisponiveis?: string[]; // igrejas que pode escolher no seletor
  instrumento?: Instrumento;            // mantido para retrocompat
  instrumentos?: Instrumento[];         // lista completa de instrumentos
  instrumentoPrincipal?: Instrumento;   // instrumento principal (exibição / escalas)
  liderUid?: string;         // UID do líder de célula (legado: quando o líder tinha conta)
  celulaNome?: string;          // nome da célula
  liderCelulaNome?: string;     // nome do líder de célula
  liderCelulaTelefone?: string; // WhatsApp do líder de célula
  liderCelulaEmail?: string;    // e-mail do líder de célula
  telefone?: string;
  estadoCivil?: EstadoCivil;
  senhaTemporaria?: boolean; // true quando o admin cria o usuário — força troca de senha no 1º login
  favoritas?: string[];      // IDs das músicas favoritas
  convite?: string;          // último convite usado para entrar numa equipe
  ativo: boolean;
  createdAt: Date;
}

// ── ESCALA ────────────────────────────────────────────────────────────────────
export type TipoCulto =
  | "domingo" | "quarta" | "especial" | "ensaio"
  | "familia" | "ceia" | "celebracao" | "encontro" | "batismo";

export const CULTO_LABELS: Record<TipoCulto, string> = {
  domingo: "Domingo",
  quarta: "Quarta-Feira",
  especial: "Culto Especial",
  ensaio: "Ensaio",
  familia: "Culto da Família",
  ceia: "Santa Ceia",
  celebracao: "Celebração",
  encontro: "Encontro",
  batismo: "Batismo",
};

/** Tipos de culto que servem para indicar músicas ("indicada para…"). */
export const CULTOS_TEMATICOS: TipoCulto[] = ["familia", "ceia", "celebracao", "encontro", "batismo"];

export interface EscalaMembro {
  uid: string;
  name: string;
  instrumento: Instrumento;
  confirmado: boolean | null; // null = aguardando, true = confirmado, false = recusou
  substitutoDe?: string;      // nome de quem ele está substituindo nesta escala
}

/** Músico que não pode ir indica outro para o lugar dele (só nesta escala). */
export interface Substituicao {
  uid: string;
  name: string;
  instrumento?: Instrumento;
  motivo?: string;
}

/** "elaboracao": data/equipe definidas, ainda montando músicos e músicas. "publicada": concluída. */
export type StatusEscala = "elaboracao" | "publicada";

export const escalaPublicada = (e: Pick<Escala, "status">) => e.status !== "elaboracao";

export interface Escala {
  id: string;
  data: string;          // ISO date string
  tipoCulto: TipoCulto;
  equipeId?: string;     // equipe que irá ministrar
  equipeName?: string;
  membros: EscalaMembro[];
  confirmacoes?: Record<string, boolean>; // uid → confirmou? (cada membro grava só a sua)
  observacoes?: string;
  tecnicoSom?: string;   // técnico de som responsável pela escala
  tecnicoSomUid?: string; // quando o técnico tem conta (ele mesmo assumiu ou foi escolhido)
  comunicacao?: string;  // responsável da comunicação na escala
  comunicacaoUid?: string;
  substituicoes?: Record<string, Substituicao>; // uid de quem saiu → quem entra no lugar
  setlist?: string[];    // IDs das músicas do repertório (legado e estatísticas)
  setlistItens?: SetlistItem[]; // setlist ordenado (repertório + avulsas)
  paletaCores?: string[]; // hex das cores de roupa combinadas
  status?: StatusEscala;  // undefined = publicada (escalas antigas)
  publicadaEm?: Date;
  igrejaId?: string;
  createdBy: string;
  createdAt: Date;
}

/** Item do setlist: música do repertório (musicaId) ou avulsa (só título). */
export interface SetlistItem {
  id: string;            // id único do item no setlist
  musicaId?: string;     // presente quando vem do repertório
  titulo: string;
  artista?: string;
  tom?: string;          // tom usado neste culto (sobrepõe o da música)
  link?: string;         // link de referência para músicas avulsas
  observacao?: string;
  reserva?: boolean;     // música reserva: passa no ensaio, entra se precisar
}

/** Itens do setlist da escala, convertendo o formato antigo (lista de IDs). */
export function itensDoSetlist(escala: Pick<Escala, "setlist" | "setlistItens">): SetlistItem[] {
  if (escala.setlistItens?.length) return escala.setlistItens;
  return (escala.setlist ?? []).map(id => ({ id, musicaId: id, titulo: "" }));
}

// ── REPERTÓRIO ────────────────────────────────────────────────────────────────
export type TomMusical = "C" | "C#" | "D" | "D#" | "E" | "F" | "F#" | "G" | "G#" | "A" | "A#" | "B";
export type MusicaStatus = "pendente" | "aprovada" | "rejeitada";

export interface MusicaVoto {
  pastorUid: string;
  pastorName: string;
  igrejaId?: string;
  pontuacao: number;    // 1–5 estrelas
  comentario?: string;
  votadoEm: Date;
}

/** Tom em que um ministro (líder de equipe) canta a música. */
export interface TomMinistro { nome: string; tom: TomMusical }

export type ClassificacaoMusica = "nova" | "antiga" | "remake";

export const CLASSIFICACAO_LABELS: Record<ClassificacaoMusica, string> = {
  nova: "Nova",
  antiga: "Antiga",
  remake: "Remake",
};

/** Sugestões de estilo musical (o campo aceita outros). */
export const ESTILOS_SUGERIDOS = ["Adoração", "Celebração", "Contemplação", "Congregacional", "Hino", "Kids", "Pop/Rock"];

export interface LinkExterno {
  titulo: string;
  url: string;
}

export interface Musica {
  id: string;
  titulo: string;
  artista: string;
  tom: TomMusical;            // tom usado pela igreja
  tomOriginal?: TomMusical;   // tom da gravação original
  bpm?: number;
  duracaoSeg?: number;        // duração em segundos
  observacoes?: string;       // observações de arranjo
  vsUrl?: string;             // VS / playback desta música
  links?: LinkExterno[];      // arquivos externos (Drive: versões, arranjos próprios)
  estilo?: string;            // estilo musical (Adoração, Celebração, Hino...)
  medley?: boolean;           // é um medley (várias músicas emendadas)
  classificacao?: ClassificacaoMusica; // nova / antiga / remake
  novaDesde?: string;         // data ISO em que foi marcada como Nova (vira Antiga após o prazo)
  originalId?: string;        // remake → música original
  cultos?: TipoCulto[];       // indicada para estes tipos de culto
  tonsMinistros?: Record<string, TomMinistro>; // uid do ministro (líder de equipe) → tom em que ele canta
  letra?: string;
  cifraUrl?: string;
  youtubeUrl?: string;
  spotifyUrl?: string;
  deezerUrl?: string;
  tags?: string[];
  igrejaId?: string;
  ativo: boolean;
  // Aprovação pastoral
  status?: MusicaStatus;          // undefined = aprovada (retrocompat)
  aprovacaoComentario?: string;   // comentário do pastor
  aprovadoPor?: string;           // uid do pastor
  aprovadoEm?: Date;
  votos?: Record<string, MusicaVoto>;   // pastorUid → voto
  mediaVotos?: number;                   // calculado ao fechar votação
  createdBy: string;
  createdAt: Date;
}

// ── NOTIFICAÇÕES ──────────────────────────────────────────────────────────────
export type NotificacaoTipo = "aviso" | "escala" | "ensaio" | "urgente" | "substituicao";

export interface Notificacao {
  id: string;
  titulo: string;
  mensagem: string;
  tipo: NotificacaoTipo;
  destinatarios: "todos" | string[]; // "todos" ou array de UIDs
  lidos: string[];                   // UIDs de quem leu
  igrejaId?: string;
  createdBy: string;
  createdAt: Date;
}

// ── EQUIPES ───────────────────────────────────────────────────────────────────
export interface Equipe {
  id: string;
  name: string;
  descricao?: string;
  liderId?: string;    // opcional: a equipe pode estar sem líder
  liderName?: string;
  membros: string[];   // array de UIDs dos músicos
  cifraUrl?: string;   // Google Docs com todas as cifras da equipe
  vsUrl?: string;      // OneDrive com os VS (playbacks/stems) da equipe
  cor?: string;        // cor identificadora da equipe (hex)
  conviteId?: string;  // código do convite ativo (link de cadastro na equipe)
  igrejaId?: string;
  ativo: boolean;
  createdBy: string;
  createdAt: Date;
}

// ── PRESTAÇÃO DE CONTAS ───────────────────────────────────────────────────────
export type TipoPergunta = "texto" | "escala" | "sim_nao" | "multipla_escolha";

export interface OpcaoPergunta {
  id: string;
  label: string;
}

export type PublicoAlvoPergunta = "todos" | "casados" | "solteiros";

export const PUBLICO_ALVO_LABELS: Record<PublicoAlvoPergunta, string> = {
  todos:    "Para todos",
  casados:  "Apenas casados",
  solteiros: "Apenas solteiros",
};

export interface PrestacaoPergunta {
  id: string;
  texto: string;
  tipo: TipoPergunta;
  opcoes?: OpcaoPergunta[];
  obrigatoria: boolean;
  publicoAlvo?: PublicoAlvoPergunta; // undefined = "todos" (retrocompat)
  igrejaId?: string;
  ordem: number;
  ativa: boolean;
  createdBy: string;
  createdAt: Date;
}

export interface PrestacaoResposta {
  id: string;             // formato: {uid}_{YYYY-MM}
  uid: string;            // UID do músico
  musicoName: string;
  liderUid: string;       // UID do líder de célula que pode ver (quando ele tem conta)
  igrejaId?: string;      // o pastor da igreja vê as respostas
  mes: string;            // formato: YYYY-MM
  respostas: Record<string, string | number | string[]>; // perguntaId → resposta
  enviadoEm: Date;
}

// Controle mensal de quem respondeu
export interface PrestacaoControle {
  id: string;             // formato: YYYY-MM
  mes: string;
  responderam: string[];  // UIDs
  totalMusicos: number;
  prazo: string;          // ISO date (sempre dia 15)
  aberto: boolean;
}

// ── REPERTÓRIO DA EQUIPE ──────────────────────────────────────────────────────
export interface RepertorioEquipe {
  id: string;          // equipeId (um por equipe)
  equipeId: string;
  equipeName?: string;
  igrejaId: string;
  musicaIds: string[]; // IDs de músicas aprovadas selecionadas
  updatedAt: Date;
  createdAt: Date;
}

// ── CONFIGURAÇÕES ─────────────────────────────────────────────────────────────
export interface ConfigRepertorio {
  /** true = líderes podem cadastrar músicas já aprovadas (carga inicial do repertório) */
  liberacaoDireta: boolean;
  /** meses até uma música "Nova" passar a ser "Antiga" */
  mesesNova: number;
  /** avisar no setlist quando a música foi tocada há menos dias que isto */
  diasRepeticao: number;
}

export const CONFIG_REPERTORIO_PADRAO: ConfigRepertorio = { liberacaoDireta: false, mesesNova: 6, diasRepeticao: 30 };

// ── PALETAS DE CORES (modelos salvos) ─────────────────────────────────────────
export interface PaletaModelo {
  id: string;
  nome: string;
  cores: string[];
  igrejaId?: string;
  createdBy: string;
}

// ── HELPERS DE DURAÇÃO ────────────────────────────────────────────────────────
/** 270 → "4:30" */
export function formatarDuracao(seg?: number): string {
  if (!seg && seg !== 0) return "";
  const m = Math.floor(seg / 60);
  const s = Math.round(seg % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** "4:30" → 270 ; "4" → 240 ; inválido → undefined */
export function lerDuracao(txt: string): number | undefined {
  const t = txt.trim();
  if (!t) return undefined;
  const m = t.match(/^(\d{1,2})(?::(\d{1,2}))?$/);
  if (!m) return undefined;
  return Number(m[1]) * 60 + Number(m[2] ?? 0);
}

// ── CIFRAS (uma por música e por equipe) ──────────────────────────────────────
export interface Cifra {
  id: string;            // `${musicaId}__${equipeId}`
  musicaId: string;
  equipeId: string;
  equipeName?: string;
  igrejaId?: string;
  texto: string;         // mapa da música (seções, acordes, marcas de tempo)
  tom?: string;          // tom desta versão (ex.: "D", "D#-")
  origem?: string;       // de onde veio (ex.: "Google Docs · Cifra EQ - D")
  updatedAt: Date;
  updatedBy: string;
  updatedByName?: string;
}

export const idCifra = (musicaId: string, equipeId: string) => `${musicaId}__${equipeId}`;

// ── CONVITES (link para o músico se cadastrar direto na equipe) ───────────────
export interface Convite {
  id: string;          // código aleatório que vai no link
  tipo?: "equipe" | "apoio"; // apoio = cadastro de Comunicação e Técnico de Som (sem equipe)
  equipeId: string;
  equipeName: string;
  igrejaId?: string;
  ativo: boolean;
  createdBy: string;
  createdAt: Date;
}

// ── VOCAL (divisão de vozes por música e por equipe) ──────────────────────────
export interface ParteVoz {
  nome: string;        // "1ª voz", "Soprano", "Contralto"...
  cantores?: string;   // quem canta (texto livre)
}

export interface Voz {
  id: string;          // `${musicaId}__${equipeId}`
  musicaId: string;
  equipeId: string;
  equipeName?: string;
  igrejaId?: string;
  partes: ParteVoz[];
  texto: string;       // divisão por seção (mesmo formato do mapa: "R: 1ª Ana · 2ª Paula")
  updatedAt: Date;
  updatedBy: string;
  updatedByName?: string;
}

/** Áudio curto (até 30 s) de uma voz, guardado no próprio banco. */
export interface AudioVoz {
  id: string;
  vozId: string;       // `${musicaId}__${equipeId}`
  musicaId: string;
  equipeId: string;
  igrejaId?: string;
  parte: string;       // nome da voz ("1ª voz"...)
  secao?: string;      // trecho ("Refrão", "Ponte"...)
  audio: string;       // data URL (base64)
  mime: string;
  duracaoSeg: number;
  createdBy: string;
  createdByName?: string;
  createdAt: Date;
}

export const PARTES_PADRAO: ParteVoz[] = [{ nome: "1ª voz" }, { nome: "2ª voz" }, { nome: "3ª voz" }];
export const LIMITE_AUDIO_SEG = 30;

/**
 * Músicos precisam ter os dados do líder de célula (nome e WhatsApp; e-mail é opcional).
 * Pastor, diretor e super admin não passam por essa exigência.
 */
export function precisaDadosCelula(u: Pick<AppUser, "roles" | "liderCelulaNome" | "liderCelulaTelefone">): boolean {
  const roles = u.roles ?? [];
  if (roles.some(r => r === "super_admin" || r === "pastor" || r === "diretor_musical")) return false;
  if (!roles.some(r => r === "musico" || r === "lider_equipe")) return false;
  return !u.liderCelulaNome?.trim() || !u.liderCelulaTelefone?.trim();
}

// ── Visibilidade das escalas ───────────────────────────────────────────────────
export const PAPEIS_APOIO: UserRole[] = ["comunicacao", "tecnico_som"];

/** Perfil de apoio (Comunicação / Técnico de Som): só as escalas publicadas, sem editar. */
export function ehSoApoio(roles: UserRole[] = []): boolean {
  return roles.some(r => PAPEIS_APOIO.includes(r))
    && !roles.some(r => ["super_admin", "pastor", "diretor_musical", "lider_equipe", "musico"].includes(r));
}

/**
 * Escalas que o usuário enxerga:
 * - pastor, diretor e super admin: todas;
 * - comunicação e técnico de som: todas as publicadas;
 * - líder de equipe: as das equipes que lidera e as em que está escalado;
 * - músico: só as em que está escalado.
 */
export function escalasVisiveis<E extends Pick<Escala, "membros" | "equipeId" | "status" | "tecnicoSomUid" | "comunicacaoUid">>(
  escalas: E[],
  user: Pick<AppUser, "uid" | "roles"> | null | undefined,
  equipesLideradas: string[] = [],
): E[] {
  if (!user) return [];
  const roles = user.roles ?? [];
  if (roles.some(r => r === "super_admin" || r === "pastor" || r === "diretor_musical")) return escalas;
  const lidera = new Set(roles.includes("lider_equipe") ? equipesLideradas : []);
  const apoio = roles.some(r => PAPEIS_APOIO.includes(r));
  return escalas.filter(e =>
    e.membros.some(m => m.uid === user.uid)
    || e.tecnicoSomUid === user.uid || e.comunicacaoUid === user.uid
    || (!!e.equipeId && lidera.has(e.equipeId))
    || (apoio && escalaPublicada(e)));
}
