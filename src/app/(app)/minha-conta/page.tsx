"use client";

import { useState } from "react";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import { toast } from "sonner";
import { KeyRound, Eye, EyeOff, Loader2, UserCircle2, ShieldCheck } from "lucide-react";
import { auth } from "@/lib/firebase";
import { useAuth } from "@/hooks/useAuth";
import { primaryRoleLabel } from "@/lib/types";

function CampoSenha({ label, valor, onChange, ver, onVer, autoComplete, placeholder }: {
  label: string; valor: string; onChange: (v: string) => void; ver: boolean; onVer: () => void;
  autoComplete: string; placeholder?: string;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <div className="relative">
        <input type={ver ? "text" : "password"} value={valor} onChange={e => onChange(e.target.value)}
          autoComplete={autoComplete} placeholder={placeholder} className="input pr-11" required />
        <button type="button" onClick={onVer} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
          aria-label={ver ? "Esconder senha" : "Mostrar senha"}>
          {ver ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

/**
 * Minha conta: cada pessoa altera a PRÓPRIA senha, confirmando a senha atual.
 * (Não existe forma de alterar a senha de outra pessoa pelo app.)
 */
export default function MinhaContaPage() {
  const { user } = useAuth();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [ver, setVer] = useState(false);
  const [salvando, setSalvando] = useState(false);

  async function alterar(e: React.FormEvent) {
    e.preventDefault();
    if (nova.length < 6) { toast.error("A nova senha precisa de pelo menos 6 caracteres."); return; }
    if (nova !== confirmar) { toast.error("A confirmação não confere com a nova senha."); return; }
    if (nova === atual) { toast.error("A nova senha precisa ser diferente da atual."); return; }
    const fb = auth.currentUser;
    if (!fb?.email) { toast.error("Faça login novamente para alterar a senha."); return; }
    setSalvando(true);
    try {
      // Confirma que é a própria pessoa antes de trocar
      await reauthenticateWithCredential(fb, EmailAuthProvider.credential(fb.email, atual));
      await updatePassword(fb, nova);
      setAtual(""); setNova(""); setConfirmar("");
      toast.success("Senha alterada! Use a nova senha no próximo login.");
    } catch (err) {
      const code = (err as { code?: string }).code ?? "";
      if (code === "auth/wrong-password" || code === "auth/invalid-credential" || code === "auth/invalid-login-credentials") {
        toast.error("Senha atual incorreta.");
      } else if (code === "auth/too-many-requests") {
        toast.error("Muitas tentativas. Aguarde alguns minutos e tente de novo.");
      } else if (code === "auth/weak-password") {
        toast.error("Senha fraca: use pelo menos 6 caracteres.");
      } else if (code === "auth/network-request-failed") {
        toast.error("Sem conexão. Verifique sua internet.");
      } else {
        toast.error("Não foi possível alterar a senha. Tente novamente.");
      }
    } finally {
      setSalvando(false);
    }
  }

  if (!user) return null;

  return (
    <div className="max-w-md mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <UserCircle2 size={24} className="text-primary-500" /> Minha conta
        </h1>
        <p className="text-gray-500 mt-1">Seus dados de acesso</p>
      </div>

      <div className="card p-5 space-y-1">
        <p className="font-semibold text-gray-900">{user.name}</p>
        <p className="text-sm text-gray-500">{user.email}</p>
        <p className="text-xs text-gray-400">{primaryRoleLabel(user.roles)}</p>
      </div>

      <form onSubmit={alterar} className="card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound size={18} className="text-primary-500" />
          <h2 className="font-semibold text-gray-900">Alterar senha</h2>
        </div>
        <CampoSenha label="Senha atual" valor={atual} onChange={setAtual} ver={ver} onVer={() => setVer(v => !v)} autoComplete="current-password" />
        <CampoSenha label="Nova senha" valor={nova} onChange={setNova} ver={ver} onVer={() => setVer(v => !v)} autoComplete="new-password" placeholder="Mínimo 6 caracteres" />
        <CampoSenha label="Confirmar nova senha" valor={confirmar} onChange={setConfirmar} ver={ver} onVer={() => setVer(v => !v)} autoComplete="new-password" />
        <button type="submit" disabled={salvando} className="btn-primary w-full py-3">
          {salvando ? <><Loader2 size={16} className="animate-spin" /> Alterando…</> : "Alterar minha senha"}
        </button>
        <p className="text-xs text-gray-400 flex items-start gap-1.5">
          <ShieldCheck size={13} className="shrink-0 mt-0.5" /> Por segurança, só você altera a sua senha, e é preciso informar a senha atual.
        </p>
      </form>
    </div>
  );
}
