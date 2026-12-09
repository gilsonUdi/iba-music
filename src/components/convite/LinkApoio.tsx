"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Link2, Copy, RefreshCw, Loader2, MessageCircle, Megaphone, Headphones } from "lucide-react";
import Sheet from "@/components/ui/Sheet";
import { obterConviteApoio } from "@/lib/firestore";
import { mensagemErro } from "@/lib/errors";

/** Botão + painel com o link de cadastro da Comunicação e dos Técnicos de Som da igreja. */
export default function LinkApoio({ igrejaId, uid }: { igrejaId: string; uid: string }) {
  const [aberto, setAberto] = useState(false);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  const url = codigo && typeof window !== "undefined" ? `${window.location.origin}/convite/${codigo}` : "";

  async function abrir() {
    setAberto(true);
    if (codigo) return;
    setCarregando(true);
    try {
      setCodigo(await obterConviteApoio(igrejaId, uid));
    } catch (e) {
      toast.error(mensagemErro(e, "Não foi possível gerar o link"));
    } finally {
      setCarregando(false);
    }
  }

  async function renovar() {
    if (!confirm("Gerar um link novo? O link atual deixa de funcionar.")) return;
    setCarregando(true);
    try {
      setCodigo(await obterConviteApoio(igrejaId, uid, true));
      toast.success("Link novo gerado");
    } catch (e) {
      toast.error(mensagemErro(e, "Não foi possível gerar o link"));
    } finally {
      setCarregando(false);
    }
  }

  async function copiar() {
    try { await navigator.clipboard.writeText(url); toast.success("Link copiado!"); }
    catch { toast.error("Não foi possível copiar. Selecione o link e copie."); }
  }

  const mensagem = `Olá! Para ter acesso às escalas do louvor no app IBA Music (Comunicação ou Técnico de Som), faça seu cadastro por este link: ${url}`;

  return (
    <>
      <button onClick={abrir} className="btn-secondary flex items-center gap-2" title="Link de cadastro da Comunicação e do Som">
        <Link2 size={16} /> <span className="hidden sm:inline">Link Comunicação/Som</span><span className="sm:hidden">Link apoio</span>
      </button>
      <Sheet aberto={aberto} onFechar={() => setAberto(false)} className="sm:max-w-md">
        <div className="p-5 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Cadastro da Comunicação e do Som</h2>
            <p className="text-sm text-gray-500 mt-1">
              Quem se cadastra por este link escolhe <strong>Comunicação</strong> ou <strong>Técnico de Som</strong>.
              Não entra em nenhuma equipe: consulta as escalas publicadas e se coloca nas que vai atender.
            </p>
          </div>
          <div className="flex gap-2 text-xs text-gray-500">
            <span className="badge bg-teal-100 text-teal-700"><Megaphone size={11} /> Comunicação</span>
            <span className="badge bg-cyan-100 text-cyan-700"><Headphones size={11} /> Técnico de Som</span>
          </div>
          {carregando ? (
            <div className="flex justify-center py-4"><Loader2 className="animate-spin text-primary-500" /></div>
          ) : url ? (
            <>
              <input readOnly value={url} onFocus={e => e.target.select()} className="input text-sm" />
              <div className="flex flex-wrap gap-2">
                <button onClick={copiar} className="btn-primary text-sm"><Copy size={14} /> Copiar link</button>
                <a href={`https://wa.me/?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener" className="btn-secondary text-sm">
                  <MessageCircle size={14} /> Enviar no WhatsApp
                </a>
                <button onClick={renovar} className="btn-secondary text-sm ml-auto" title="Invalida o link atual"><RefreshCw size={14} /> Gerar novo</button>
              </div>
            </>
          ) : null}
        </div>
      </Sheet>
    </>
  );
}
