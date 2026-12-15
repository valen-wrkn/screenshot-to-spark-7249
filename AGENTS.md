<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Prototype architecture

- Keep skills domain rules, schemas and data mapping in `src/features/skills`; seed reference data such as skills through database migrations and keep the fictional TypeScript seed only as test fixtures so authenticated screens never fall back to public demo data.
- Put cycle screens under the client-only `_authenticated` layout with a shared shell and initial TanStack Query loader; keep `/auth` public so magic links and hard refreshes hydrate the browser session before private reads.
- Persist through authenticated TanStack server functions using the user-scoped client; keep elevated credentials out of ordinary reads so RLS remains the security boundary.
- Keep role assignments in `user_roles` and link accounts to Personas by verified Auth identity/email, without profile records; privilege changes require database-validated superadmin access to prevent escalation.
- Restrict simulation to authenticated superadmins and forward its effective-person header only after server authorization; database policies scope every simulated read/write and exclude both the effective and actual person's talent.
- Store security-definer RLS helpers in the unexposed `skills_private` schema with public invoker wrappers; this avoids recursive RLS without exposing privileged functions as public API endpoints.
- Preserve existing request middleware and attach browser bearer tokens in function middleware; register one root auth subscriber for identity events and clear private query data on sign-out to prevent cross-account cache leaks.
- Offer email and password sign-in beside magic links and create accounts through the Auth admin API; the default Auth mailer only delivers to project team members, so invited people cannot rely on emailed links.
- Defer router and query work from Auth identity callbacks until the next task; this lets magic-link initialization finish before route guards and bearer attachment read the session.
- Keep feedback AI behind authenticated server functions with database-validated effective-person edit permissions; never persist source transcripts, and add reviewed summaries to the existing conversation draft so generation cannot save or share feedback.
- Pass the conversation person's name and position from the database to the feedback model and have it flag whether that person is mentioned; multi-person transcripts must never leak other people's feedback into a record.
- Generate AI Gateway declarations into `.lovable/ai-gateway` and include the augmentation in TypeScript configuration; this keeps generated declarations intact without relaxing the project's strict source lint rules.
- Store Bet plans, events and audit separately from shareable feedback; use an authenticated atomic database action with explicit effective-role checks and read-only RLS-scoped queries so no partial lifecycle writes or self-disclosure can occur.
- Derive Bet deadlines and reminders from event dates; the test clock is a single client-safe flag, applies only to superadmin views and never triggers external sends.
- Keep calendar event IDs stable and bump the Bet sequence on changes so updates and cancellations replace imported invitations.

## Linting

The `lint` script runs ESLint, then Oxlint with the strict rule set in
`tools/oxlint/strict.ts`, which `oxlint.config.ts` loads. Run it after
changing code and fix each finding in the code: do not disable a rule, add an
ignore, or add a cast to make it pass. The set is stricter than a usual React
setup: no `as` casts, `any` or `console`; named imports, not `import * as`;
return types on exports; braces on every `if`; explicit conditions
(`value !== null`, not `value`). Some rules read types, so fix type errors
first. `oxlint.config.ts` turns off the rules the starter files and
`src/components/ui/` break as shipped: add nothing to those lists. Oxlint
skips the files Lovable Cloud and Lovable Auth generate under
`src/integrations/`. Both tools skip the Lovable Emails files
(`src/routes/lovable/email/`, `src/routes/email/unsubscribe.ts`,
`src/lib/email-templates/`), companion apps (`expo/`, `mobile/`, `desktop/`),
`.lovable/` and agent tooling folders. The script reports ESLint errors only;
formatting is a warning, which `bunx eslint .` shows and `bunx eslint --fix .`
applies. Oxlint runs only after ESLint passes. When Lovable reports a `lint`
build error, that is this script failing after your last edit. The rules
belong to this project, so change one only when the user asks for a different
standard. Only Oxlint loads `tools/oxlint/`, `@cloudflare/oxlint-config`,
`@oxlint/plugins` and `oxlint-tsgolint`, so keep them even when a tool reports
them unused.
- Load people data the user supplies straight into the database, never through migrations or repo files; real names and emails stay out of version control and the fictional seed remains the only fixture.
- Mirror the database's Bet check-in days in `betSchedule` and its plan rules in `planProblem`; screen and database must not drift.
- Leaders only propose Bets; superadmin confirmation starts schedules, so unreviewed Bets never trigger check-ins.
- Resolve proactive Bet recipients from server-only configuration and return only eligibility to the browser; this keeps recipient identity out of source and preserves review access independently of notices.
- Derive the People inbox and its navigation count from `reviewInbox` using the existing RLS-scoped snapshot; preserve Bet notice eligibility and reuse authorized proposal/calibration actions so the inbox never creates separate workflow state.
