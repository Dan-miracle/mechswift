# Security

Report a problem privately to the repository owner, not in a public issue.

## In place
- Passwords are stored as salted scrypt hashes. Sessions last 30 days, in a cookie that scripts cannot read.
- Sign-in, sign-up, company codes, photos and requests have limits. Requests from other websites are refused.
- Certificates open only for the mechanic who added them and the admin. ID numbers and copies are never stored.
- The database connection is encrypted and its certificate is checked. Row level security closes Supabase's public API.
- Photos are private: only the owner, their company, invited mechanics and the admin can open them. The app re-saves each photo before upload, which drops hidden location data.
- Mechanics see contact details only after they are chosen.

## Known gaps before a public launch
- Phone numbers are not checked by text message, so someone could sign up with a number that isn't theirs.
- Admin has a password only, with no second step.
- Limits are kept in memory, so they reset on restart and suit one server.
- There is no self-service way to delete an account or export its data.
- Privacy policy and terms are not written. Have them checked against the Nigeria Data Protection Act.
