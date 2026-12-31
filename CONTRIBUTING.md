# Making a change

1. Create a branch from `main`: `git switch -c short-description`.
2. Make the change and add a test in `test/`.
3. Run `npm test`. Try screens with `npm run demo` at phone width.
4. Add a line to `CHANGELOG.md` if users will notice.
5. Open a pull request. GitHub runs the tests again.

Never commit passwords, keys, the `data` folder or customer details.
