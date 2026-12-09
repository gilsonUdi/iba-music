"use client";

import { useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { toast } from "sonner";
import { Loader2, Megaphone, Headphones, Eye, EyeOff, LogOut } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { signOut } from "@/lib/auth";
import { cadastrarApoioPorConvite } from "@/lib/firestore";
import { mensagemErro } from "@/lib/errors";
import type { Convite } from "@/lib/types";

type Papel = "comunicacao" | "tecnico_som";

const PAPEIS: { id: Papel; nome: string; desc: string; icone: typeof Megaphone }[] = [
  { id: "comunicacao", nome: "Comunicação", desc: "Mídia, fotos, projeção e redes", icone: Megaphone },
  { id: "tecnico_som", nome: "Técnico de Som", desc: "Mesa de som dos cultos", icone: Headphones },
];

/** Cadastro pelo link de apoio: Comunicação ou Técnico de Som, sem equipe. */
export default function CadastroApoio({ convite }: { convite: Convite }) {
  const { user } = useAuth();
  const [papel, setPapel] = useState<Papel | "">("");
  const [form, setForm] = useState({ nome: "", email: "", senha: "", telefone: "" });
  const [verSenha, setVerSenha] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function cadastrar(e: React.FormEvent) {
    e.preventDefault();
    if (!papel) { toast.error("Escolha: Comunicação ou Técnico de Som"); return; }
    if (form.nome.trim().length < 3) { toast.error("Informe seu nome completo"); return; }
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) { toast.error("E-mail inválido"); return; }
    if (form.senha.length < 6) { toast.error("A senha precisa de pelo menos 6 caracteres"); return; }
    if (form.telefone.replace(/\D/g, "").length < 10) { toast.error("Informe seu WhatsApp com DDD"); return; }
    setEnviando(true);
    try {
      await cadastrarApoioPorConvite(form, papel, convite);
      toast.success("Cadastro feito! Bem-vindo(a).");
      window.location.replace("/escalas");
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/email-already-in-use") toast.error("Já existe uma conta com esse e-mail. Entre pelo login.");
      else if (code === "auth/weak-password") toast.error("Senha fraca: use pelo menos 6 caracteres.");
      else toast.error(mensagemErro(err, "Não foi possível concluir o cadastro"));
      setEnviando(false);
    }
  }

  return (
    <div className="card rounded-3xl p-6 sm:p-7 space-y-5">
      <div className="text-center">
        <p className="text-sm text-gray-500">Cadastro de apoio às escalas</p>
        <h1 className="text-2xl font-bold texto-neon">Comunicação e Som</h1>
      </div>

      {user ? (
        <div className="space-y-3 text-center">
          <p className="text-sm text-gray-600">Você já está conectado(a) como <strong className="text-gray-900">{user.name}</strong>.</p>
          <p className="text-xs text-gray-500">Este link é para criar uma conta nova. Para mudar sua função, fale com o pastor ou o diretor.</p>
          <Link href="/escalas" className="btn-primary w-full py-3">Ir para as escalas</Link>
          <button onClick={() => signOut()} className="text-xs text-gray-400 hover:text-gray-600 inline-flex items-center gap-1">
            <LogOut size={12} /> Sair para cadastrar outra pessoa
          </button>
        </div>
      ) : (
        <form onSubmit={cadastrar} className="space-y-4">
          <div>
            <label className="label">Você vai atuar como</label>
            <div className="grid grid-cols-2 gap-2">
              {PAPEIS.map(p => (
                <button key={p.id} type="button" onClick={() => setPapel(p.id)} aria-pressed={papel === p.id}
                  className={clsx("rounded-2xl border p-3 text-left transition-all",
                    papel === p.id ? "border-primary-400 bg-primary-500/15" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]")}>
                  <p.icone size={20} className={papel === p.id ? "text-primary-500" : "text-gray-400"} />
                  <p className="font-semibold text-sm text-gray-900 mt-1.5">{p.nome}</p>
                  <p className="text-[11px] text-gray-500 leading-snug">{p.desc}</p>
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label">Nome completo</label>
            <input value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} className="input" autoComplete="name" required />
          </div>
          <div>
            <label className="label">WhatsApp</label>
            <input type="tel" inputMode="tel" value={form.telefone} onChange={e => setForm({ ...form, telefone: e.target.value })} className="input" placeholder="(34) 99999-9999" required />
          </div>
          <div>
            <label className="label">E-mail</label>
            <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="input" autoComplete="email" autoCapitalize="none" required />
          </div>
          <div>
            <label className="label">Senha</label>
            <div className="relative">
              <input type={verSenha ? "text" : "password"} value={form.senha} onChange={e => setForm({ ...form, senha: e.target.value })}
                className="input pr-11" autoComplete="new-password" placeholder="Mínimo 6 caracteres" required />
              <button type="button" onClick={() => setVerSenha(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" aria-label={verSenha ? "Esconder senha" : "Mostrar senha"}>
                {verSenha ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          <button type="submit" disabled={enviando} className="btn-primary w-full py-3 text-base">
            {enviando ? <><Loader2 size={16} className="animate-spin" /> Criando sua conta…</> : "Criar conta"}
          </button>
          <p className="text-center text-sm text-gray-500">
            Já tem conta? <Link href="/login?next=%2Fescalas" className="text-primary-600 font-semibold hover:underline">Entrar</Link>
          </p>
        </form>
      )}
    </div>
  );
}
