# Plano 28 — Configuração de Tailwind CSS v3, shadcn/ui e Magic UI em `lib/nickelfox-v1.0.0/`

## 1. Objetivo e Escopo
Preparar a base visual em `lib/nickelfox-v1.0.0/` (React 18.2 + Vite 5.2 + TypeScript 5.2 + MUI v5) com **Tailwind CSS v3**, **shadcn/ui** e componentes selecionados do **Magic UI** (`shimmer-button` e `border-beam`), garantindo compilação limpa (`tsc && vite build`) sem quebrar o template existente.

### Regras de Isolamento
- **Diretório-alvo exclusivo:** `lib/nickelfox-v1.0.0/` (observação: `/lib/` está no `.gitignore`, conforme `Regras/03_funcao_lib.md`).
- **Não alterar nesta etapa:** `edit/src/`, `backup/`, `data/` e `android_app/`.

---

## 2. Diagnóstico do Estado Atual (`lib/nickelfox-v1.0.0/`)
Antes de executar os passos, considerar o que já existe no projeto:
- **Já instalados em `package.json`:**
  - `tailwindcss@^3.4.19`, `postcss@^8.5.35`, `autoprefixer@^10.7.1` (`devDependencies`).
  - `clsx@^2.1.1`, `framer-motion@^15.0.3`, `lucide-react@^1.94.0` (`dependencies`).
- **Já existentes na raiz do subprojeto:**
  - `tailwind.config.js` (ainda com `content: []`) e `postcss.config.js`.
- **Incompatibilidades identificadas para corrigir no plano:**
  1. `tailwind-merge@^3.7.3` é voltado para **Tailwind v4**; com Tailwind v3 deve-se usar `tailwind-merge@^2.6.0`.
  2. `package.json` define `"type": "module"` (ESM): o `tailwind.config.js` **não pode** usar `require("tailwindcss-animate")` (causa `ReferenceError: require is not defined`); deve usar `import`.
  3. `tsconfig.json` possui apenas `"paths": { "*": ["./src/*"] }` (sem `baseUrl` e sem `"@/*": ["./src/*"]`), e `vite.config.ts` não define `resolve.alias` para `@`. O alias `@/*` precisa ser configurado **antes** de rodar o `shadcn init` (mantendo `"*": ["./src/*"]` para não quebrar imports existentes do Nickelfox).
  4. `src/index.css` possui regras `@import` nas primeiras linhas; no CSS/PostCSS, `@tailwind base/components/utilities` deve ficar **abaixo** dos `@import`, nunca acima.
  5. `npx shadcn@latest init` e os componentes atuais do Magic UI frequentemente assumem **Tailwind v4** (`@theme inline`, `tw-animate-css`, presets `Nova`/`Vega` e imports `motion/react`). É necessário garantir compatibilidade explícita com Tailwind v3.
  6. `src/main.tsx` usa `<CssBaseline />` do MUI v5; o Preflight do `@tailwind base` pode conflitar com componentes MUI e precisa ser verificado.

---

## 3. Alinhamento com as Regras Visuais do Projeto (`05_style_css.md` e `06_regras_de_visual.md`)
Ao adotar estas bibliotecas visando migração futura para `edit/src/`, observar os pontos abaixo:
- **Tipografia `Inter`:** `lib/nickelfox-v1.0.0/src/index.css` importa `Inter`, que é proibida em `05_style_css.md` e `06_regras_de_visual.md`. Remover o import de `Inter` e adotar fonte sans-serif neutra permitida (ex.: `Plus Jakarta Sans`, `DM Sans` ou `IBM Plex Sans`).
- **Magic UI (`shimmer-button` e `border-beam`):**
  - `shimmer-button` vem por padrão com `borderRadius: "100px"` (formato pílula — proibido) e efeito de brilho. Ajustar o padrão de borda para a faixa Nickelfox (`6px` a `16px`, ex.: `8px` ou `12px`).
  - `border-beam` vem por padrão com gradiente roxo (`#9c40ff` — proibido). Substituir pela paleta do projeto (`#4caf50` / `#f57c00`).
  - Caso efeitos de brilho/shimmer sejam mantidos na interface final de `edit/src/`, registrar previamente a exceção aprovada em `Regras/05_style_css.md` e `Regras/06_regras_de_visual.md`.
- **Ícones (`lucide-react`):** manter `strokeWidth >= 2` (padrão do Lucide é `2`, em conformidade com a regra).

---

## 4. Passos de Execução

1. **Entrar em `lib/nickelfox-v1.0.0/` e alinhar dependências para Tailwind v3:**
   - Confirmar que `tailwindcss` está na v3 (`^3.4.x`), junto com `postcss` e `autoprefixer` em `devDependencies`. Se houver v4, remover e instalar `tailwindcss@3 postcss autoprefixer` como `devDependencies`.
   - Corrigir a versão do `tailwind-merge` para a série compatível com Tailwind v3:
     ```bash
     npm install tailwind-merge@^2.6.0 class-variance-authority
     npm install -D tailwindcss-animate
     ```
   - Confirmar que `framer-motion`, `clsx` e `lucide-react` permanecem instalados em `dependencies`.

2. **Configurar o alias `@/*` antes de inicializar o shadcn/ui:**
   - Em `tsconfig.json`, adicionar `"baseUrl": "."` e `"@/*": ["./src/*"]` em `compilerOptions.paths`, **preservando** `"*": ["./src/*"]` para manter compatibilidade com os imports absolutos do template Nickelfox.
   - Em `vite.config.ts`, adicionar `resolve: { alias: { '@': path.resolve(__dirname, './src') } }` (importando `path` de `node:path`), mantendo `tsconfigPaths()` e `react()`.

3. **Configurar `tailwind.config.js` e `postcss.config.js` (ESM):**
   - Garantir que `tailwind.config.js` e `postcss.config.js` existam (caso contrário, rodar `npx tailwindcss init -p`).
   - Configurar `tailwind.config.js` com:
     - `darkMode: ['class']`
     - `content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}']`
     - `plugins: [tailwindcssAnimate]` usando **`import tailwindcssAnimate from 'tailwindcss-animate'`** (nunca `require(...)`, pois o projeto é ESM).
   - Validar convivência com MUI `<CssBaseline />`; se o Preflight do Tailwind quebrar estilos dos componentes MUI existentes, avaliar `corePlugins: { preflight: false }` ou ajuste de especificidade/camadas.

4. **Configurar `src/index.css` (importado por `src/main.tsx`):**
   - Remover o `@import` da fonte `Inter` (ou substituí-lo por fonte sans-serif permitida).
   - Manter o `@import 'simplebar-react/dist/simplebar.min.css';` **no topo** do arquivo.
   - Adicionar **abaixo** dos `@import`:
     ```css
     @tailwind base;
     @tailwind components;
     @tailwind utilities;
     ```

5. **Inicializar o shadcn/ui compatível com Tailwind v3:**
   - Executar o CLI compatível com Tailwind v3 (`npx shadcn@2.3.0 init` — ou `npx shadcn@latest init` verificando que ele não converteu o projeto para sintaxe Tailwind v4).
   - Selecionar configuração neutra sans-serif para Tailwind v3: estilo `new-york` (ou `default`), cor base `neutral` (sem fontes serifadas), CSS variables `yes`, alias `@/*`.
   - Conferir `components.json` e `src/lib/utils.ts` (`cn`) e garantir que o `init` não inseriu `require("tailwindcss-animate")` em `tailwind.config.js` nem sobrescreveu `@import` no `src/index.css`.

6. **Adicionar os componentes do Magic UI (`shimmer-button` e `border-beam`):**
   - Instalar via registry compatível com o CLI em uso:
     - Com suporte a namespace (`registries` no `components.json`):
       ```bash
       npx shadcn@latest add @magicui/shimmer-button
       npx shadcn@latest add @magicui/border-beam
       ```
     - Ou diretamente pela URL do registry (caso use `shadcn@2.3.0`):
       ```bash
       npx shadcn@2.3.0 add "https://magicui.design/r/shimmer-button.json"
       npx shadcn@2.3.0 add "https://magicui.design/r/border-beam.json"
       ```
   - **Verificações pós-instalação obrigatórias (Tailwind v3 + Strict TypeScript):**
     1. **Imports de animação:** se algum componente importar de `motion/react`, ajustar o import para `framer-motion` (ou instalar o pacote `motion`).
     2. **Keyframes/Animações no Tailwind v3:** se os componentes trouxerem keyframes em sintaxe Tailwind v4 (`@theme inline`), migrá-los para `theme.extend.animation` e `theme.extend.keyframes` no `tailwind.config.js` (ex.: `shimmer-slide`, `spin-around`).
     3. **TypeScript estrito:** garantir zero erros sob `strict`, `noUnusedLocals` e `noUnusedParameters` do `tsconfig.json`.
     4. **Conformidade visual:** ajustar defaults de `borderRadius` (sem pílula `100px`/`999px`) e cores (sem roxo/azul) conforme Seção 3.

7. **Validar build e registrar histórico:**
   - Executar `npm run build` (`tsc && vite build`) dentro de `lib/nickelfox-v1.0.0/` e confirmar compilação limpa sem erros.
   - Confirmar que `edit/src/`, `backup/`, `data/` e `android_app/` permaneceram intocados.
   - Registrar a execução em `Regras/historico_alteracoes.md`.

---

## 5. Critério de Entrega
Ao final da execução do plano, apresentar apenas um resumo curto contendo:
- O que foi instalado/ajustado em `lib/nickelfox-v1.0.0/`;
- Quais adaptações de compatibilidade (Tailwind v3 / ESM / alias `@/` / regras visuais) foram aplicadas;
- Confirmação de que `npm run build` passou sem erros.
