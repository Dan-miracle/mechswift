# Putting Garavo online

You need a host that runs containers or Node.js 22.13+, gives HTTPS, and has a disk that survives restarts. Hosts that only run short functions, such as Vercel or Netlify, do not suit this version, because the database is a file.

1. Connect the GitHub repository to the host. It will use the `Dockerfile`.
2. Attach a disk at `/data` that the app user (`node`, id 1000) can write to.
3. Add the settings from `.env.example`. Set `TRUST_PROXY=1` only if the host puts exactly one proxy in front.
4. Run one copy of the app. Use `/healthz` as the health check.
5. Sign in as admin, change the first password with "Reset a password", then remove `ADMIN_PASSWORD` from the settings.

## Backups
`npm run backup -- /some/folder` makes a safe copy of the live database. Copy it and `DATA_DIR/photos` somewhere off the server every day, and practise restoring them.

## Updates
Back up first. Database changes run by themselves at start. Going back to an older version after a database change needs the backup.
