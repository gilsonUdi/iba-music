import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/hooks/useAuth";
import ToasterTema from "@/components/layout/ToasterTema";
import { SCRIPT_TEMA } from "@/lib/tema";

export const metadata: Metadata = {
  title: "IBA Music",
  description: "Gestão do ministério de louvor da sua igreja",
};

export const viewport: Viewport = {
  themeColor: "#0b0718",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: o script abaixo pode adicionar a classe do tema antes do React
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/* Aplica o tema salvo (claro/escuro) antes da página aparecer, sem piscar */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body>
        <AuthProvider>
          {children}
          <ToasterTema />
        </AuthProvider>
      </body>
    </html>
  );
}
