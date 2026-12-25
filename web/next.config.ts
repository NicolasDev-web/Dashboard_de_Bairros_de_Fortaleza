import type { NextConfig } from "next";

const config: NextConfig = {
  // as páginas ligam mapas, canvas e three.js direto no DOM: montar tudo duas vezes em desenvolvimento só atrapalha
  reactStrictMode: false,
  poweredByHeader: false,
  // endereços do site antigo; o # do link (bairro, rota, respostas) fica com o navegador e chega à página nova
  redirects: async () => [
    { source: "/index.html", destination: "/", permanent: true },
    { source: "/morar.html", destination: "/onde-morar", permanent: true },
    { source: "/transito.html", destination: "/transito", permanent: true },
    { source: "/seguranca.html", destination: "/seguranca", permanent: true },
  ],
};

export default config;
