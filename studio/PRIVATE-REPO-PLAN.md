# Making Open Studio's source private (owner's choice, 29.11: "private repo + site apart")

Today everything lives in the PUBLIC repo `eladamsalemart/eladamsalem.github.io`: branch `studio` (all source, tools,
agents, strategy docs, history) and `main` (the published site). Goal: the source and its history become private; the
public repo keeps only the built site. The browser-shipped app JS stays readable (it always is); LICENSE (all rights
reserved) is already on both branches.

## Steps (in order; the destructive one asks the owner first)
1. **Private repo.** The owner creates `eladamsalemart/open-studio` (Private, empty) on github.com (one minute), or the
   lead does it in the built-in browser if he is signed in there. The lead pushes every branch and tag of the
   current repo to it (`git push --mirror`). Nothing is lost: this is also the full backup.
2. **Secrets.** The workflows need their secrets in the private repo: `ART_MAIL_PASSWORD`, `SUPABASE_SECRET_KEY`,
   `SUPABASE_ACCESS_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ANTHROPIC_API_KEY` (empty), Apple ones if any.
   Only the owner can copy them (values are never shown); the lead lists them from the old repo's settings page
   and walks him through it. Plus ONE new secret: `SITE_DEPLOY_TOKEN`, a fine-grained token with write access to the
   public repo only (the owner makes it; it never appears in chat).
3. **Workflows move.** In the private repo, every workflow that writes `open-studio/` or `open-studio-desk/` to `main`
   instead checks out the public repo with `SITE_DEPLOY_TOKEN` and pushes only the built folders (`open-studio/`,
   `open-studio-desk/`, the site's own pages and `google81845dabc2b2b517.html`). Scheduled workflows run from the
   private repo's default branch. App health, the visitor robot and the art-map jobs move with them.
4. **Local checkout.** `origin` becomes the private repo; the public one becomes `site`. The bridge, the night shift,
   LEAD.md and CLAUDE.md are updated to the new names.
5. **Public repo cleaned (destructive: ask the owner first, after 1-4 work for a day).** `main` is replaced by a fresh
   history holding only the built site (an orphan commit), the `studio` branch is deleted, old issues with owner
   text are closed silently. GitHub Pages keeps serving eladamsalem.com from `main`.
6. **Check.** The live site, the Lab, a publish run, a Studio spaces run and App health all work from the new setup.

Cost: free (Pages stays on the public repo). Time: about one working session. Not done yet; first task of a fresh
lead session.
