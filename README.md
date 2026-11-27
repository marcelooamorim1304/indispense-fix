# Indispense Fix

**Marketplace de manutenção condominial com pagamento em custódia.**

O síndico contrata serviços de manutenção predial e o pagamento fica retido em custódia (escrow) até ele aprovar o serviço concluído. Só depois disso o valor é liberado ao prestador.

🌐 **Site:** https://indispense-fix.netlify.app

## Grupo — Unimar

- Marcelo Amorim
- Giovanna Batista
- Alani Rodrigues
- Ana Karla
- Lucas Nunes

## Funcionalidades

- **Três perfis:** síndico (contratante), prestador de serviço e administrador.
- **Pagamento em custódia:** Pix ou cartão (simulados). O valor fica retido até a aprovação do serviço, com split automático de 12% para a plataforma.
- **Contestação e mediação:** o síndico pode contestar um serviço e o administrador faz a mediação da disputa.
- **Cadastro do prestador:** envio de documento, biometria facial simulada e fila de verificação pelo administrador.
- **Trilha de auditoria:** as ações relevantes (pagamentos, aprovações, verificações) ficam registradas.
- **Boas-vindas em 3D** após o login.

## Tecnologias

- **React**, **Vite** e **TypeScript**
- **Supabase:** PostgreSQL, Auth, Storage e RLS (Row Level Security)
- **Three.js** (React Three Fiber) para a cena 3D
- **Netlify** para hospedagem (site e função da API)

## Como rodar

Pré-requisito: Node.js 20 ou mais recente.

```bash
npm install
cp .env.example .env   # no Windows: copy .env.example .env
npm run dev            # abre em http://localhost:3000
```

No `.env`, preencha a URL e a chave anon/publishable do Supabase. Essa chave é pública por natureza, porque quem protege os dados é o RLS. Com `VITE_USE_SUPABASE=false`, o app funciona só no navegador (localStorage), sem banco.

### Popular o banco (seed)

```bash
npm run seed
```

O seed precisa de um arquivo `.env.local` com a `SUPABASE_SERVICE_ROLE_KEY`. Essa chave dá acesso total ao banco: ela fica **somente na máquina de quem roda o seed** e **nunca é versionada** (o `.gitignore` bloqueia todos os `.env*`, exceto o `.env.example`).

### Outros comandos

| Comando | O que faz |
|---|---|
| `npm run build` | Gera a versão de produção em `dist/` |
| `npm start` | Serve o build de produção |
| `npm run lint` | Checagem de tipos TypeScript |

## Usuários de demonstração

Na tela de login, use os botões **Síndico**, **Prestador** ou **Admin** para entrar com um clique.

## Aviso

Este é um **projeto acadêmico**. Os pagamentos (Pix, cartão e custódia) e a biometria são **simulados**: nenhuma transação real é feita e nenhum dado biométrico é processado.
