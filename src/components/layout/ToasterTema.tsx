"use client";

import { useEffect, useState } from "react";
import { Toaster } from "sonner";

/** Avisos (toasts) acompanhando o tema escolhido. */
export default function ToasterTema() {
  const [claro, setClaro] = useState(false);
  useEffect(() => {
    const ler = () => setClaro(document.documentElement.classList.contains("tema-claro"));
    ler();
    window.addEventListener("tema-mudou", ler);
    return () => window.removeEventListener("tema-mudou", ler);
  }, []);
  return <Toaster position="top-center" richColors theme={claro ? "light" : "dark"} toastOptions={{ style: { borderRadius: 16 } }} />;
}
