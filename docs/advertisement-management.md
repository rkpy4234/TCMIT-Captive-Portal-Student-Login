# Manual advertisement folders

Place only `.jpg`, `.jpeg`, or `.png` images in these two folders:

- `Before-login-adds/` — public slides on the student login page.
- `After-login-adds/` — images intended for the authenticated announcement modal.

The image files in those folders are the content source. Do not edit `ads-manifest.json` by hand.

## Add or remove images

1. Copy or delete an image in the relevant folder.
2. Commit and push the folder change to `main`.
3. GitHub Actions runs `tools/generate-ads-manifest.js` and commits the regenerated `ads-manifest.json` if its contents changed.
4. Wait for the workflow and manifest commit to complete, then deploy/sync the updated repository contents to the captive portal host.

The workflow requires GitHub Actions to be enabled and the repository's Actions setting to permit the workflow's `contents: write` permission. If Actions cannot push to `main` (for example, because branch rules prohibit it), run `node tools/generate-ads-manifest.js` locally and commit the resulting manifest along with the image changes.

For GitHub Pages, the generated manifest and both image folders must be part of the published site. The portal uses relative paths, so it works when served from a project subpath as well as a domain root. This repository does not configure a Pages deployment. GitHub does not start a Pages branch build for commits made with the workflow's `GITHUB_TOKEN`; if Pages is configured to publish directly from `main`, generate and commit the manifest locally with the image changes, or configure a Pages Actions build that generates the manifest as part of its published artifact. The Ruijie custom portal deployment must also preserve these folders and include `ads-manifest.json` and `js/ads.js`; this project does not configure automatic Ruijie uploads.

## Before-login behavior

The login page loads `ads-manifest.json` asynchronously. Missing/unavailable manifest files, empty lists, and images that fail to load never open a popup or skip the failed image. When images exist, a modal popup displays each valid image once for four seconds with an image-count label, countdown, progress bar, and **Skip** button. The popup closes after the last image or when the last ad is skipped. Image dimensions are measured and the popup is sized to the image aspect ratio within the viewport; images use `object-fit: contain`. A close/skip sequence does not repeat during the page visit. The advertisement script does not call or modify the authentication handler.

## After-login integration requirement

The manifest generator discovers the `After-login-adds/` images, and the portal includes a modal component exposed through `window.TCMITAds.showAfterLogin()`. Calling that function opens the modal, rotates available images with a countdown, and closes on **Got it** without invoking logout.

The current login flow navigates to the controller-provided `result.logonUrl` immediately after successful authentication. This repository contains no authenticated landing page or controller callback that remains open after the authentication handshake. Therefore this captive login page cannot invoke the after-login modal after authentication without changing the existing redirect flow or integrating the hook into an authenticated landing page. No pre-authentication trigger is added. To activate after-login ads, the controller or the site that receives the authenticated student must load the manifest and `js/ads.js` and call `TCMITAds.showAfterLogin()` only after its trusted authentication state is established.

The project contains no active connection dashboard or logout implementation. The advertisement component does not add either feature or claim to manage the Wi-Fi session.
