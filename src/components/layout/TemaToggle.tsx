"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import clsx from "clsx";

import { CHAVE_TEMA } from "@/lib/tema";

export function usarTemaClaro(): [boolean, (claro: boolean) => void] {
  const [claro, setClaro] = useState(false);
  useEffect(() => { setClaro(document.documentElement.classList.contains("tema-claro")); }, []);
  function definir(v: boolean) {
    document.documentElement.classList.toggle("tema-claro", v);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", v ? "#f6f4fe" : "#0b0718");
    try { localStorage.setItem(CHAVE_TEMA, v ? "claro" : "escuro"); } catch { /* sem storage */ }
    setClaro(v);
    window.dispatchEvent(new Event("tema-mudou"));
  }
  return [claro, definir];
}

/** Botão para alternar entre tema escuro (palco) e claro. */
export default function TemaToggle({ comTexto = false, className }: { comTexto?: boolean; className?: string }) {
  const [claro, setClaro] = usarTemaClaro();
  return (
    <button
      type="button"
      onClick={() => setClaro(!claro)}
      className={clsx("inline-flex items-center gap-2 rounded-xl transition-colors text-gray-600 hover:text-gray-900 hover:bg-white/5",
        comTexto ? "w-full px-3 py-2.5 text-sm font-medium" : "p-2", className)}
      aria-label={claro ? "Mudar para o tema escuro" : "Mudar para o tema claro"}
      title={claro ? "Tema escuro" : "Tema claro"}
    >
      {claro ? <Moon size={17} /> : <Sun size={17} />}
      {comTexto && <span>{claro ? "Tema escuro" : "Tema claro"}</span>}
    </button>
  );
}
