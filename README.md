# Posecret

Lightweight, zero-knowledge secrets in your browser.

Posecret is a password and private bookmark vault built with Svelte 5, SvelteKit, Tailwind CSS, shadcn-svelte, Bits UI, Lucide, Mode Watcher, Supabase Auth, and the Web Crypto API. User accounts authenticate with Supabase; the vault itself is encrypted in the browser and only the encrypted envelope is stored in Supabase. The interface includes responsive light/dark themes, keyboard-accessible filters and menus, and password visibility controls.

## Run locally

```sh
npm install
```

Copy `.env.example` to `.env` and set your Supabase project URL and publishable/anon key. Apply `supabase/migrations/20261218000000_create_encrypted_vaults.sql` to your Supabase project before using cloud storage.

```sh
npm run dev
```

Use Node.js 22.17 or newer.
Run `npm run check` for Svelte and TypeScript diagnostics and `npm run build` for a production build.

## Supabase vault table

If the app reports that `public.vaults` is missing from the schema cache, apply `supabase/migrations/20261218000000_create_encrypted_vaults.sql` to the Supabase project from its SQL Editor. If the migration has already been applied and the table exists, refresh the PostgREST schema cache by running:

```sql
NOTIFY pgrst, 'reload schema';
```

## Encryption and security

- A fresh random 128-bit salt is used to derive an AES-GCM-256 key from the vault password with PBKDF2-HMAC-SHA-256 (600,000 iterations).
- Each save encrypts the complete vault using a fresh 96-bit AES-GCM nonce. Only the version, KDF parameters, salt, nonce, and ciphertext are stored or exported.
- The account password is used only for Supabase authentication. A separate vault password derives the encryption key and is held only in JavaScript memory while the vault is unlocked; it is never sent to Supabase. Locking clears the in-memory records and password; inactivity locks after five minutes.
- Each authenticated user can access only their own encrypted vault, enforced by row-level security. Supabase stores only the encrypted envelope, not decrypted records or the vault password.
- Encrypted JSON backups can be restored while unlocked and are authenticated/decrypted before replacing current data.

This MVP has not had an independent security audit. Production deployments should use HTTPS, a strict Content Security Policy, dependency review, and a reviewed release process. Browser extensions or same-origin script injection can access unlocked data; cloud encryption does not protect against a compromised browser or a weak vault password. Losing the vault password means the vault cannot be recovered.

## Additional controls

Choose an idle lock interval in the sidebar (1�15 minutes). Repeated non-empty passwords are flagged locally while the vault is open. Neither the setting nor these warnings change the encrypted record format.

For the companion Android project set POSECRET_ANDROID=1 before running npm run build. The static bundle is written to build/. Only publishable Supabase client configuration belongs in it.

## Vault collections

The encrypted records now support optional favorite, folder, deletedAt, history and totp fields. Trash is retained until explicitly purged. Only the last five replaced passwords are kept. Encrypted exports include trash, history and TOTP seeds. Upgrade all clients before editing to avoid losing metadata on older clients. The security view checks length, reuse and presence of a TOTP seed locally. It does not query external breach services.

## Vercel

Import the repository on Vercel as Other. Add PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_ANON_KEY (publishable client key only) as project environment variables. vercel.json defines the static build and response headers. Add the deployed HTTPS domain to the Supabase authentication redirect allowlist before using email confirmation.

## Quick unlock

Use Güvenlik merkezi to enable biometrics on Android or a WebAuthn passkey for this installation. A PRF-capable provider is required. Enrollment confirms the vault password and uses the passkey to wrap it locally. The encrypted binding is specific to the user and browser profile or Android installation. Clearing app data removes this binding. Keep the vault password available for recovery. Removing the binding does not delete the credential in the password manager.

Account sign-in is separate. Supabase account passkey buttons appear on the web only when the project's Auth settings report passkeys enabled. Use posecret.vercel.app as the production RP ID and https://posecret.vercel.app as the allowed web origin. The Android signing certificate is associated through static/.well-known/assetlinks.json.
