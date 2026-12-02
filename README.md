# AuraCode

A private, browser-based programming library and online compiler starter for Java, Python and C.

## Included
- PIN-protected owner login (PIN is checked on the server and hashed with bcrypt at startup).
- Welcome screen with **Enter Code** (saved library) and **No Code – Start Fresh** (blank compiler).
- Multiple saved programs in MongoDB with search and language filters.
- Monaco code editor, vertical editor/console layout, copy, reset and save.
- Java, Python and C execution through a configurable Piston-compatible API.
- Session cookies stored in MongoDB.

## Important execution note
This starter sends console input as standard input (`stdin`) with the Run request. This is how common online compiler APIs work. It does **not** provide a true live interactive terminal where a program pauses at `input()` and then accepts keystrokes after it has started. The input area is part of the console panel (not a separate side column); enter all expected input lines there before clicking Run. True live interactive input requires a persistent sandbox/PTY service, which must be deployed separately.

## Run locally
1. Install Node.js 20 or newer.
2. Create a MongoDB database (MongoDB Atlas free tier can be used subject to its limits).
3. Copy `.env.example` to `.env`.
4. Set `MONGODB_URI`, `SESSION_SECRET` (32+ random characters), and `ADMIN_PIN`.
5. Run:
   ```bash
   npm install
   npm start
   ```
6. Open `http://localhost:3000`.

The initial PIN in the example is `8500` because you requested it. Change it before storing sensitive information. The app does not expose the PIN in frontend code. It is hashed by the server on startup. For a long-term deployment, use a longer password/passkey; four digits are weak.

## Deploy
Deploy the Node application to a host that supports persistent Node servers (for example Render or Railway). Configure these environment variables in the host dashboard:
- `MONGODB_URI`
- `SESSION_SECRET`
- `ADMIN_PIN`
- `NODE_ENV=production`
- `PISTON_URL` (optional)

The app serves its frontend and API from the same origin. Set HTTPS on the host. The secure session cookie is enabled when `NODE_ENV=production`.

## Security and production checklist
- Restrict MongoDB network access to the app host where possible.
- Use a unique, long `SESSION_SECRET`.
- Change the initial PIN. Enable host-level rate limiting/WAF if available.
- Keep `.env` out of GitHub. Never commit database credentials or API keys.
- Back up MongoDB regularly.
- Review the compiler provider's current availability, rate limits, terms and data retention. Do not run untrusted code on your own server without an isolated sandbox.
- This starter uses a third-party execution API; code is sent to that provider for execution.
- Add CSRF protection and a production-grade persistent session store review before exposing the app to sensitive data.
- There is one owner account in this starter. Multi-user accounts require a separate user model and per-user ownership IDs.

## Current limitations
- The Format button is a placeholder.
- Favorites and delete controls are not yet exposed in the interface (the API supports deleting a known program ID).
- The code execution service/version availability can change.
- This is a starter project, not a security-audited production product.
