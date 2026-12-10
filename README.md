# Islamic Inheritance Calculator (Front End)

An Arabic web app that helps people understand an Islamic inheritance case: enter the heirs, and see each heir's share and ratio, with your cases saved privately to your account.

This repo is the React front end. It talks to a serverless back end on AWS (kept private).

**Status:** working MVP. Next steps are listed in [ROADMAP.md](ROADMAP.md).

---

## Screenshots

*Made-up cases only.*
<img src="docs/screenshots/new-case.png" alt="New Case" width="360">
<img src="docs/screenshots/case-detail.png" alt="Shares and ratios" width="360">
<img src="docs/screenshots/list-cases.png" alt="List Cases" width="360">

---

## The problem

Islamic inheritance rules are precise and often hard to follow. Families usually wait for a scholar or a lawyer just to understand who receives what. They need a clear first answer they can check, in Arabic, without sharing private family details publicly.

## How I approached it

1. **Scope the MVP:** one job done well. Enter a case, get each heir's share and ratio, and keep a private history of cases.
2. **Trust first:** secure sign-in (AWS Cognito with PKCE) and per-user data from day one, because these are private family matters.
3. **Fit the user:** Arabic, right-to-left, simple forms (relationship + count per heir), works on a phone.
4. **AI assists, it doesn't decide:** the tool explains the result so a person can verify it.
5. **Plan it like a delivery:** a day-by-day two-week plan with a working, demo-able milestone at the end of week 1 ([ROADMAP.md](ROADMAP.md)).

## Features

- **Sign in** with AWS Cognito (Hosted UI, PKCE)
- **New case:** add heirs by relationship and count
- **Case detail:** each heir's share and ratio, with notes
- **My cases:** list, open and delete saved cases

## Architecture

```
React (Vite, TypeScript, Tailwind)  →  Cognito sign-in
        │
        └── HTTPS + JWT  →  API Gateway  →  Lambda  →  S3 (case history)
                                               └──→  OpenAI (explanations)
```

The back end (AWS SAM) lives in a separate private repo.

## Tech stack

React 18 · TypeScript · Vite · Tailwind CSS · React Router · React Hook Form + Zod · AWS Cognito · Cloudflare Pages

## Run locally

```bash
npm install
# create a .env file with the four variables below
npm run dev
```

Required variables: `VITE_API_BASE`, `VITE_COGNITO_DOMAIN`, `VITE_COGNITO_CLIENT_ID`, `VITE_COGNITO_REDIRECT_URI`.

## Disclaimer

This tool gives an explanation to help understanding. It is not a religious ruling (fatwa). Confirm important cases with a qualified scholar.

## License

All rights reserved. Contact the author before reuse.
