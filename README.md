# Focus E-shop

Sistema de gestão da distribuidora de produtos naturais **Focus E-shop** (Centro — Paulista — PE), com portal público de e-commerce e área administrativa completa.

## Arquitetura

Monorepo com duas aplicações + banco de dados:

| Pasta          | Tecnologia                                                    | Papel                          |
| -------------- | ------------------------------------------------------------- | ------------------------------ |
| `FocusEshop.Api`| ASP.NET Core 10, EF Core 10, Npgsql, JWT, SignalR, Swagger    | API REST + WebSocket          |
| `FocusEshop.Ui` | React 19, TypeScript, Vite 8, Tailwind CSS 4, Zustand, axios  | Frontend (admin + portal)      |
| Postgres       | PostgreSQL 17 (docker-compose)                                | Banco de dados                 |

## Funcionalidades

### Portal público — `/focus-eshop-portal`

E-commerce do Focus E-shop com temas visuais configuráveis no editor (**Classic**, **Pop**, **Luxury** e **Natural**, além do legado **Wild**):

- **E-commerce**: catálogo por categorias e marcas, seção de destaques (produtos marcados como destaque na gestão), busca com autocomplete, carrinho com quantidades digitáveis, mini barra fixa de finalizar pedido, taxa de embalagem para produtos tipo `KG` com 1 unidade (com opção "Levar 2kg"), e **Minha Conta** (acesso por CPF/CNPJ, sem senha, exibindo cadastro e histórico de pedidos). Os dados pessoais do cliente logado são pré-preenchidos automaticamente no próximo pedido.
- **Restaurante** ("Menu Digital"): lista de produtos por categoria com busca e carrinho.

O catálogo é filtrado pela seção de categorias (a dock "Categorias" aplica filtro por categoria, com opção "Todas as categorias").

### Área administrativa — `/` (autenticada)

- **Dashboard**: visão geral do negócio.
- **Comercial**: pedidos, clientes, contatos e lista de atendimentos.
- **Catálogo**: gestão de produtos (preço varejo/atacado, peso, embalagem, unidade de venda, marca, categoria, destaque), categorias e marcas.
- **Separação**, **Logística**, **Conferência** e **Entregas**: operações de estoque e logística.
- **Financeiro**: contas, acréscimos/descontos e controle financeiro.
- **Chat**: comunicação interna em tempo real (SignalR).
- **Empresa**: avisos, metas, comunicados, enquetes e equipe.
- **Configurações**: temas, cor principal e senha mestre.

## Requisitos

- .NET SDK 10
- Node.js 20+ (npm)
- Docker (para o PostgreSQL local)

## Configuração e execução

### 1. Banco de dados (PostgreSQL)

```bash
docker compose up -d
```

Cria o banco `focus_eshop_db` (usuário/senha `postgres`).

### 2. API

```bash
dotnet restore
dotnet ef database update   # aplica as migrations
./dev.ps1
```

A API sobe em `http://localhost:5050` (Swagger em `/swagger`).

Variáveis de ambiente (as obrigatórias não têm padrão; veja 2.1):

| Variável             | Origem em desenvolvimento                     |
| -------------------- | --------------------------------------------- |
| `DB_CONNECTION_STRING` | `FocusEshop.Api/.env`                       |
| `JWT_KEY`            | `FocusEshop.Api/.env`                          |
| `CORS_ORIGINS`       | `FocusEshop.Api/.env`                          |
| `MASTER_PASSWORD`    | `FocusEshop.Api/.env` (habilita o acesso de suporte) |

### 2.1 Onde ficam os segredos

**`FocusEshop.Api/appsettings.json` é versionado e não pode conter segredo** — só
padrões sem risco (`Jwt:Issuer`, `Jwt:Audience`, `Cors`, `Logging`). Tudo que é
chave ou senha vem devariable de ambiente:

| Onde | Secretos | Vai para o git? |
| ---- | -------- | --------------- |
| `FocusEshop.Api/.env` | `JWT_KEY`, `DB_CONNECTION_STRING`, `MASTER_PASSWORD`, `CORS_ORIGINS` | não (`.gitignore` + `.dockerignore`) |
| Painel da Render | `JWT_KEY`, `MASTER_PASSWORD`, `DB_CONNECTION_STRING`, `CORS_ORIGINS` | não |
| `FocusEshop.Api/appsettings.json` | nada | sim, só padrões |

Sem `JWT_KEY` nem `DB_CONNECTION_STRING` a API **não sobe** (falha na
inicialização, de propósito). Sem `MASTER_PASSWORD` o acesso de suporte é que
fica indisponível — **não existe senha padrão no código**, porque o repositório é
público e esta rota emite sessão `AdminMaster`.

O `.env` do backend é lido por `Program.cs` na inicialização e vale apenas se a
API for chamada com `FocusEshop.Api` como pasta de trabalho (`cd FocusEshop.Api`
antes de `dotnet run`, ou o botão de play do IDE). Fora disso, defina as
variáveis no shell.

### 3. Frontend

```bash
cd FocusEshop.Ui
npm install
npm run dev
```

A UI sobe em `http://localhost:5173`. Rotas principais:

- `/` — área administrativa (login)
- `/focus-eshop-portal` — portal público (e-commerce) · `/commerce` redireciona para ele

Variáveis de ambiente do frontend (arquivo `FocusEshop.Ui/.env`):

| Variável        | Padrão                   |
| --------------- | ------------------------ |
| `VITE_API_URL`  | `http://localhost:5050`  |

## Comandos úteis

| Comando                      | Descrição                                |
| ---------------------------- | ---------------------------------------- |
| `docker compose up -d`       | sobe o PostgreSQL local                  |
| `dotnet run` (em `FocusEshop.Api`) | sobe a API                           |
| `dotnet ef migrations add <nome>` | cria nova migration                  |
| `dotnet ef database update`  | aplica migrations                        |
| `npm run dev` (em `FocusEshop.Ui`) | sobe a UI com hot-reload             |
| `npm run build`              | typecheck (`tsc -b`) + build de produção |
| `npm run lint`               | oxlint                                   |
| `npx tsc -b`                 | typecheck apenas                         |

## Deploy

- **API**: definida em `render.yaml` — serviço web `focus-eshop-api` (Dockerfile em `FocusEshop.Api/Dockerfile`) com banco PostgreSQL gerenciado `focus-eshop-db`. Variáveis `JWT_KEY` e `MASTER_PASSWORD` devem vir de variável de ambiente (ver 2.1).
- **Frontend**: hospedado na Vercel (`https://focus-eshop.vercel.app`), origem permitida no CORS da API.

## Estrutura de pastas

```
FocusEshop.Api/
  Controllers/      # endpoints por módulo (Produtos, Pedidos, Clientes, ...)
  Data/             # AppDbContext + seed
  Hubs/             # SignalR (chat em tempo real)
  Models/           # entidades
  DTOs/             # contratos de entrada/saída
  Services/         # regras de negócio
  Migrations/       # migrations EF Core

FocusEshop.Ui/
  src/pages/        # telas (Login, Dashboard, Comercial*, Catalogo, Tabela, ...)
  src/components/   # layout, nav, cartões, carrossel, busca
  src/services/     # clientes HTTP (axios)
  src/store/        # estado global (Zustand)
```
