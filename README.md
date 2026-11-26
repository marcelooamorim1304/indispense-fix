# Indispense Fix — Manutenção Predial & Facilities B2B

Marketplace para síndicos e administradoras contratarem manutenção predial com pagamento retido em garantia (escrow).

> **Status: protótipo navegável.** Os dados ficam no `localStorage` do navegador; login, pagamento (Pix/cartão) e escrow são simulados. Não há banco de dados nem autenticação real no servidor.

## Rodar localmente

Pré-requisito: Node.js 20+

```bash
npm install
npm run dev        # abre em http://localhost:3000
```

Opcional: para a triagem por IA, crie um arquivo `.env.local` com `GEMINI_API_KEY=sua_chave`. Sem a chave, a triagem usa só o dicionário local, que já cobre os casos comuns.

## Perfis de demonstração

Na tela de login, use os botões **Síndico**, **Prestador** ou **Admin** para entrar com um clique.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento (Express + Vite) |
| `npm run build` | Gera a versão de produção em `dist/` |
| `npm start` | Serve o build de produção |
| `npm run lint` | Checagem de tipos TypeScript |
| `npm run clean` | Apaga `dist/` |

Os scripts chamam o `node` diretamente porque os atalhos do npm quebram no Windows quando o caminho da pasta tem `&`.
