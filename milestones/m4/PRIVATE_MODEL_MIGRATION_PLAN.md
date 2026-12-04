# Private Model Protection — Phase 1 Design and Migration Gate

Status: **planned, not implemented; Phase 1 requires separate approval**. Updated December 3, 2026 during Phase 0 documentation correction. This replaces obsolete path names, token bypass assumptions, and unsafe rollback advice in the original M4 proposal.

## Confirmed problem

- Local `StaticFiles` at `/uploads` does not authorize reads.
- Supabase storage creation currently requests a public bucket and returns public object URLs.
- Known current-model, historical-revision, and image URLs can bypass portfolio privacy. UUID names are not authorization.
- The audit reproduced anonymous 200 responses for two synthetic local revision files after metadata access returned 404 following unpublishing. Production bucket/dashboard policy must be inspected separately; no production files were probed.

Do not onboard real students or upload private material until this gate passes. Phase 0 changes no storage implementation, bucket, database, or production setting.

## Access policy

`Portfolio.is_public` remains the visibility authority. A managed project asset may be delivered to its owner, or while its owning portfolio is public. Public share-token routes must validate both the token and current public state. A previously issued token must never bypass unpublishing. No independent project visibility field.

Unknown/orphaned asset references fail closed. Authorization must cover images, the current model, and every historical revision. Unauthorized private requests should not reveal whether an asset exists.

## Current entities and compatibility inventory

Use actual managed references in `ProjectMedia`, `ProjectModel`, and `ProjectModelRevision`, including `url` and nullable `storage_path`; they belong to `Project`, which belongs to `Portfolio`. The former proposal's `Project.model_path`, `Project.image_path`, and `ModelRevision.file_path` are not the current schema.

Before designing migration actions:

1. Inventory current/revision/image references, storage backends, legacy URLs, and missing storage paths.
2. Separate externally attached image/link URLs from managed uploads. Do not build an arbitrary remote URL proxy.
3. Resolve managed references through database ownership and the configured bucket/root, not client-supplied arbitrary paths.
4. Check local resolved paths stay within the upload root; reject traversal and mismatched project/asset identities.
5. Preserve old revisions and current-model compatibility. Back up data privately before any approved mutation.

## Recommended delivery approach

Use backend-authorized managed-file delivery backed by a private storage origin for the initial six-member workload. Recheck current portfolio access on each new delivery request. Keep storage service keys on the backend.

The shared viewer currently loads URLs without the API helper's bearer header. Phase 1 must design authenticated loading (appropriate GLTF loader headers or authorized fetch/blob handling) and image loading, cancellation, object-URL/cache cleanup, and stable file metadata. Never put the user JWT in a query string. Reuse `ModelViewer`; preserve STL export from the loaded GLTF scene.

Short-lived signed storage URLs are an alternative, not immediate revocation. Their expiry/replay window must be explicit. Stateless HMAC URLs are not single-use without additional state. Do not describe either approach as revoking bytes already downloaded.

## Required acceptance matrix

- Owner: private current model, historical versions, and managed images load.
- Anonymous/non-owner: known private asset URLs fail, including historical and legacy paths.
- Public portfolio: legitimate public viewer and shared-portfolio links load assets.
- Public to private: new unauthorized asset requests fail, even with an old share token or known URL; validate storage/CDN/cache behavior, not only API metadata.
- Invalid/revoked share token cannot expand access.
- Unknown/orphaned path and traversal requests fail closed.
- Asset/project/bucket mismatch cannot fetch another asset.
- Existing owner/public project APIs, revision selection, real WebGL loading, and STL export still work.
- Storage/provider errors return honest recoverable errors without leaking credentials.
- If signed URLs are chosen, test expiry/tampering/replay bounds and document the revocation window.
- Supabase mocks require private bucket policy and authorization before object delivery; verify policy on staging as well.

## Deployment and rollback gates

1. Approve implementation and migration design separately from this document.
2. Implement against disposable local data; test the full authorization matrix.
3. Validate private-origin delivery, old URL behavior, and legacy references on staging.
4. Confirm compatible backend/frontend versions and obtain explicit production/configuration approval.
5. Perform only specifically approved bucket/data actions; irreversible object deletion requires explicit approval for that action.
6. Verify existing public object paths no longer bypass authorization before real onboarding.

**Rollback must remain fail-closed.** Do not make a bucket public or restore unauthenticated private-file serving to recover availability. Use a known secure compatible release or temporary asset unavailability while investigating. Additive database changes alone do not prove application/storage rollback safety. Preserve backups privately and obtain separate approval before restore or destructive cleanup.
