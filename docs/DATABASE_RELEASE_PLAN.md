# Database release plan

How to bring each database up to date safely. Prepared 1 January 2027. **Nothing here has been run on a hosted database.** Every hosted step needs the owner's approval.

## Where each environment stands

| Environment | Database | Migrations waiting |
|---|---|---|
| Development | PostgreSQL on this computer | 4: `session_version`, `suspend_shop_hide_rental`, `vendor_contact_phone`, `seller_terms_acceptance` |
| Preview | None set in Vercel | All 21, on a new database |
| Production | Neon, Singapore, Free plan | 9 expected, because the live code has the first 12. Not checked directly |

Use only a new Preview deployment for rehearsals, never one made before the Preview database exists.

## The nine migrations, in order

Prisma applies them in this order by itself.

| Migration | What it does to existing rows |
|---|---|
| `20261222140000_cod_accounting` | New tables, and optional columns on shops and order parts |
| `20261222170000_commission_default_platform_coupons` | New column with default 0. **Fails if any order part has a negative discount** |
| `20261222200000_rate_limits` | New table and an index |
| `20261222220000_session_version` | New column with default 0. The new code cannot sign anyone in without it |
| `20261222230000_suspend_shop_hide_rental` | Optional columns |
| `20261222235000_vendor_contact_phone` | Optional column |
| `20261222240000_seller_terms_acceptance` | New table |
| `20261224174259_lost_found` | New tables |
| `20261229150000_order_checkout_key` | Optional column, unique. Stops duplicate orders. Starts empty, so nothing can clash |

## Local rehearsal, 1 January 2027

Done on throwaway local databases, built at the live site's 12 migrations and filled with 837 made-up rows in 24 tables.

| Step | Result |
|---|---|
| Back up with `pg_dump`, restore elsewhere | Exit 0. Every row identical |
| Apply the nine migrations | Exit 0. All applied |
| Compare the old data afterwards | Every row identical |
| Apply again | Nothing left to apply |
| Compare the database with `schema.prisma` | No difference |
| Write an order the way the live site does, on the new database | Works, so the old site can keep running between the migration and the deploy |
| Repeat with one negative discount | Stops with an error at the second migration, exit 1 |

**Not proven:** Neon itself, real Production data, and how long the migrations take there.

## Checklists

### Development
- [ ] `npx prisma migrate status` lists the 4 above
- [ ] `npx prisma migrate deploy` (not `db:reset`, which erases the database)
- [ ] Status says up to date

### Preview
The Neon Free plan includes 10 branches for each project, so this needs no paid plan today. Branches share the plan's 1 GB.

- [ ] In the Neon project, create a **schema-only** branch named `preview`. A normal branch would copy real customers' details. Schema-only branches are [marked Beta](https://neon.com/docs/guides/branching-schema-only)
- [ ] In Vercel, add the branch's **pooled** address as `DATABASE_URL`, for Preview only
- [ ] With the branch's **direct** address: `DATABASE_URL="<direct>" npx prisma migrate status`. If it does not list the migrations correctly, create an empty database on the branch and use that instead
- [ ] `DATABASE_URL="<direct>" npx prisma migrate deploy`, then `npx prisma db seed` with a test admin
- [ ] Deploy the release commit to Preview
- [ ] Place a test order, and check that it does not appear in Production
- [ ] Delete every older Preview deployment

### Production
Ask for approval before each step.

- [ ] The same commit has passed on Preview
- [ ] With the **direct** address, `npx prisma migrate status` lists exactly the 9 above and no failed ones. If not, stop
- [ ] `select count(*) from "VendorOrder" where "discountCents" < 0;` returns 0
- [ ] `pg_dump -Fc "<direct>" -f acyncravers-YYYYMMDD.dump`. It holds personal data: keep it encrypted and out of the project folder
- [ ] Restore the dump into an empty database and compare row counts
- [ ] Rehearse on a temporary Neon branch copied from Production, then delete that branch
- [ ] `DATABASE_URL="<direct>" npx prisma migrate deploy`
- [ ] Status says up to date, and the old site still opens
- [ ] Deploy the new code straight away and run the [smoke test](LAUNCH_CHECKLIST.md)

## If something goes wrong

Prisma has no automatic undo.

| Problem | What to do |
|---|---|
| A migration stops with an error | The old site keeps working. Do not deploy. Keep the message, find the cause, fix the data, then use `prisma migrate resolve` as Prisma's message explains. Rehearse the fix on a branch first |
| Migrated, but the new code is faulty | Go back to the previous deployment in Vercel. The old code works with the new database, so leave the database alone |
| Data is damaged | Put the site on hold. Restore into a **new** Neon branch and check it before switching. Free plan history reaches back at most [6 hours](https://neon.com/docs/introduction/plans), so the dump may be the only copy |

Orders placed after the backup are lost if you restore it. Release at a quiet time.
