"use client";

import { useEffect, useState } from "react";
import { EsqueletoLista } from "@/components/ui/Esqueleto";
import { useAuth } from "@/hooks/useAuth";
import { getAllUsers, updateUser, getEquipes, updateEquipe, getIgrejas, definirEquipesDoMusico } from "@/lib/firestore";
import type { Igreja } from "@/lib/types";
import type { Equipe } from "@/lib/types";
import { registerUser } from "@/lib/auth";
import {
  INSTRUMENTO_LABELS, ROLE_LABELS, ESTADO_CIVIL_LABELS, primaryRoleLabel,
  type AppUser, type Instrumento, type UserRole, type EstadoCivil,
} from "@/lib/types";
import { toast } from "sonner";
import Sheet from "@/components/ui/Sheet";
import { mensagemErro } from "@/lib/errors";
import CamposCelula from "@/components/celula/CamposCelula";
import LinkApoio from "@/components/convite/LinkApoio";
import {
  Users, Users2, Plus, Search, Pencil, ToggleLeft, ToggleRight, X, Mail, Phone, UserCheck, Star,
} from "lucide-react";
import clsx from "clsx";

const ALL_ROLES: UserRole[] = ["pastor", "diretor_musical", "lider_equipe", "lider_celula", "musico", "comunicacao", "tecnico_som"];
// Roles que o Diretor Musical pode atribuir (não pode criar pastor nem outro diretor)
const ROLES_DIRETOR: UserRole[] = ["lider_equipe", "lider_celula", "musico", "comunicacao", "tecnico_som"];

const ROLE_COLORS: Record<UserRole, string> = {
  super_admin:     "bg-orange-100 text-orange-700",
  pastor:          "bg-red-100 text-red-700",
  diretor_musical: "bg-indigo-100 text-indigo-700",
  lider_equipe:    "bg-blue-100 text-blue-700",
  lider_celula:    "bg-purple-100 text-purple-700",
  musico:          "bg-gray-100 text-gray-600",
  comunicacao:     "bg-teal-100 text-teal-700",
  tecnico_som:     "bg-cyan-100 text-cyan-700",
};

interface FormData {
  name: string;
  email: string;
  password: string;
  roles: UserRole[];
  instrumentos: Instrumento[];
  instrumentoPrincipal: Instrumento | "";
  liderUid: string;
  celulaNome: string;
  liderCelulaNome: string;
  liderCelulaTelefone: string;
  liderCelulaEmail: string;
  telefone: string;
  estadoCivil: EstadoCivil | "";
  igrejasIds: string[]; // outras igrejas que atende (pastor/diretor) — só super admin edita
  equipes: string[];    // equipes de que o músico faz parte (pode ser mais de uma)
}

const EMPTY: FormData = {
  name: "", email: "", password: "",
  roles: ["musico"],
  instrumentos: [], instrumentoPrincipal: "", liderUid: "", telefone: "",
  celulaNome: "", liderCelulaNome: "", liderCelulaTelefone: "", liderCelulaEmail: "",
  estadoCivil: "",
  equipes: [],
  igrejasIds: [],
};

export default function MembrosPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<AppUser[]>([]);
  const [minhaEquipe, setMinhaEquipe] = useState<Equipe | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [form, setForm] = useState<FormData>(EMPTY);
  const [igrejas, setIgrejas] = useState<Igreja[]>([]);
  const ehSuperAdmin = !!user?.roles?.includes("super_admin");
  // Pastor e diretor musical podem atender várias igrejas
  const atendeVarias = form.roles.includes("pastor") || form.roles.includes("diretor_musical");

  useEffect(() => {
    if (ehSuperAdmin) getIgrejas().then(setIgrejas).catch(() => setIgrejas([]));
  }, [ehSuperAdmin]);
  const [saving, setSaving] = useState(false);
  const [filterRole, setFilterRole] = useState<string>("todos");
  const [filterEquipe, setFilterEquipe] = useState<string>("todas"); // "todas" | "sem" | id da equipe
  const [equipesIgreja, setEquipesIgreja] = useState<Equipe[]>([]);
  /** Equipes de que o membro faz parte (como músico ou líder). */
  const equipesDo = (uid: string) => equipesIgreja.filter(e => e.membros?.includes(uid) || e.liderId === uid);

  async function loadUsers() {
    setLoading(true);
    try {
      const [data, equipes] = await Promise.all([
        getAllUsers(user?.igrejaId),
        getEquipes(user?.igrejaId),
      ]);
      setUsers(data);
      setEquipesIgreja(equipes.filter(e => e.ativo !== false));
      // Líder de equipe: descobre qual equipe ele lidera
      if (user?.roles?.includes("lider_equipe") && !user?.roles?.includes("pastor")) {
        const eq = equipes.find(e => e.liderId === user.uid) ?? null;
        setMinhaEquipe(eq);
      }
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao carregar os membros"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadUsers(); }, []);

  function openNew() {
    setEditingUser(null);
    setForm(EMPTY);
    setShowModal(true);
  }

  function openEdit(u: AppUser) {
    setEditingUser(u);
    const instrs = u.instrumentos?.length
      ? u.instrumentos
      : u.instrumento ? [u.instrumento] : [];
    setForm({
      name: u.name,
      email: u.email,
      password: "",
      roles: u.roles,
      instrumentos: instrs,
      instrumentoPrincipal: u.instrumentoPrincipal ?? u.instrumento ?? "",
      liderUid: u.liderUid ?? "",
      igrejasIds: u.igrejasIds ?? [],
      celulaNome: u.celulaNome ?? "",
      liderCelulaNome: u.liderCelulaNome ?? "",
      liderCelulaTelefone: u.liderCelulaTelefone ?? "",
      liderCelulaEmail: u.liderCelulaEmail ?? "",
      telefone: u.telefone ?? "",
      estadoCivil: u.estadoCivil ?? "",
      equipes: equipesIgreja.filter(e => e.membros?.includes(u.uid)).map(e => e.id),
    });
    setShowModal(true);
  }

  function toggleInstrumento(instr: Instrumento) {
    setForm(f => {
      const has = f.instrumentos.includes(instr);
      const novos = has ? f.instrumentos.filter(i => i !== instr) : [...f.instrumentos, instr];
      // se removeu o principal, limpa
      const principal = has && f.instrumentoPrincipal === instr ? "" : f.instrumentoPrincipal;
      // se só tem um, define como principal automaticamente
      const autoP = novos.length === 1 ? novos[0] : principal;
      return { ...f, instrumentos: novos, instrumentoPrincipal: autoP };
    });
  }

  function toggleRole(role: UserRole) {
    setForm(f => {
      const has = f.roles.includes(role);
      if (has && f.roles.length === 1) return f; // mínimo 1 role
      return {
        ...f,
        roles: has ? f.roles.filter(r => r !== role) : [...f.roles, role],
      };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || form.name.length < 2) { toast.error("Nome obrigatório (mínimo 2 caracteres)"); return; }
    if (!form.email) { toast.error("E-mail inválido"); return; }
    if (form.roles.length === 0) { toast.error("Selecione ao menos um cargo"); return; }

    setSaving(true);
    try {
      const principal = (form.instrumentoPrincipal || form.instrumentos[0]) as Instrumento | undefined;
      const extras = {
        instrumento: principal,
        instrumentos: form.instrumentos.length > 0 ? form.instrumentos : undefined,
        instrumentoPrincipal: principal,
        telefone: form.telefone || undefined,
        estadoCivil: form.estadoCivil || undefined,
        celulaNome: form.celulaNome.trim() || undefined,
        liderCelulaNome: form.liderCelulaNome.trim() || undefined,
        liderCelulaTelefone: form.liderCelulaTelefone.trim() || undefined,
        liderCelulaEmail: form.liderCelulaEmail.trim().toLowerCase() || undefined,
      };
      if (editingUser) {
        await updateUser(editingUser.uid, {
          name: form.name,
          roles: form.roles,
          liderUid: form.liderUid || undefined,
          ...extras,
          // só o super admin define as igrejas atendidas (a "de casa" não entra na lista)
          ...(ehSuperAdmin ? { igrejasIds: atendeVarias ? form.igrejasIds.filter(id => id !== editingUser.igrejaId) : [] } : {}),
        });
        await sincronizarEquipes(editingUser.uid);
        toast.success("Membro atualizado!");
      } else {
        if (!form.password || form.password.length < 6) { toast.error("Senha obrigatória (mínimo 6 caracteres)"); setSaving(false); return; }
        const igrejasExtras = ehSuperAdmin && atendeVarias ? form.igrejasIds.filter(id => id !== user?.igrejaId) : [];
        const newUser = await registerUser(form.email, form.password, form.name, form.roles, form.liderUid || undefined, user?.igrejaId,
          igrejasExtras.length ? { ...extras, igrejasIds: igrejasExtras } : extras);
        // Lider de equipe: adiciona automaticamente à sua equipe
        if (minhaEquipe && !user?.roles?.includes("pastor")) {
          await updateEquipe(minhaEquipe.id, {
            membros: [...minhaEquipe.membros, newUser.uid],
          });
          setMinhaEquipe(prev => prev ? { ...prev, membros: [...prev.membros, newUser.uid] } : prev);
        }
        await sincronizarEquipes(newUser.uid);
        toast.success("Membro cadastrado!");
      }
      setShowModal(false);
      await loadUsers();
    } catch (e: unknown) {
      toast.error(mensagemErro(e, "Erro ao salvar membro"));
    } finally {
      setSaving(false);
    }
  }

  /** Pastor/diretor: aplica as equipes marcadas no formulário (entra nas novas, sai das desmarcadas). */
  async function sincronizarEquipes(uid: string) {
    if (!(isPastor || isDiretor)) return;
    const atuais = equipesIgreja.filter(e => e.membros?.includes(uid)).map(e => e.id);
    const entrar = form.equipes.filter(id => !atuais.includes(id));
    const sair = atuais.filter(id => !form.equipes.includes(id));
    if (entrar.length || sair.length) await definirEquipesDoMusico(uid, entrar, sair);
  }

  async function toggleAtivo(u: AppUser) {
    try {
      await updateUser(u.uid, { ativo: !u.ativo });
      toast.success(u.ativo ? "Membro desativado" : "Membro ativado");
      await loadUsers();
    } catch (e) {
      toast.error(mensagemErro(e, "Erro ao alterar o membro"));
    }
  }

  const isPastor = user?.roles?.includes("pastor") || ehSuperAdmin;
  const isDiretor = user?.roles?.includes("diretor_musical") && !isPastor;
  const isLiderEquipe = user?.roles?.includes("lider_equipe") && !isPastor && !isDiretor;
  const canManage = isPastor || isDiretor || isLiderEquipe;
  const isOnlyMusico = !isPastor && !isDiretor && !isLiderEquipe && !user?.roles?.includes("lider_celula");

  // Lider de equipe vê apenas os membros da sua equipe
  const usersVisiveis = isLiderEquipe && minhaEquipe
    ? users.filter(u => minhaEquipe.membros.includes(u.uid) || u.uid === user?.uid)
    : users;

  // Líder de Célula disponíveis para associar ao músico
  const lideresCelula = users.filter(u => u.roles.includes("lider_celula"));

  const filtered = usersVisiveis.filter(u => {
    const matchSearch =
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase());
    const matchRole = filterRole === "todos" || u.roles.includes(filterRole as UserRole);
    // um músico em várias equipes aparece no filtro de cada uma delas
    const eqs = equipesDo(u.uid);
    const matchEquipe = filterEquipe === "todas" || (filterEquipe === "sem" ? eqs.length === 0 : eqs.some(e => e.id === filterEquipe));
    return matchSearch && matchRole && matchEquipe;
  });

  if (isOnlyMusico) {
    return (
      <div className="max-w-2xl mx-auto card p-8 text-center text-gray-500">
        Você não tem permissão para acessar esta página.
      </div>
    );
  }

  // Roles disponíveis por nível de acesso
  const rolesDisponiveis: UserRole[] = isPastor
    ? ALL_ROLES
    : isDiretor
    ? ROLES_DIRETOR
    : ["musico"];

  const showsInstrumento = form.roles.includes("musico");
  const showsLider = form.roles.includes("musico");

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Users size={24} className="text-primary-500" /> Membros
          </h1>
          <p className="text-gray-500 mt-1">
            {usersVisiveis.filter(u => u.ativo).length} membros ativos
            {isLiderEquipe && minhaEquipe && (
              <span className="ml-2 text-xs text-primary-500">· {minhaEquipe.name}</span>
            )}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {(isPastor || isDiretor) && user?.igrejaId && (
            <LinkApoio igrejaId={user.igrejaId} uid={user.uid} />
          )}
          {canManage && (
            <button onClick={openNew} className="btn-primary flex items-center gap-2">
              <Plus size={16} /> Novo Membro
            </button>
          )}
        </div>
      </div>

      {/* Filtros */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-0 basis-56">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por nome ou e-mail..."
            className="input pl-9"
          />
        </div>
        <select value={filterRole} onChange={e => setFilterRole(e.target.value)} className="input w-auto">
          <option value="todos">Todos os cargos</option>
          {ALL_ROLES.map(r => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </select>
      </div>

      {/* Filtro por equipe */}
      {equipesIgreja.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" role="group" aria-label="Equipe">
          {[{ id: "todas", name: "Todas as equipes" }, ...equipesIgreja.filter(e => e.ativo !== false), { id: "sem", name: "Sem equipe" }].map(e => {
            const ativo = filterEquipe === e.id;
            const n = e.id === "todas" ? usersVisiveis.length
              : e.id === "sem" ? usersVisiveis.filter(u => equipesDo(u.uid).length === 0).length
              : usersVisiveis.filter(u => equipesDo(u.uid).some(x => x.id === e.id)).length;
            return (
              <button key={e.id} onClick={() => setFilterEquipe(ativo && e.id !== "todas" ? "todas" : e.id)} aria-pressed={ativo}
                className={clsx("shrink-0 px-3 py-1.5 rounded-xl text-sm font-medium border transition-colors whitespace-nowrap",
                  ativo ? "bg-primary-500 text-white border-primary-500" : "bg-white/5 text-gray-600 border-white/10 hover:bg-white/10")}>
                {e.name} <span className="ml-0.5 opacity-70 text-xs">{n}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Tabela */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-3"><EsqueletoLista itens={5} /></div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-gray-400">Nenhum membro encontrado</div>
        ) : (
          <>
          {/* Celular: cartões */}
          <div className="sm:hidden divide-y divide-white/5">
            {filtered.map(u => {
              const lider = lideresCelula.find(l => l.uid === u.liderUid);
              const nomeLider = u.liderCelulaNome || lider?.name;
              return (
                <div key={u.uid} className="p-4 flex gap-3">
                  <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center shrink-0">
                    <span className="text-primary-700 font-semibold text-sm">{u.name[0]}</span>
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-gray-900 truncate">{u.name}</p>
                        <p className="text-xs text-gray-400 truncate">{u.email}</p>
                        {u.telefone && <p className="text-xs text-gray-400 flex items-center gap-1"><Phone size={10} /> {u.telefone}</p>}
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button onClick={() => openEdit(u)} className="p-2 text-gray-400 hover:text-primary-500 rounded-lg" aria-label={`Editar ${u.name}`}>
                            <Pencil size={15} />
                          </button>
                          {isPastor && (
                            <button onClick={() => toggleAtivo(u)} className="p-2 text-gray-400 rounded-lg" aria-label={u.ativo ? "Desativar" : "Ativar"}>
                              {u.ativo ? <ToggleRight size={18} className="text-green-500" /> : <ToggleLeft size={18} />}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {!u.ativo && <span className="badge text-xs bg-gray-100 text-gray-400">Inativo</span>}
                      {u.roles.map(r => <span key={r} className={`badge text-xs ${ROLE_COLORS[r]}`}>{ROLE_LABELS[r]}</span>)}
                      {(u.instrumentos?.length ? u.instrumentos : u.instrumento ? [u.instrumento] : []).map(i => (
                        <span key={i} className="badge text-xs bg-gray-100 text-gray-500">{INSTRUMENTO_LABELS[i]}</span>
                      ))}
                    </div>
                    {equipesDo(u.uid).length > 0 && (
                      <p className="text-xs text-gray-500 flex items-center gap-1 flex-wrap">
                        <Users2 size={12} className="text-primary-500" />
                        {equipesDo(u.uid).map(e => e.name).join(" · ")}
                      </p>
                    )}
                    {nomeLider && (
                      <p className="text-xs text-gray-500 flex items-center gap-1">
                        <UserCheck size={12} className="text-primary-500" /> {nomeLider}{u.celulaNome && ` · ${u.celulaNome}`}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {/* Tablet/desktop: tabela */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Nome</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Cargo e instrumento</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Equipes</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Líder de Célula</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
                  {canManage && <th className="px-4 py-3" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map(u => {
                  const lider = lideresCelula.find(l => l.uid === u.liderUid);
                  const nomeLider = u.liderCelulaNome || lider?.name;
                  return (
                    <tr key={u.uid} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center shrink-0">
                            <span className="text-primary-700 font-semibold text-xs">{u.name[0]}</span>
                          </div>
                          <div className="min-w-0 max-w-[16rem]">
                            <p className="font-medium text-gray-900">{u.name}</p>
                            <p className="text-xs text-gray-400 flex items-center gap-1 break-all">
                              <Mail size={10} className="shrink-0" /> {u.email}
                            </p>
                            {u.telefone && (
                              <p className="text-xs text-gray-400 flex items-center gap-1">
                                <Phone size={10} /> {u.telefone}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1 max-w-[13rem]">
                          {u.roles.map(r => (
                            <span key={r} className={`badge text-xs whitespace-nowrap ${ROLE_COLORS[r]}`}>{ROLE_LABELS[r]}</span>
                          ))}
                          {(u.instrumentos?.length ? u.instrumentos : u.instrumento ? [u.instrumento] : []).map(i => (
                            <span key={i} className={clsx("badge text-xs whitespace-nowrap", i === (u.instrumentoPrincipal ?? u.instrumento) ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-500")}>
                              {INSTRUMENTO_LABELS[i]}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {equipesDo(u.uid).length ? (
                          <div className="flex flex-wrap gap-1 max-w-[11rem]">
                            {equipesDo(u.uid).map(e => (
                              <span key={e.id} className="badge text-xs bg-primary-50 text-primary-600 whitespace-nowrap"
                                style={e.cor ? { backgroundColor: `${e.cor}22`, color: e.cor } : undefined}>
                                {e.name}{e.liderId === u.uid && " ★"}
                              </span>
                            ))}
                          </div>
                        ) : <span className="text-gray-400">—</span>}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {nomeLider ? (
                          <div>
                            <span className="flex items-center gap-1">
                              <UserCheck size={13} className="text-primary-500" />
                              {nomeLider.split(" ")[0]}
                            </span>
                            {u.celulaNome && <p className="text-xs text-gray-400">{u.celulaNome}</p>}
                          </div>
                        ) : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`badge ${u.ativo ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-400"}`}>
                          {u.ativo ? "Ativo" : "Inativo"}
                        </span>
                      </td>
                      {canManage && (
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 justify-end">
                            <button
                              onClick={() => openEdit(u)}
                              className="p-1.5 text-gray-400 hover:text-primary-500 hover:bg-primary-50 rounded-lg transition-colors"
                            >
                              <Pencil size={14} />
                            </button>
                            {isPastor && (
                              <button
                                onClick={() => toggleAtivo(u)}
                                className="p-1.5 text-gray-400 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition-colors"
                              >
                                {u.ativo
                                  ? <ToggleRight size={16} className="text-green-500" />
                                  : <ToggleLeft size={16} />}
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <Sheet aberto onFechar={() => setShowModal(false)} className="sm:max-w-lg">
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <h2 className="font-bold text-gray-900 text-lg">
            {editingUser ? "Editar Membro" : "Novo Membro"}
          </h2>
          <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Aviso lider de equipe */}
          {isLiderEquipe && minhaEquipe && !editingUser && (
            <div className="bg-primary-50 border border-primary-100 rounded-2xl px-4 py-3 text-sm text-primary-700 flex items-center gap-2">
              <Users2 size={15} className="shrink-0" />
              Este membro será adicionado automaticamente à <strong>{minhaEquipe.name}</strong>
            </div>
          )}
          {/* Nome */}
          <div>
            <label className="label">Nome completo</label>
            <input
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              className="input"
              placeholder="João da Silva"
            />
          </div>

          {/* Email */}
          <div>
            <label className="label">E-mail</label>
            <input
              value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              type="email"
              className="input"
              disabled={!!editingUser}
              placeholder="joao@email.com"
            />
          </div>

          {/* Senha (apenas novo) */}
          {!editingUser && (
            <div>
              <label className="label">Senha</label>
              <input
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                type="password"
                className="input"
                placeholder="Mínimo 6 caracteres"
              />
            </div>
          )}

          {/* Telefone */}
          <div>
            <label className="label">Telefone</label>
            <input
              value={form.telefone}
              onChange={e => setForm(f => ({ ...f, telefone: e.target.value }))}
              className="input"
              placeholder="(11) 99999-9999"
            />
          </div>

          {/* Estado Civil */}
          <div>
            <label className="label">Estado Civil</label>
            <select
              value={form.estadoCivil}
              onChange={e => setForm(f => ({ ...f, estadoCivil: e.target.value as EstadoCivil | "" }))}
              className="input"
            >
              <option value="">Não informado</option>
              {(Object.entries(ESTADO_CIVIL_LABELS) as [EstadoCivil, string][]).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </div>

          {/* Cargos (multi-select checkboxes) */}
          <div>
            <label className="label">Cargos</label>
            <p className="text-xs text-gray-400 mb-2">Uma pessoa pode acumular mais de um cargo</p>
            <div className="grid grid-cols-2 gap-2">
              {rolesDisponiveis.map(role => (
                <label
                  key={role}
                  className={clsx(
                    "flex items-center gap-2.5 p-3 rounded-2xl border cursor-pointer transition-all select-none",
                    form.roles.includes(role)
                      ? "border-primary-300 bg-primary-50"
                      : "border-gray-100 bg-gray-50 hover:border-gray-200"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={form.roles.includes(role)}
                    onChange={() => toggleRole(role)}
                    className="accent-primary-500"
                  />
                  <span className="text-sm font-medium text-gray-700">{ROLE_LABELS[role]}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Instrumentos (se músico) */}
          {showsInstrumento && (
            <div>
              <label className="label">Instrumentos</label>
              <p className="text-xs text-gray-400 mb-2">Selecione todos que toca. Clique em ★ para definir o principal.</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.entries(INSTRUMENTO_LABELS) as [Instrumento, string][]).map(([v, l]) => {
                  const sel = form.instrumentos.includes(v);
                  const isPrincipal = form.instrumentoPrincipal === v;
                  return (
                    <div
                      key={v}
                      className={clsx(
                        "flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-all select-none",
                        sel ? "border-primary-300 bg-primary-50" : "border-gray-100 bg-gray-50 hover:border-gray-200"
                      )}
                      onClick={() => toggleInstrumento(v)}
                    >
                      <input type="checkbox" readOnly checked={sel} className="accent-primary-500 w-4 h-4 pointer-events-none" />
                      <span className="text-sm text-gray-700 flex-1">{l}</span>
                      {sel && (
                        <button
                          type="button"
                          onClick={e => { e.stopPropagation(); setForm(f => ({ ...f, instrumentoPrincipal: v })); }}
                          title="Definir como principal"
                          className={clsx("transition-colors", isPrincipal ? "text-amber-500" : "text-gray-300 hover:text-amber-400")}
                        >
                          <Star size={13} fill={isPrincipal ? "currentColor" : "none"} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {form.instrumentos.length > 1 && !form.instrumentoPrincipal && (
                <p className="text-xs text-amber-600 mt-1.5">Clique em ★ para definir o instrumento principal</p>
              )}
              {form.instrumentoPrincipal && (
                <p className="text-xs text-primary-600 mt-1.5">Principal: {INSTRUMENTO_LABELS[form.instrumentoPrincipal as Instrumento]}</p>
              )}
            </div>
          )}

          {/* Igrejas atendidas (pastor/diretor) — só o super admin vê */}
          {ehSuperAdmin && atendeVarias && igrejas.length > 1 && (
            <fieldset className="rounded-2xl border border-white/10 p-3 space-y-2">
              <legend className="px-1 text-sm font-semibold text-gray-700">Igrejas que atende</legend>
              <p className="text-xs text-gray-400">A igreja de casa já vale. Marque as outras em que esta pessoa também serve.</p>
              <div className="flex flex-wrap gap-2">
                {igrejas.map(ig => {
                  const casa = ig.id === (editingUser ? editingUser.igrejaId : user?.igrejaId);
                  const marcada = casa || form.igrejasIds.includes(ig.id);
                  return (
                    <button key={ig.id} type="button" disabled={casa}
                      onClick={() => setForm(f => ({
                        ...f,
                        igrejasIds: f.igrejasIds.includes(ig.id) ? f.igrejasIds.filter(x => x !== ig.id) : [...f.igrejasIds, ig.id],
                      }))}
                      className={clsx("px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
                        marcada ? "bg-primary-500 text-white" : "bg-white/5 text-gray-600 hover:bg-white/10",
                        casa && "opacity-80 cursor-default")}>
                      {ig.name}{casa && " · casa"}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {/* Equipes (pastor/diretor): o músico pode estar em várias */}
          {(isPastor || isDiretor) && (form.roles.includes("musico") || form.roles.includes("lider_equipe")) && equipesIgreja.length > 0 && (
            <fieldset className="rounded-2xl border border-white/10 p-3 space-y-2">
              <legend className="px-1 text-sm font-semibold text-gray-700">Equipes</legend>
              <p className="text-xs text-gray-400">Pode marcar mais de uma. Ele só não pode ser escalado em duas equipes no mesmo dia.</p>
              <div className="flex flex-wrap gap-2">
                {equipesIgreja.map(e => {
                  const marcado = form.equipes.includes(e.id);
                  return (
                    <button key={e.id} type="button"
                      onClick={() => setForm(f => ({ ...f, equipes: marcado ? f.equipes.filter(x => x !== e.id) : [...f.equipes, e.id] }))}
                      aria-pressed={marcado}
                      className={clsx("px-3 py-1.5 rounded-xl text-xs font-medium border transition-all",
                        marcado ? "bg-primary-500 text-white border-primary-500" : "bg-white/5 text-gray-600 border-white/10 hover:bg-white/10")}>
                      {e.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {/* Célula (informada direto no cadastro do membro) */}
          {showsLider && (
            <CamposCelula titulo="Célula"
              valor={{ celulaNome: form.celulaNome, liderCelulaNome: form.liderCelulaNome, liderCelulaTelefone: form.liderCelulaTelefone, liderCelulaEmail: form.liderCelulaEmail }}
              onChange={c => setForm(f => ({ ...f, ...c }))} />
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="btn-secondary flex-1"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex-1"
            >
              {saving ? "Salvando..." : editingUser ? "Salvar alterações" : "Cadastrar"}
            </button>
          </div>
        </form>
        </Sheet>
      )}
    </div>
  );
}
