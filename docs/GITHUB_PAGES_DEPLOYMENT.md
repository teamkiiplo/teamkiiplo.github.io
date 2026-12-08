# Free GitHub Pages Deployment Guide

This guide explains how to host the Team Kiiplo static website (`site/`) on **GitHub Pages** for **$0/month**, publish updates automatically, and replace `TBD` placeholders once official emails and handles are finalized.

---

## Why GitHub Pages Is 100% Free

- **Public GitHub repositories get free GitHub Pages hosting** with automatic HTTPS (`https://`), global CDN delivery, and free GitHub Actions deployment minutes.
- **No servers, no monthly bills, and no credit card required.**
- Because `site/` is pure HTML, CSS, and JavaScript with zero build dependencies, it deploys cleanly in seconds via `.github/workflows/deploy-pages.yml`.

---

## Step 1: Create a Public GitHub Repository

1. Sign in to GitHub (or create an organization account for Team Kiiplo).
2. Click **New Repository**.
3. Set a repository name (for example: `team-kiiplo`).
4. Choose **Public** (required for free GitHub Pages on the standard free plan).
5. Leave **Initialize this repository** unchecked so you can push this local repo cleanly.
6. Click **Create repository**.

---

## Step 2: Push This Repository to GitHub

From `/home/ethan/team-kiiplo`, run:

```bash
git init -b main
git add .
git commit -m "Initial launch: Team Kiiplo Volunteer Services & HR Hub"
git remote add origin https://github.com/YOUR_USERNAME_OR_ORG/team-kiiplo.git
git push -u origin main
```

Replace `YOUR_USERNAME_OR_ORG` with your actual GitHub username or organization name.

---

## Step 3: Enable GitHub Pages (Source: GitHub Actions)

1. Open your repository on GitHub.
2. Go to **Settings** -> **Pages** (in the left sidebar).
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Go to the **Actions** tab and confirm the **Deploy Team Kiiplo Site to GitHub Pages** workflow runs (or click **Run workflow** manually).
5. Once the workflow finishes with a green checkmark, GitHub will display your live site URL:
   - `https://YOUR_USERNAME_OR_ORG.github.io/team-kiiplo/`

Every future push to `main` that changes `site/` or `data/` will automatically redeploy the website.

---

## Step 4: Optional Custom Domain (Later)

If Team Kiiplo later registers a custom domain:

1. Open **Settings** -> **Pages** -> **Custom domain**.
2. Enter your domain and click **Save**.
3. Configure your DNS `A` / `CNAME` records as instructed by GitHub, then check **Enforce HTTPS**.

---

## Step 5: Checklist for Swapping `TBD` Placeholders

All unverified contact details and not-yet-created social accounts are intentionally marked **`TBD`** across the repository. Once official channels are confirmed, update them in one clean pass:

1. **Central Data File:** Update `contacts`, `socials`, and `github_repo_url` in `data/kiiplo_catalog.json`.
2. **Sync to Website:** Run `python3 scripts/sync_site_assets.py` so `site/data/kiiplo_catalog.json` matches `data/kiiplo_catalog.json`.
3. **Front Door & Docs:** Replace `TBD` URLs and contact slots in:
   - `README.md`
   - `docs/CONTACT_AND_SOCIAL_PATHWAY.md`
   - `hr/templates/VOLUNTEER_APPLICATION.md` (and any other HR docs with `TBD` contact references)
4. **Verify Before Pushing:** Run `python3 scripts/validate_repo.py` to confirm all checks pass.
5. **Commit & Push:** Push to `main` — GitHub Actions will validate and redeploy automatically.
