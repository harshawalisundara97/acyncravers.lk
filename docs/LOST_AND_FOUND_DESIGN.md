# Lost & Found — Design

> Status: **approved by the owner and built** (2026-12-24, T-39). Build plan: [LOST_AND_FOUND_PLAN.md](LOST_AND_FOUND_PLAN.md).
> Lines marked *(my call)* were decided by Claude, not the owner. Change any of them.

## What and why
People lose phones, sunglasses and rave gear at EDM and progressive events, and there is no shared place to look for them. Lost & Found lets the community post lost and found items, prove who owns them, and swap contact numbers safely. The name is a nod to Guy J's label.

## Owner decisions
- A homepage ad tells people they can post what they lost.
- A Lost & Found section is open to the community.
- Both kinds of post exist: "I lost this" and "I found this".
- Whoever claims an item must prove it is theirs.
- Contact numbers are shared only after that check.

## Goals
- Posting takes about a minute on a phone.
- No phone number or proof detail is ever public.
- The person holding the item decides who gets it.

## Not in this version
Chat, public comments, rewards or payments, courier delivery, automatic matching of lost and found posts, and a "report post" button. Admins can't read private replies.

It has failed if a stranger can collect phone numbers from it, or claim an item just by reading the post.

## Approaches
| Approach | Trade-off |
|---|---|
| **A. Private replies with accept / decline (recommended)** | Same pattern as rental bookings, so most of it is familiar code. Each reply gets a yes or no, with no back-and-forth. |
| B. Private chat for each item | More flexible, but needs messaging, unread counts and abuse handling. Much bigger. |
| C. Public comments with phone numbers | Smallest, but it exposes numbers and gives the proof away to fake claimers. Goes against the goals. |

Approving this document picks A.

## How it works

### One rule for both kinds of post
Proof comes first, then the finder confirms, then both numbers appear.

**Found post** (a finder has the item)
1. The finder posts it and leaves out one identifying detail.
2. Someone claims it and must describe something the post doesn't say, with an optional photo.
3. The finder chooses "It matches, share numbers" or "Doesn't match".

**Lost post** (an owner is looking for it)
1. The owner posts it and also writes a **private proof detail**, such as "lock screen is my dog". It is never public.
2. A finder replies with where they found it, with an optional photo.
3. The owner chooses "That's mine" or "Not mine". "That's mine" shows the proof detail to that finder.
4. The finder chooses "It matches, share numbers" or "Doesn't match".

The proof is written when posting and locks at the first reply, so a fake owner can't copy it from the finder's photo.

### Statuses
- **Post:** `OPEN → MATCHED → RETURNED`, or `CLOSED` by the poster. If a handover falls through, the poster can reopen a matched post; that reply is then closed.
- **Reply:** `OWNER_CHECK` (lost posts only) `→ FINDER_CHECK → MATCHED`, or `DECLINED`, or `CLOSED`.
- Only one reply can be matched at a time, enforced by locking the post row as bookings lock the rental row.
- While a post is matched, other replies wait. Marking it returned or closed closes them.
- Numbers are visible only to the matched pair, and only while the post is `MATCHED`.

## Pages
| Page | Who | What |
|---|---|---|
| `/` | everyone | Ad below the category links, above Featured |
| `/lost-found` | everyone | Open posts, newest first. Filters: lost/found, item type, event, search. Signed-in users also see how many replies need their answer |
| `/lost-found/new` | signed in | One form, set to lost or found by the button used |
| `/lost-found/<id>` | everyone | The post. The poster sees replies; a replier sees only their own |
| `/lost-found/mine` | signed in | My posts and my replies, with those needing an answer first |
| `/admin/lost-found` | admin | Search, hide with a reason, unhide |

Homepage ad:

```
+----------------------------------------------------------+
|  LOST & FOUND                                            |
|  Lost something at the rave?                             |
|  Phone, sunnies, rave gear: post it, let the crowd help. |
|  [ I lost something ]  [ I found something ]   Browse -> |
+----------------------------------------------------------+
```

"Lost & Found" also joins the main menu. The look uses the site's own neon theme, never the label's logo or artwork.

## What a post holds
- **Public:** lost or found, item type, title, description, event, date, spot at the venue (optional), one photo (optional), and the poster's first name.
- **Private:** the poster's mobile number, and the proof detail on lost posts.
- **Item types** *(my call)*: phone, sunglasses, bag or wallet, keys or ID, clothing, rave gear, other.
- **Event:** picked from published events that have already started, or typed in. The name is saved on the post, so deleting the event doesn't break it.

A reply holds a message, a mobile number and one optional photo, all private.

## Safety rules
- Every action checks on the server who is signed in and whose turn it is.
- Numbers and proof details are left out of the page data until that viewer may see them, not just hidden on screen.
- Titles and descriptions containing a Sri Lankan mobile number are refused, with a message saying why.
- Reply photos use private uploads with short-lived links, like vendor documents.
- One reply per person per post, and a declined reply is final, so nobody can keep guessing. You can't reply to your own post. *(my call)*
- At most 5 open posts and 10 waiting replies per account. *(my call)*
- Posts older than 90 days drop off the list; their page still works. *(my call)*
- Individual post pages are kept out of search engines. *(my call)*
- The form warns finders not to photograph IDs, bank cards or lock screens. The match screen says to meet in a public place and never pay first.
- Hiding and unhiding are written to the admin audit log.

## Messages
SMS and email go out for: a new reply, "the owner says it's theirs", and a match. A declined reply sends email only. Each one links to the site and never contains a number or the proof.

## Constraints
- **SMS and email are in test mode.** Until live keys are set, people see replies only on the site.
- **Photos need Cloudinary keys.** The photo field is hidden when uploads aren't configured, and posting works without it.
- The database change only adds tables. Running it on production needs the owner's approval, as does any commit or deploy.

## Known gap
A fake finder who convinces an owner to press "That's mine" will see the proof detail and, by confirming the match, the owner's number. The owner can then reopen the post, but can't take the number back. To lower the risk, the "That's mine" button warns the owner to press it only if the finder's details really fit.

## Left to the builder
- Code goes in `src/lib/lost-found/` and `src/components/lost-found/`, following `bookings` and `events`. Reuse `sriLankaMobile`, `requireUser`, `recordAudit`, `notify.ts` and `ImageUpload`.
- Two new upload folders: one public for posts, one private for replies.
- Check that the extra menu link fits at 768px, and that uploaded photos don't expose GPS location.

## Done when
- Both flows work from post to returned, with two accounts, on desktop and at 375px.
- Tests show that numbers and proof stay hidden from everyone else at every step.
- Two matches accepted at the same moment leave exactly one.
- Tests, lint, typecheck and build pass.
