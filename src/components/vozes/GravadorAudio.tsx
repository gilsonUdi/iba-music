"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Check, X, RotateCcw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { LIMITE_AUDIO_SEG } from "@/lib/types";

/** Tamanho máximo do data URL (o documento do Firestore aceita até 1 MB). */
const LIMITE_BYTES = 880_000;

function escolherMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const opcoes = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];
  return opcoes.find(m => MediaRecorder.isTypeSupported(m)) ?? "";
}

function blobParaDataUrl(blob: Blob): Promise<string> {
  return new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => erro(r.error);
    r.readAsDataURL(blob);
  });
}

export interface AudioGravado { audio: string; mime: string; duracaoSeg: number; }

/**
 * Grava um áudio curto (até 30 s) pelo microfone, com contagem regressiva.
 * Depois de parar, a pessoa ouve e decide se salva ou grava de novo.
 */
export default function GravadorAudio({
  onSalvar, onCancelar, salvando,
}: {
  onSalvar: (a: AudioGravado) => void | Promise<void>;
  onCancelar: () => void;
  salvando?: boolean;
}) {
  const [estado, setEstado] = useState<"pronto" | "gravando" | "ouvindo">("pronto");
  const [segundos, setSegundos] = useState(0);
  const [gravado, setGravado] = useState<AudioGravado | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const inicio = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  function liberar() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
  }

  useEffect(() => () => {
    liberar();
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  useEffect(() => () => { if (previa) URL.revokeObjectURL(previa); }, [previa]);

  async function gravar() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error("Este navegador não permite gravar áudio.");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      toast.error("Não foi possível usar o microfone. Verifique a permissão do navegador.");
      return;
    }
    const mime = escolherMime();
    const rec = new MediaRecorder(stream.current, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 });
    const partes: BlobPart[] = [];
    rec.ondataavailable = e => { if (e.data.size) partes.push(e.data); };
    rec.onstop = async () => {
      const duracao = Math.min(LIMITE_AUDIO_SEG, Math.max(1, Math.round((Date.now() - inicio.current) / 1000)));
      liberar();
      const tipo = rec.mimeType || mime || "audio/webm";
      const blob = new Blob(partes, { type: tipo });
      const dataUrl = await blobParaDataUrl(blob);
      if (dataUrl.length > LIMITE_BYTES) {
        toast.error("O áudio ficou grande demais. Grave um trecho mais curto.");
        setEstado("pronto");
        return;
      }
      setPrevia(URL.createObjectURL(blob));
      setGravado({ audio: dataUrl, mime: tipo.split(";")[0], duracaoSeg: duracao });
      setEstado("ouvindo");
    };
    recorder.current = rec;
    inicio.current = Date.now();
    setSegundos(0);
    rec.start();
    setEstado("gravando");
    timer.current = setInterval(() => {
      const s = (Date.now() - inicio.current) / 1000;
      setSegundos(Math.floor(s));
      if (s >= LIMITE_AUDIO_SEG) parar();
    }, 200);
  }

  function parar() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  function deNovo() {
    setGravado(null);
    setPrevia(null);
    setEstado("pronto");
  }

  const restante = Math.max(0, LIMITE_AUDIO_SEG - segundos);

  return (
    <div className="rounded-xl bg-black/10 border border-white/10 p-3 space-y-3">
      {estado === "pronto" && (
        <div className="flex items-center gap-2">
          <button onClick={gravar} className="btn-primary text-sm"><Mic size={15} /> Gravar</button>
          <span className="text-xs text-gray-500">Até {LIMITE_AUDIO_SEG} segundos</span>
          <button onClick={onCancelar} className="ml-auto p-2 rounded-lg text-gray-400 hover:bg-white/10" aria-label="Cancelar"><X size={15} /></button>
        </div>
      )}

      {estado === "gravando" && (
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
          </span>
          <span className="text-2xl font-bold tabular-nums text-gray-900">{restante}s</span>
          <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-red-500 transition-all" style={{ width: `${(segundos / LIMITE_AUDIO_SEG) * 100}%` }} />
          </div>
          <button onClick={parar} className="btn-secondary text-sm"><Square size={14} /> Parar</button>
        </div>
      )}

      {estado === "ouvindo" && gravado && previa && (
        <div className="space-y-2">
          <audio src={previa} controls className="w-full h-10" />
          <div className="flex flex-wrap gap-2">
            <button onClick={() => onSalvar(gravado)} disabled={salvando} className="btn-primary text-sm">
              {salvando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Salvar ({gravado.duracaoSeg}s)
            </button>
            <button onClick={deNovo} disabled={salvando} className="btn-secondary text-sm"><RotateCcw size={14} /> Gravar de novo</button>
            <button onClick={onCancelar} disabled={salvando} className="ml-auto p-2 rounded-lg text-gray-400 hover:bg-white/10" aria-label="Cancelar"><X size={15} /></button>
          </div>
        </div>
      )}
    </div>
  );
}
