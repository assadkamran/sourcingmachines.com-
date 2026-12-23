# Security review (2026-12-22, local only)

What protects the site now, what is still open, and which points need the owner.

## In place

| Area | Protection |
| --- | --- |
| Admin sign-in | Password plus authenticator code. The database gives no admin rights to a session without the code, so a stolen password is not enough, not even through the API. A second app cannot be added without the first. |
| Sign-in and sign-up | Per visitor and address: 10 sign-in attempts in 15 minutes. Per visitor: 60 sign-in attempts in 15 minutes and 20 sign-ups an hour. Sign-in, reset and confirmation messages do not reveal who has an account. |
| Emails the site triggers | 5 an hour to one address and 20 an hour per visitor. |
| Admin codes | 10 attempts in 15 minutes per admin. |
| Quote requests | 20 per person a day, 60 messages per person an hour, in the database. |
| Listings | 50 new per company a day, 12 photos each, in the database. |
| Uploads | 10 MB, checked by content, at most 60 megapixels. Each photo is re-encoded, which removes location data. Storage itself accepts only JPEG, PNG and WebP up to 5 MB, in the listing's own folder. |
| Supplier applications | Contact, registration number and address are in a table visitors cannot read. The public page gets email or phone only through a function that checks the owner's switch and the approval. |
| Supplier files | Private storage, 10 MB, re-encoded pictures or PDF only, in the company's own folder. A visitor reads a file only while the company is approved, the owner asked to show it and an administrator allowed it. Licenses and supporting documents can never be marked public: the database refuses. A file on record cannot be replaced after review. Owners and administrators use links that expire after 15 minutes. PDFs are downloaded, not opened on this site. |
| Input | Zod on the server for every form, then database constraints. Name and country are required by the database before a request is sent and cannot be cleared afterwards. |
| Buyer details | A supplier sees name, company and country. The email address is not returned by any page, function or notification a supplier can reach. |
| Notifications | The queue holds account ids, no addresses or text. Rights are checked again when an email is sent. Emails leave out prices, messages, reasons and the admin's name. |
| Articles | Visitors read published articles and their covers only. Every write goes through a function that needs an administrator with a code. The text is stored as checked blocks, never as HTML. |
| Orders | A buyer reads only their own orders, an administrator all of them, a supplier none. Nobody writes to them directly. The database works out every amount and refuses an order when the buyer saw another total. |
| Payment messages | `/api/payments/events` is open to everyone, so only the signature counts. The database checks it, the age, the amount and the currency, and takes each message once. No card details reach the site. Messages about real money are refused. Selling is off unless the database and the server are both switched on. |
| In-app notifications | Each person reads only their own. The site cannot write them directly, only mark them as read. They hold no text, prices, reasons or names of buyers. Leaving a company removes its notifications. |
| Return after sign-in | Only fixed paths of this site, checked again each time. |
| Claim links | One per company without an owner, 14 days, single use. They need the invited, confirmed email address as well. Only a hash is stored, and the code sits after the `#`, which browsers do not send, so it is in no server log. |
| Audit log | Nobody can edit or delete entries through the site or API. A trigger also stops the database owner until it is switched off on purpose. The browser tests do that for their own records only. |
| Browser | No framing, no content sniffing, forms post only to this site. |

## Known limits

- **Limits per visitor live in the server's memory.** A restart clears them, and several servers would count separately. Someone with many IP addresses can still guess slowly.
- **The site trusts the last address in `X-Forwarded-For`.** Check this for each new proxy setup.
- **No script restriction (CSP `script-src`) yet.** It needs a value per request, which prerendered pages cannot have. React escapes all text people enter.
- **A buyer can type their own email address into a message or their name.** The site does not block that.
- **Admin sessions** last as long as other sessions. The code is asked at sign-in, not again later.
- **PDFs are not scanned for viruses.** The site checks only that a file is a PDF. Administrators see a warning. Add scanning before real suppliers upload.
- **A confirmed email address proves only that the person reads that mailbox.** The administrator has to judge whether it belongs to the company. Free addresses are not refused.
- **A private link to a file works for anyone who has it** until it expires.
- **Admin reading is not logged.** The audit log records changes, not who opened a conversation.

## Needs a hosted service

- An email service and a verified sending domain, plus a sender for the queue.
- Automatic backups away from this server. Local backups on the same disk do not survive losing the disk.
- Leaked-password check and bot protection (CAPTCHA) in Supabase Auth.
- Error monitoring and uptime alerts.
- HTTPS-only header (HSTS), set on the public proxy.

## Needs a decision

- How long to keep accounts, quote requests, audit entries and backups. Buyers with quote requests cannot be deleted until this is settled.
- Privacy policy and terms, with legal review. They must mention that suppliers see the buyer's name, company and country, and that administrators can read conversations. They must also describe the visit counting (see Phase 13 in `docs/DECISIONS.md`), and settle whether it needs consent.
- How long to keep licenses and other company documents, also of rejected applications. The privacy policy must name them.
- Whether opening a conversation as an administrator should be logged.
- Whether suppliers get an email for new requests and buyer replies. Only listing decisions and supplier replies send one now.
- Whether people can turn notifications off. Settle this before real emails are sent.

## Later feature

File attachments in conversations. They need malware scanning, private storage rules per conversation, size limits and a retention rule.

## Backup and restore (local)

```bash
pnpm db:backup                    # database, roles and photos
pnpm db:backup:check FOLDER       # restores into a throwaway database and counts records
pnpm db:restore FOLDER            # replaces the local database after you type "restore"
```

- Backups hold accounts, email addresses, password hashes and conversations. The folder is readable by its owner only. Encrypt copies that leave the server.
- `db:restore` loads the backup beside the current database, stops Supabase for a moment, then swaps the two. The previous database stays as `before_restore_DATE`. Remove it by hand when you are sure. Photos are added, never removed.
- After a restore, sign in again and check a listing with a photo.
- `.env.local` and `supabase/` are not in the backup.
- The swap was tested on a throwaway database with damaged data. It has not been run on the real local database, so its short stop of the Supabase services is untested.
