"use client";

import clsx from "clsx";

export interface DadosCelula {
  celulaNome: string;
  liderCelulaNome: string;
  liderCelulaTelefone: string;
  liderCelulaEmail: string;
}

export const CELULA_VAZIA: DadosCelula = { celulaNome: "", liderCelulaNome: "", liderCelulaTelefone: "", liderCelulaEmail: "" };

/** Valida os dados do líder de célula; devolve a mensagem do primeiro problema (ou null). */
export function validarCelula(d: DadosCelula): string | null {
  if (d.liderCelulaNome.trim().length < 3) return "Informe o nome do seu líder de célula";
  const digitos = d.liderCelulaTelefone.replace(/\D/g, "");
  if (digitos.length < 10 || digitos.length > 13) return "Informe o WhatsApp do líder com DDD";
  // e-mail do líder é opcional; se preenchido, precisa ser válido
  if (d.liderCelulaEmail.trim() && !/^\S+@\S+\.\S+$/.test(d.liderCelulaEmail.trim())) return "E-mail do líder inválido";
  return null;
}

/** Campos "Sua célula": nome da célula e os dados do líder (nome e WhatsApp obrigatórios; e-mail opcional). */
export default function CamposCelula({
  valor, onChange, obrigatorio, titulo = "Sua célula",
}: {
  valor: DadosCelula;
  onChange: (v: DadosCelula) => void;
  obrigatorio?: boolean;
  titulo?: string;
}) {
  const set = (k: keyof DadosCelula) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...valor, [k]: e.target.value });
  const ast = obrigatorio ? <span className="text-red-500"> *</span> : null;
  return (
    <fieldset className="rounded-2xl border border-white/10 p-3 space-y-3">
      <legend className="px-1 text-sm font-semibold text-gray-700">{titulo}</legend>
      <div>
        <label className="text-xs text-gray-500">Nome da célula</label>
        <input value={valor.celulaNome} onChange={set("celulaNome")} className="input mt-1" placeholder="Ex.: Célula Vida Nova" />
      </div>
      <div>
        <label className="text-xs text-gray-500">Líder de célula{ast}</label>
        <input value={valor.liderCelulaNome} onChange={set("liderCelulaNome")} required={obrigatorio} className="input mt-1" placeholder="Nome do líder" />
      </div>
      <div className={clsx("grid grid-cols-1 sm:grid-cols-2 gap-3")}>
        <div>
          <label className="text-xs text-gray-500">WhatsApp do líder{ast}</label>
          <input type="tel" inputMode="tel" value={valor.liderCelulaTelefone} onChange={set("liderCelulaTelefone")} required={obrigatorio} className="input mt-1" placeholder="(34) 99999-9999" />
        </div>
        <div>
          <label className="text-xs text-gray-500">E-mail do líder <span className="text-gray-400">(opcional)</span></label>
          <input type="email" inputMode="email" autoCapitalize="none" value={valor.liderCelulaEmail} onChange={set("liderCelulaEmail")} className="input mt-1" placeholder="lider@email.com" />
        </div>
      </div>
    </fieldset>
  );
}
