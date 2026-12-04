# Private Managed Files — Phase 1 Implementation and Production Migration Gate

Status: **implemented and verified locally on `m5/integration-rc`; production migration/configuration remains unapproved and unverified**. Updated December 3, 2026. Phase 1 started at `57a26a083b4913aa58eaaa6405480212a138f14a`. No production database, bucket, environment or deployed application was changed.

## Root causes addressed locally

- Static `/uploads` previously served bytes without project authorization.
- Supabase uploads previously created public buckets and returned public object URLs.
- Metadata permissions did not cover known image/current-model/revision URLs; frontend loaders could not attach bearer headers.
- URL-only externally attached media is user-controlled and cannot establish ownership of an existing storage object. Treating it as authoritative would allow orphan claiming or cross-project denial of service.

## Implemented access and delivery policy

`Portfolio.is_public` remains the only visibility policy. `GET /uploads/{path}` resolves references in `ProjectMedia`, `ProjectModel` and `ProjectModelRevision`, then reuses the project's owner-or-public authorization before storage access. Current and historical models have equal protection. Share tokens do not authorize this route or override private visibility.

- Owner/private: allowed. Other/anonymous private and unpublished requests: generic 404, indistinguishable in response detail from unknown files. Public: allowed for all viewers. Invalid/expired bearer credentials: 401.
- No static file mount, redirect, generic remote URL proxy, signed URL or query-string JWT.
- All file responses/errors use `Cache-Control: private, no-store` and `Vary: Authorization`; successful delivery fixes MIME types and sets `nosniff`. No ETag/304 path reuses stale private bytes.
- Safe managed paths only; traversal, symlinks (including links within the root), unknown/orphaned records and encoded project-ID mismatches fail closed.
- Local reads remain under the configured upload root. Supabase reads/uploads first require HTTP 200 bucket metadata with `public=false`; creation requests `public=false`. Public/unverified buckets fail closed rather than being automatically converted. Service credentials stay server-side and object requests cannot redirect.
- Missing files return 404; storage faults return safe 503 without upstream error bodies/credentials. Reads are bounded by the larger configured image/model limit, buffered per request (50 MiB by default). Concurrent large-file memory/bandwidth qualification remains a production gate.

The shared viewer/image components fetch managed bytes through the centralized API with bearer headers, no cookies/shared cache, cancellation and stale-result suppression. Blob URLs are scoped to the mounted asset/session and revoked on change; GLTF cache entries/rendering resources are cleared on unmount. Auth/account/visibility changes, focus and token expiry invalidate asset state. STL continues to export the selected loaded GLTF scene, not lights/controls. Downloaded bytes and already opened/downloaded content cannot be recalled; every subsequent unauthorized delivery request is checked again.

## Compatibility findings and trust boundary

No schema changes, automatic URL/path rewrites, object moves or asset deletions were introduced.

| Stored reference | Local behavior |
|---|---|
| Uploaded image/current model/revision with valid `storage_path` | Normalize output URL to the authorized backend; preserve stored data/file/history |
| Current model/revision with null path and a recognized URL | Recover path only from exact configured API/Supabase origin and bucket forms; validate path and encoded project identity. These rows are upload-only, not writable by external-URL endpoints |
| URL-only image in a managed-storage namespace | Ambiguous provenance: unavailable until an operator verifies and explicitly backfills its storage path; never automatically trust a pasted URL |
| New externally attached image using a managed-looking URL | Reject with 400; URL possession is not storage ownership |
| External image outside managed-storage namespaces / ordinary external project link | Remains external; the application cannot privatize or recall third-party content |
| Unknown origin, malformed model URL/path, orphan, mismatch or missing object | Fail closed without fetching an arbitrary URL |

The managed-image namespace fence includes configured legacy URL forms, Projectory-style upload paths on unknown origins, and Supabase object-API paths. External images in those ambiguous namespaces need review/upload rather than automatic passthrough. Plain external project links are not used as storage ownership evidence.

Recognized model URL forms include backend `/uploads/...` and configured Supabase public/authenticated/object paths. URL-only model revisions retain correct current markers and v1/v2/v3 history; null paths are not all treated as the same revision. Unknown previous hosts/buckets are not dynamically proxied or guessed. A configured-backend change does not copy objects between storage origins.

## Verified locally

- Full owner/other/anonymous × private/public/unpublished matrix for current models, historical revisions and images, including supported legacy URL forms: passed.
- Unknown/previous URLs, old share tokens, malformed/traversal paths, missing files, invalid/expired credentials, symlinks, storage failures and project mismatches: passed.
- Untrusted URL-only media cannot claim orphaned objects or deny the real owner's public assets. Verified path-backfill compatibility was tested only in a disposable database.
- Actual browser registration/project creation/image/model upload and a second revision; owner/private and authenticated/anonymous public rendering; historical selection; denial after unpublishing; logout/account-switch/expiry invalidation: passed.
- Distinct 104,752-byte and 210,104-byte synthetic engineering GLBs rendered. Selected v1 exported a valid 175,084-byte / 3,500-triangle STL; v2 exported 410,284 bytes / 8,204 triangles. These are not large real-world scan/performance or device certification.
- Supabase behavior uses mocked HTTP, not a real private bucket qualification. Production storage, CDN and actual deployed old URLs remain unverified.

## Required production/staging actions — separate approval, not executed

1. Inventory current models, revisions and media from a read-only approved database snapshot. Classify valid paths, recognized/unknown legacy origins/buckets, null paths, malformed references, project mismatches, external links, duplicate ownership and missing/orphaned objects. Do not log credentials or private URLs into public reports.
2. Preserve private backups of database references and objects. Review ambiguous URL-only images with trusted provenance/owner evidence. Propose explicit verified `storage_path` backfills only; do not blindly convert external URLs into ownership or delete/replace legitimate files. Exercise any proposed change against disposable copies first.
3. Stage the compatible frontend/backend pair with a private origin, actual service-key form and actual PostgreSQL. Verify the full matrix, concurrency, file sizes, error behavior and all retained legacy references. Check memory/egress for concurrent large models and limits suitable for the deployed capacity.
4. Obtain explicit approval for production settings, any backfill and deployment sequencing. Use a maintenance/no-upload interval if necessary: old frontend loaders do not support private bearer delivery, and the new backend deliberately refuses public storage origins. Do not assume independent auto-deployments are atomic.
5. Make only the specifically approved bucket/origin changes. Audit anonymous storage policies/direct endpoints and purge/expire old shared public-object/CDN caches as supported by the provider. Changing bucket metadata alone is not evidence that old public URLs/caches are closed.
6. Verify deployed SHAs, service credentials kept server-side, API/CORS/frontend URLs, old direct URLs, owner/public/history/image/STL behavior, unpublishing, account changes and unauthorized cache behavior before onboarding real students. Actual remote CI and production verification remain pending.

**Rollback must remain fail-closed.** Never make a bucket public or restore static private-file delivery for availability. Keep a known secure compatible release or temporary asset unavailability while investigating. A Phase 0 backend is not a secure rollback target. No schema migration is required by this implementation, but any separately approved metadata backfill still requires a private backup and an explicitly reviewed restore plan. No destructive cleanup or student-asset deletion is authorized by this document.
