# turnOK

[![CI](https://github.com/PaoloPerini244/turnOK/actions/workflows/ci.yml/badge.svg)](https://github.com/PaoloPerini244/turnOK/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)
![Node 24](https://img.shields.io/badge/node-24-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-estricto-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Ant Design](https://img.shields.io/badge/Ant%20Design-6-1677FF?logo=antdesign&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)

Sistema de turnos online **multi-negocio**: cualquier negocio (peluquería, consultorio, taller) se registra y tiene su propia página para que sus clientes saquen turno.

> 🚧 En construcción. Por ahora está la base del proyecto (hito 0); las funciones llegan en los próximos hitos.

## Stack

| Capa          | Tecnología                                                           |
| ------------- | -------------------------------------------------------------------- |
| Frontend      | React + Vite + TypeScript, Ant Design, React Router, TanStack Query  |
| Backend       | Node.js 24 + Express 5 + TypeScript (monolito modular)               |
| Base de datos | PostgreSQL en Neon, con Kysely y sus migraciones                     |
| Validación    | Zod, con esquemas compartidos entre front y back (`packages/shared`) |
| Calidad       | ESLint, Prettier, Vitest, Supertest y GitHub Actions                 |

## Estructura

```text
apps/
  api/        API Express (módulos en src/modules, base en src/db)
  web/        SPA con React + Vite + Ant Design
packages/
  shared/     esquemas Zod y tipos compartidos
```

## Levantarlo en local

Requisitos: Node.js 24 y pnpm (`corepack enable pnpm`). No hace falta Docker: la base de desarrollo está en [Neon](https://neon.tech) (plan gratis).

```bash
git clone https://github.com/PaoloPerini244/turnOK.git
cd turnOK
cp .env.example .env     # pegar las cadenas del proyecto de Neon de desarrollo
pnpm install
pnpm mail:ethereal       # opcional: crea el buzón de prueba para los mails
pnpm db:migrate
pnpm dev                 # API en http://localhost:3000 y web en http://localhost:5173
```

Comprobar que todo está conectado: <http://localhost:5173/api/v1/health/ready>.

## Scripts

| Script                         | Qué hace                                                   |
| ------------------------------ | ---------------------------------------------------------- |
| `pnpm dev`                     | Levanta API y web en modo desarrollo                       |
| `pnpm db:migrate`              | Aplica las migraciones pendientes                          |
| `pnpm test`                    | Tests unitarios                                            |
| `pnpm test:integration`        | Tests de integración (necesitan una base; corren en el CI) |
| `pnpm lint` / `pnpm typecheck` | ESLint, Prettier y tipos                                   |
| `pnpm build`                   | Build de la web                                            |

## Contribuir

Ver [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

[MIT](LICENSE)
