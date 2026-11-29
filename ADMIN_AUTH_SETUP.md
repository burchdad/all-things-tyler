# Named directory admin access (review branch)

This change uses Clerk’s hosted email sign-in UI and server-side session authentication. No passwords, shared admin secrets, account invitations, or sign-in credentials are committed. All server-side admin routes must call the same `requireAdmin(req,res)` helper before reading or writing the database.

## Launch checklist

1. Create or select a dedicated Clerk application (check the current free/Hobby tier and avoid paid upgrades). Configure verified email sign-in with email codes. Use production credentials for a real launch and a separate development instance for testing. See [Clerk setup](https://clerk.com/docs/js-frontend/getting-started/quickstart) and [production checklist](https://clerk.com/docs/guides/development/deployment/production).
2. Configure the exact application hostname and any required DNS records in Clerk. Use a stable HTTPS preview alias for testing; do not allow arbitrary preview-origin wildcards.
3. Configure the following Vercel environment variables separately for Preview and Production (not in source control):
   - `CLERK_PUBLISHABLE_KEY` (or Marketplace-provided `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`) and sensitive `CLERK_SECRET_KEY`: matching Clerk instance keys.
   - `ADMIN_AUTH_ORIGINS`: comma-separated exact HTTPS origins, including only the deployment origin(s) that should permit admin sign-in.
   - `ADMIN_AUTH_EMAILS`: comma-separated exact approved primary email addresses.
4. Admin must verify the named email directly through Clerk; do not assign unverified email addresses. Configure Clerk's sign-up access restrictions if available on the chosen plan, or manually provision accounts. Server-side allowlisting remains mandatory even when the identity provider manages enrollment.
5. Update both existing admin API handlers to replace the shared token check with named-admin authorization (see integration below). Before inviting anyone, verify that the deployed routes reject unsigned sessions, reject non-admin accounts, grant only the named verified account, and remove access / clear displayed records on sign-out. Preview and production data isolation must be verified separately.
6. After both pages and APIs pass, remove the former ADMIN_API_TOKEN environment variable. Do not share or publish old tokens. The change must be coordinated so the old token is not a fallback path.

## Integration with category review changes

In `api/admin/categories.mjs` and `api/admin/listings.mjs`, replace the `timingSafeEqual` import and old `authorized` helper with:

```js
import { requireAdmin } from '../../lib/admin-auth.mjs';
```

Inside each handler, replace the existing `authorized(req)` conditional with:

```js
const admin = await requireAdmin(req, res);
if (!admin) return;
```

For category review updates, use `admin.email` or an opaque stable `admin.userId` as the actual reviewer instead of the hardcoded 'admin' identifier. Do not expose this field in public output. Preserve all billing gates and manual publication checks. The UI expects the category branch's `approved_category_count` field to decide whether Publish can be offered; the API must independently enforce that check.

The provider SDK handles session verification. No invitation or production access change is included in this branch.
