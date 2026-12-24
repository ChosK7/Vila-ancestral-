# Vila Ancestral — Evolução por Turnos

Jogo web de estratégia por turnos em português brasileiro. Você começa com dois aldeões neolíticos, Enki e Inanna, colhendo trigo, e evolui a vila até uma próspera metrópole com muralhas e zigurate.

A vitória é construir o Grande Zigurate.

## Como jogar

- Designe aldeões para trabalhos: agricultor, lenhador, pedreiro, oleiro, ancião, guarda e construtor.
- Colete comida, madeira, pedra, argila e conhecimento.
- Construa moradias, celeiro, poço, olaria, muralhas e o zigurate.
- Pesquise tecnologias para avançar de era.
- Sobreviva a eventos aleatórios e às estações.

Regras de tempo: 1 dia de jogo dura 15 minutos reais. Há refeições às 6h, 12h e 19h30, estações de 20 dias e ciclo dia/noite. O progresso é salvo no navegador, em `localStorage`.

São 4 eras, 8 tipos de trabalho, 13 construções, 12 tecnologias e 7 eventos aleatórios.

## História

Enki e Inanna chegam a um vale fértil com duas foices e uma promessa: erguer uma vila que dure mais que eles. O botão **História** mostra a introdução, um objetivo por era (cumprir rende +15 Conhecimento) e a crônica da vila, que registra eras, construções, eventos, mortes e a vitória. Cada evento oferece duas escolhas com consequências diferentes — e as trocas só valem o que a vila realmente tem para pagar.

## Como rodar

Pré-requisitos: [Bun](https://bun.sh) ou Node.js 20+.

```bash
bun install
bun run dev
```

O jogo abre em `http://localhost:3000`.

Outros comandos:

```bash
bun run build    # gera a versão de produção em dist/
bun run preview  # serve a versão de produção
bun run lint     # verificação de tipos com tsc --noEmit
```

Não é necessária nenhuma variável de ambiente: o jogo roda 100% no navegador.

## Tecnologias

- React 19 + TypeScript
- Vite 8
- Tailwind CSS 4
- Three.js, para a cena 3D da vila
- Lucide, para os ícones

## Estrutura

```text
src/
  App.tsx            # orquestra o jogo, modais e save
  game/              # Simulation, ResourceSystem, JobSystem, BuildingSystem,
                     # GameClock e ScheduleSystem
  three/             # cena 3D, meshes de construções, personagens e ambiente
  components/        # barra de recursos, tarefas, construções, tecnologias, etc.
  data/initialData.ts # eras, aldeões, construções, tecnologias e eventos
  types/game.ts      # tipos de GameState, recursos, aldeões e construções
  utils/             # áudio procedural e ciclo de tempo
```

## Deploy

O projeto é um site estático gerado por `bun run build`. A forma recomendada é publicar na Vercel, com build `bun run build` e diretório de saída `dist/`. Cada pull request gera uma prévia para testar antes de ir ao ar.

## Estado do projeto

Migração concluída para fora do AI Studio: sem dependência de chave do Gemini nem de URL injetada pelo ambiente. As dependências de servidor não utilizadas (`@google/genai`, `express` e `dotenv`) foram removidas.

Próximos passos sugeridos: testes para `ResourceSystem`, `Simulation` e `GameClock`; quebrar `ThreeVillageScene.tsx` em módulos menores; versionar o save do `localStorage`; e um playtest de balanceamento do início até o zigurate.
