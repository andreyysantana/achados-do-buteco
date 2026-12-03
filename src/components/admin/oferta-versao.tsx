"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

type ContextoVersao = {
  versao: number;
  definirVersao: (versao: number) => void;
};

const Contexto = createContext<ContextoVersao | null>(null);

export function OfertaVersaoProvider({
  versaoInicial,
  children,
}: {
  versaoInicial: number;
  children: ReactNode;
}) {
  const [versao, setVersao] = useState(versaoInicial);

  useEffect(() => {
    setVersao(versaoInicial);
  }, [versaoInicial]);

  return (
    <Contexto.Provider value={{ versao, definirVersao: setVersao }}>
      {children}
    </Contexto.Provider>
  );
}

export function useOfertaVersao() {
  return useContext(Contexto);
}
