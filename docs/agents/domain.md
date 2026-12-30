# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root, or
- **`GLOSSARY-MAP.md`** at the repo root if it exists: it points at one `GLOSSARY.md` per context. Read each one relevant to the topic.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in. In multi-context repos, also check `src/<context>/docs/adr/` for context-scoped decisions.

This repo is **single-context**: one `GLOSSARY.md` and one `docs/adr/` at the root.

Other design docs worth reading when the topic touches them:

- `docs/user-stories.md`: what Artisan does, completion conditions, the tech layout, things to verify while building, and the build order
- `docs/design/`: why the code is the way it is, and its traps, per area (code has no comments, so this is where that knowledge lives). Read the file for the area before changing it, and update it when the reason changes
- `docs/research/`: findings on external APIs, Tistory automation, Rust DB access, and MCP authentication, with sources
- `docs/product.md`: who Artisan is for, what it deliberately leaves out, and the build order
- `docs/learning/`: study notes comparing Artisan with other tools (Ghost, RSS)

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## Where to put what you write

This repo is public, so committing a document publishes it. Only documents that code or decisions lean on belong here ([ADR 0045](../adr/0045-repo-keeps-what-code-and-decisions-lean-on.md)).

| What you wrote | Where it goes |
| --- | --- |
| A decision that holds across areas | `docs/adr/` |
| Design reasons, constraints and traps of one area | `docs/design/` |
| Research that code or a decision leans on (external APIs, libraries, fonts, screen design references) | `docs/research/` |
| Business direction, pricing, competitor research | The owner's memory, not the repo |
| Work records (usability checks, progress notes) | The owner's memory, not the repo |

For research about another product, go by its use: looking at it to design a screen or a feature is `docs/research/`; weighing where Artisan wins or loses, or what to charge, is memory.

Until Artisan has its memory feature, the owner's memory lives only on the owner's computer. Don't commit such a document, even on a branch. If you weren't told where to save it, hand the findings back in your report and say they belong in memory. Don't link to memory documents from the repo or copy their contents into it.

## File structure

Single-context repo (most repos):

```
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-event-sourced-orders.md
│   └── 0002-postgres-for-write-model.md
└── src/
```

Multi-context repo (presence of `GLOSSARY-MAP.md` at the root):

```
/
├── GLOSSARY-MAP.md
├── docs/adr/                          ← system-wide decisions
└── src/
    ├── ordering/
    │   ├── GLOSSARY.md
    │   └── docs/adr/                  ← context-specific decisions
    └── billing/
        ├── GLOSSARY.md
        └── docs/adr/
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_
