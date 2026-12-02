# Cómo contribuir

1. Abrí un issue contando qué querés cambiar.
2. Creá una rama desde `main`: `feat/…`, `fix/…` o `docs/…`.
3. Commits en [Conventional Commits](https://www.conventionalcommits.org/es/): `feat(bookings): reprogramar turno`.
4. Antes del PR: `pnpm lint && pnpm typecheck && pnpm test`.
5. Abrí el PR a `main`; el CI tiene que quedar en verde.

Reglas del código: TypeScript estricto, validación con Zod en todo lo que entra, componentes de Ant Design (estilos con tokens del tema) y ningún secreto en el repo.
