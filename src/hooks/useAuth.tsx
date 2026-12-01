"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { User } from "firebase/auth";
import { onAuthChange, getUser } from "@/lib/auth";
import type { AppUser } from "@/lib/types";

interface AuthContextType {
  firebaseUser: User | null;
  user: AppUser | null;
  loading: boolean;
  /** Troca a igreja que o app está mostrando (pastor/diretor que atendem várias igrejas). */
  trocarIgreja: (igrejaId: string | null) => void;
}

const AuthContext = createContext<AuthContextType>({
  firebaseUser: null, user: null, loading: true, trocarIgreja: () => {},
});

const chaveIgreja = (uid: string) => `igreja-atual:${uid}`;

/**
 * Aplica a igreja escolhida no seletor: o app inteiro usa `user.igrejaId`,
 * então ele passa a valer a igreja selecionada. A igreja "de casa" fica em `igrejaPrincipal`.
 * Super admin pode escolher qualquer igreja ou nenhuma (vê todas).
 */
function aplicarIgrejaAtual(u: AppUser): AppUser {
  const disponiveis = Array.from(new Set([u.igrejaId, ...(u.igrejasIds ?? [])].filter((x): x is string => !!x)));
  let salva: string | null = null;
  try { salva = localStorage.getItem(chaveIgreja(u.uid)); } catch { /* sem storage */ }
  const ehSuperAdmin = u.roles.includes("super_admin");
  const atual = ehSuperAdmin
    ? (salva || undefined)
    : (salva && disponiveis.includes(salva) ? salva : u.igrejaId);
  return { ...u, igrejaPrincipal: u.igrejaId, igrejasDisponiveis: disponiveis, igrejaId: atual };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthChange(async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        const appUser = await getUser(fbUser.uid);
        setUser(appUser ? aplicarIgrejaAtual(appUser) : null);
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  function trocarIgreja(igrejaId: string | null) {
    if (!user) return;
    try {
      if (igrejaId) localStorage.setItem(chaveIgreja(user.uid), igrejaId);
      else localStorage.removeItem(chaveIgreja(user.uid));
    } catch { /* sem storage */ }
    // Recarrega para todas as telas buscarem os dados da igreja escolhida
    window.location.reload();
  }

  return (
    <AuthContext.Provider value={{ firebaseUser, user, loading, trocarIgreja }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
