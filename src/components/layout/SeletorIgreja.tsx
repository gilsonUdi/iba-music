"use client";

import { useEffect, useState } from "react";
import { Building2, ChevronDown } from "lucide-react";
import clsx from "clsx";
import { useAuth } from "@/hooks/useAuth";
import { getIgrejas } from "@/lib/firestore";
import type { Igreja } from "@/lib/types";

/**
 * Seletor da igreja que o app está mostrando.
 * Aparece só para quem atende mais de uma igreja (pastor/diretor) e para o super admin.
 */
export default function SeletorIgreja({ className, compacto = false }: { className?: string; compacto?: boolean }) {
  const { user, trocarIgreja } = useAuth();
  const [igrejas, setIgrejas] = useState<Igreja[]>([]);

  const ehSuperAdmin = !!user?.roles.includes("super_admin");
  const disponiveis = user?.igrejasDisponiveis ?? [];
  const mostrar = ehSuperAdmin || disponiveis.length > 1;

  useEffect(() => {
    if (!mostrar) return;
    getIgrejas().then(setIgrejas).catch(() => setIgrejas([]));
  }, [mostrar]);

  if (!user || !mostrar) return null;

  const opcoes = ehSuperAdmin ? igrejas : igrejas.filter(i => disponiveis.includes(i.id));
  const valor = user.igrejaId ?? "";

  return (
    <label className={clsx("relative flex items-center gap-2 rounded-xl bg-white/5 border border-white/10 pl-3 pr-8 cursor-pointer",
      compacto ? "py-1.5" : "py-2", className)}>
      <Building2 size={compacto ? 14 : 15} className="text-primary-600 shrink-0" />
      <span className="sr-only">Igreja</span>
      <select
        value={valor}
        onChange={e => trocarIgreja(e.target.value || null)}
        className={clsx("appearance-none bg-transparent font-semibold text-gray-900 focus:outline-none cursor-pointer min-w-0 w-full truncate",
          compacto ? "text-xs" : "text-sm")}
        aria-label="Igreja que você está vendo"
      >
        {ehSuperAdmin && <option value="">Todas as igrejas</option>}
        {opcoes.length === 0 && valor && <option value={valor}>Carregando…</option>}
        {opcoes.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
      </select>
      <ChevronDown size={14} className="absolute right-2.5 text-gray-400 pointer-events-none" />
    </label>
  );
}
