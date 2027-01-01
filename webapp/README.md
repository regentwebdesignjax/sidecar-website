# Sidecar web app

The browser version of Sidecar: sign up or sign in, and manage the same budget
as the iPhone app. It is a static site that talks straight to the
app's Supabase project. There is no server of its own, and the database's own
rules decide who can see and change what.

Covered so far: sign-up, sign-in, starting a budget, Home, adding, editing and splitting transactions, moving
funds, funding several envelopes at once, Activity, upcoming paychecks and bills,
paycheck splits, reports with search and a two-year look back (the iPhone app has
neither in its reports), CSV export and live updates. Creating, editing,
ordering and deleting envelopes and groups is here too, and so is sharing:
inviting people, changing their access, joining with a code and leaving.
Deleting a budget or an account is still only in the iPhone app.

## Running it

```bash
cd webapp
npm install
npm run dev       # http://localhost:5173, against the live database
npm test
npm run build     # type check, then a static build in dist/
```

It uses the real database unless `.env.local` says otherwise (see
`.env.example`), so anything you change while developing changes a real budget.

The budget maths in `src/domain/` is ported from the iPhone app. If a rule
changes there, change it here too, along with its test.

## Deploying

This needs its own Netlify site, separate from the marketing site:

1. **Netlify**: add a new site from this repository and set **Base directory** to
   `webapp`. The rest comes from `webapp/netlify.toml`.
2. **Domain**: add `app.sidecar.regentmediagroup.com` to that site and create the
   DNS record Netlify shows.
3. **Supabase, Authentication, URL Configuration**: add
   `https://app.sidecar.regentmediagroup.com/` to the redirect URLs. Google and
   Apple sign-in need it. Email sign-in doesn't.
4. **Google**: the Google provider in Supabase needs a *web* client ID and secret,
   whose authorised redirect is the Supabase callback URL.
5. **Apple**: the Apple provider needs a Services ID listed *first* among its
   client IDs, with the iPhone app's bundle ID after it, and a secret key. Apple
   makes that secret expire after at most six months, so it has to be renewed.

Only the publishable Supabase key belongs here. Never add the `service_role` key.

## Changing the domain

Add the new domain in Netlify, add its address to the Supabase redirect URLs, and
keep the old one redirecting for a while. Nothing in the code names the domain.

If the Supabase project itself changes, update `src/data/client.ts` and the
`connect-src` rule in `netlify.toml` together, or the browser will block it.
