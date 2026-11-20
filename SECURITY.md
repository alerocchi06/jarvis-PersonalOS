# Security

This app handles personal data (health, money, mail). If you find a vulnerability, please **do not** open a public issue:
open a private security advisory on GitHub ("Security" tab → "Report a vulnerability").

Self-hosting notes: keep `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_SECRET`, `CRON_SECRET` and `API_SECRET` private; every table uses Row Level Security with no policies (only the server key reads and writes); never commit `.env.local`.
