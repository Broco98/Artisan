# Artisan

Run every check (fmt, clippy, tests, sqlx, typecheck, the no-comments and FSD lint, E2E, the server architecture test) with `scripts/check.sh`; never retype the commands. See `docs/agents/checks.md`.

Disk: every worktree grows its own 5–20 GB Cargo `target/`. `scripts/check.sh` clears the `target/` of merged worktrees as it starts. Reuse `.claude/worktrees/docs` for docs-only and ops commits, and run `scripts/disk.sh clean <name>` when you abandon a worktree. See `docs/agents/disk.md`.

Keep code, scripts and configuration free of comments. Express behavior through names and tests. Record implementation rationale in `docs/design/` and lasting decisions in `docs/adr/`. Start with `docs/design/README.md` and update the relevant notes when the reasoning changes.

Screens: put every element you add or keep on a screen, a prototype, or a screen proposal through the three questions, and table the answers per element in the PR. See `docs/agents/screen-elements.md`.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues on `Broco98/Artisan` (public), via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, each named after its role. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Two agents

`matt` works through Matt Pocock's skills and owns what it writes (code, branch, PR, docs); `poteto` works through pstack's `poteto-mode`, tries to break the change and only reports. See `docs/agents/matt-and-poteto.md`.

### Frontend design

The `impeccable` skill in `.claude/skills/impeccable/`, vendored unmodified from upstream, for designing, reviewing and polishing screens. See `docs/agents/impeccable.md`.
