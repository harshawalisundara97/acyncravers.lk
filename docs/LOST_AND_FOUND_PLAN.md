# Lost & Found Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let signed-in people post lost and found items, prove ownership privately, and swap mobile numbers only after the finder confirms.

**Architecture:** Two tables (`LostFoundPost`, `LostFoundReply`) and one pure rules file that decides whose turn it is and what each viewer may see. Server actions lock the post row before changing a reply, as rental bookings do. Pages render only the view objects the rules return.

**Tech Stack:** Next.js 16 (Cache Components), Prisma 7 + PostgreSQL, Zod, Vitest, Tailwind v4. No new dependencies.

**Spec:** [LOST_AND_FOUND_DESIGN.md](LOST_AND_FOUND_DESIGN.md)

## Global Constraints
- No commit, push, branch or deploy without the owner's approval, so tasks end with a test run instead of a commit. The migration runs on the local database only.
- `requireUser` / `requireRole` in every protected page and action; Zod on all input.
- Phone numbers and the proof detail never leave the server unless `replyView` returns them.
- Limits: 5 unfinished posts and 10 waiting replies per account; one reply per person per post; 90 days on the list; 24 posts per page.
- Theme tokens only, no hard-coded colours. Session reads sit inside `<Suspense>`.
- SMS + email: new reply, owner says it's theirs, match. Email only: declined. No numbers or proof in any message.

## Review Focus
1. Two confirmations at once, or a close during a confirmation: one wins, the other gets a clear message (Task 2).
2. Numbers typed as `077 123 4567`, `077-1234567`, `+94 77 123 4567` or `0094…` in a title or description are refused; an IMEI or date is not (Task 1).
3. Signed out and pressing "I found something": sign in, then land on the found form (Task 4).
4. A refused save keeps every typed field, including the selects (Task 4).
5. An admin hides a matched post: numbers disappear and answers are refused (Tasks 1, 2).

## Files
| File | Responsibility |
|---|---|
| `prisma/schema.prisma` + migration `lost_found` | Tables and enums |
| `src/lib/lost-found/rules.ts` | Labels, limits, turns, visibility, filters (pure) |
| `src/lib/lost-found/schemas.ts` | Zod input |
| `src/lib/lost-found/actions.ts` | Create, reply, answer, finish, edit proof |
| `src/lib/lost-found/queries.ts` | Reads (server-only) |
| `src/lib/notifications/{messages,notify}.ts` | Four messages + `notifyLostFound` |
| `src/lib/uploads/{limits,cloudinary}.ts` | Two folders; strip photo metadata |
| `src/components/lost-found/*` | Banner, card, post form, reply form, reply actions, post controls |
| `src/app/lost-found/{page,new,mine,[id]}` | Public and signed-in pages |
| `src/lib/admin/*`, `src/app/admin/lost-found/page.tsx` | Hide / unhide, audited |

---

### Task 1: Tables, rules and input checks
**Produces:**
- Enums `LostFoundKind` (LOST, FOUND), `LostFoundCategory` (PHONE, SUNGLASSES, BAG_WALLET, KEYS_ID, CLOTHING, RAVE_GEAR, OTHER), `LostFoundPostStatus` (OPEN, MATCHED, RETURNED, CLOSED), `LostFoundReplyStatus` (OWNER_CHECK, FINDER_CHECK, MATCHED, DECLINED, CLOSED).
- `LostFoundPost`: userId, kind, category, title, description, eventId? (SetNull), eventName, happenedOn (date), spot?, photoUrl?, contactPhone, proofDetail?, status, hiddenAt?, hiddenReason?. `LostFoundReply`: postId, userId, message, photoRef?, contactPhone, status; unique `[postId, userId]`.
- `containsMobile(text): boolean`, `firstReplyStatus(kind)`, `whoseTurn(kind, replyStatus): "poster" | "replier" | null`
- `canViewPost(post, viewerId, hasReplied): boolean`: hidden → poster only; OPEN / MATCHED → everyone; RETURNED / CLOSED → poster and repliers
- `replyView(post, reply, viewerId): ReplyView | null` with `myTurn`, `proof`, `phone`, `otherName`
- `listedPostWhere(now)`, `parsePostFilters(raw)`, `postListWhere(filters, now)`, `postsHref(filters, page?)`, `myTurnWhere(userId)`
- `lostFoundPostSchema`, `lostFoundReplySchema`, `answerSchema`, `finishSchema`, `proofSchema`

- [x] Write `rules.test.ts` and `schemas.test.ts`: turns for both kinds; proof visible to the replier only in FINDER_CHECK / MATCHED on lost posts; phone visible only when reply and post are both MATCHED and the post isn't hidden; strangers get `null`; phone patterns (Review Focus 2); lost posts need a proof detail and found posts drop it; bad filters ignored.
- [x] Run `npx vitest run src/lib/lost-found`; expect failure (modules missing).
- [x] Add the models, run `npx prisma migrate dev --name lost_found`, write `rules.ts` and `schemas.ts`.
- [x] Re-run; expect pass.

### Task 2: Actions
**Consumes:** Task 1. **Produces** (all `(prev, FormData)`):
- `createPost` → redirects to `/lost-found/<id>`; `replyToPost`; `answerReply` (`answer`: yes / no); `finishPost` (`outcome`: returned / close / reopen); `updateProof`

- [x] Write `actions.test.ts`: caps; own post refused; second reply refused; event must be published and started; future date refused; only the person whose turn it is can answer; yes moves OWNER_CHECK → FINDER_CHECK → MATCHED and matches the post; an answer on a matched, closed or hidden post is refused; returned / close / reopen set the other replies as designed; proof can't change after a reply; photos must be the user's own signed uploads.
- [x] Run; expect failure. Write `actions.ts`, locking the post row (`SELECT … FOR UPDATE`) before every reply or status change, then re-reading. Re-run; expect pass.

### Task 3: Messages and photo privacy
**Produces:** `notifyLostFound(replyId, event: "received" | "claimed" | "matched" | "declined", to?: "poster" | "replier")`; upload folders `lost-found` (public) and `lost-found-replies` (private).

- [x] Test first: each event reaches the right side; declined sends no SMS; no message contains a phone number or the proof; the reply folder is private; uploads to both folders strip metadata and other folders' signatures don't change.
- [x] Implement; run `npx vitest run src/lib/notifications src/lib/uploads`; expect pass.

### Task 4: Pages and forms
- [x] `queries.ts`: `listPosts`, `listedEventNames`, `getPost` (cached), `pickableEvents`, `countMyTurn`, `myPosts`, `myReplies`. List queries never select phone or proof.
- [x] `/lost-found` (filters, pages, "N replies need your answer"), `/lost-found/new?kind=`, `/lost-found/<id>` (`noindex`), `/lost-found/mine`.
- [x] Forms submit through `onSubmit` + `startTransition`, as the event form does, so selects survive a refused save. The photo field shows only when Cloudinary is configured.
- [x] Copy: ID / bank card / lock screen warning on the found form; "Meet in a public place and never pay first" on a match; a warning beside "That's mine".

### Task 5: Homepage ad and menu
- [x] Add `LostFoundBanner` between the category links and Featured on `/`: heading "Lost something at the rave?", buttons "I lost something" and "I found something", link "Browse".
- [x] Add "Lost & Found" to `mainNav`; extend `site-header.test.tsx`.

### Task 6: Admin
- [x] Test first: `hideLostFoundPost` / `unhideLostFoundPost` need ADMIN and a reason, and write `lostFound.hide` / `lostFound.unhide` audit rows.
- [x] `/admin/lost-found` with search, hidden-only filter and moderation; admin menu link; audit link target.

### Task 7: Verify and document
- [x] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`.
- [x] Real local database: both flows end to end, and two confirmations at once leave exactly one match.
- [x] Browser: both flows with temporary accounts (deleted after), desktop, 768px header and 375px.
- [x] Update `PROGRESS.md`, `REQUIREMENTS.md`, `PROJECT_MAP.md`, and add T-23 to `IMPLEMENTATION_PLAN.md`.
