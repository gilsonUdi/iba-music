"use client";

import { useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Loader2, LogOut } from "lucide-react";
import { updateUser } from "@/lib/firestore";
import { signOut } from "@/lib/auth";
import { mensagemErro } from "@/lib/errors";
import type { AppUser } from "@/lib/types";
import CamposCelula, { validarCelula, type DadosCelula } from "./CamposCelula";

/**
 * Tela que bloqueia o app até o músico informar os dados do líder de célula
 * (para quem se cadastrou antes de esses campos serem obrigatórios).
 */
export default function CompletarCelula({ user }: { user: AppUser }) {
  const [dados, setDados] = useState<DadosCelula>({
    celulaNome: user.celulaNome ?? "",
    liderCelulaNome: user.liderCelulaNome ?? "",
    liderCelulaTelefone: user.liderCelulaTelefone ?? "",
    liderCelulaEmail: user.liderCelulaEmail ?? "",
  });
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const erro = validarCelula(dados);
    if (erro) { toast.error(erro); return; }
    setSalvando(true);
    try {
      await updateUser(user.uid, {
        celulaNome: dados.celulaNome.trim() || undefined,
        liderCelulaNome: dados.liderCelulaNome.trim(),
        liderCelulaTelefone: dados.liderCelulaTelefone.trim(),
        liderCelulaEmail: dados.liderCelulaEmail.trim().toLowerCase() || undefined,
      });
      toast.success("Obrigado! Dados salvos.");
      window.location.reload();
    } catch (err) {
      toast.error(mensagemErro(err, "Não foi possível salvar"));
      setSalvando(false);
    }
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4">
      <form onSubmit={salvar} className="card w-full max-w-md p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 ring-2 ring-primary-500/40">
            <Image src="/logo.png" alt="IBA Music" width={44} height={44} className="object-cover w-full h-full" />
          </div>
          <div>
            <p className="font-bold text-gray-900">Olá, {user.name.split(" ")[0]}!</p>
            <p className="text-sm text-gray-500">Antes de continuar, complete os dados da sua célula.</p>
          </div>
        </div>
        <CamposCelula valor={dados} onChange={setDados} obrigatorio />
        <button type="submit" disabled={salvando} className="btn-primary w-full py-3">
          {salvando ? <><Loader2 size={16} className="animate-spin" /> Salvando…</> : "Salvar e entrar no app"}
        </button>
        <button type="button" onClick={() => signOut().then(() => window.location.replace("/login"))}
          className="w-full text-sm text-gray-400 hover:text-gray-600 flex items-center justify-center gap-1.5">
          <LogOut size={14} /> Sair da conta
        </button>
      </form>
    </div>
  );
}
