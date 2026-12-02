# TCMIT Student Wi-Fi Portal: Architecture and Upgrade Readiness

## Scope inspected

The repository is a static custom captive-portal bundle. It contains `index.html`, `css/index.css`, `js/index.js`, language helpers, bundled jQuery, `loadConfig.json`, and image assets. There is no application server, package manifest, database schema, migration system, deployment definition for a backend, or server-side admin interface. The local `Student.zip` archive contains another copy of static portal files and does not add backend code.

## Current authentication flow

1. The portal loads the controller-provided `loadConfig` object. The configured login option is `fixaccount`.
2. `js/index.js` validates non-empty username and password and requires explicit Terms acceptance.
3. It reads `sessionId` from the captive portal's top-level URL when accessible.
4. It posts JSON to the relative controller endpoint `/api/auth/general` with `lang`, `authType: "fixaccount"`, `sessionId`, `account`, and `password`.
5. If the controller returns success and `result.logonUrl`, the browser navigates to that controller-provided URL. The page does not replace the controller's authentication handshake with a client-side redirect.
6. The configured `post_url` is `https://texascollege.edu.np/`; the portal JavaScript itself follows the controller response's `logonUrl`.

The password is read from the password input and sent in the controller authentication request. This frontend does not persist it to local storage or intentionally log it. Authentication, credential storage, RADIUS behavior, and controller-side policies are outside this repository and cannot be inspected here.

## Existing features and limits found

| Capability | Evidence in this project | Finding |
|---|---|---|
| Student login | `/api/auth/general` request and `logonUrl` response handling | Implemented as a controller integration in the static page; requires the target controller to verify end to end. |
| Terms acceptance | Checkbox state and submit validation in `js/index.js` | Frontend validation exists; it is not a replacement for any server-side policy. |
| Logout | No logout control, endpoint, or controller logout variable is present | Controller logout behavior must be documented or exposed by the controller before a portal UI can integrate it. |
| Active session / device details | No authenticated-session API or trusted IP/MAC/SSID/User Group variables are present | Cannot safely render these values from this project. A browser-reported MAC would be untrusted and is not used. |
| One account / one device, MAC binding, User Group and expiration | No client-side enforcement code or controller configuration is present | These must be verified in Ruijie/RADIUS policy configuration; this repository cannot confirm they are active. |
| Password update | No account-management service, credential database, or password endpoint is present | Must be implemented in the existing credential authority; adding a fake page would not change a password. |
| Folder-based advertisements | `Before-login-adds/`, `After-login-adds/`, generated `ads-manifest.json`, and `js/ads.js` | Before-login slideshow is implemented as static content. The after-login modal has a callable hook but cannot be invoked after the current controller redirect without an authenticated landing-page integration. There is no admin CMS, upload handling, or database, by design. |
| Build/test/deployment | No package manifest or application test harness is present | Only static source checks can be run here. Real controller/RADIUS/browser tests need the deployment environment. |

## Requirements for a safe next phase

The portal can remain a static captive page and keep its existing authentication request unchanged. The following integrations must be supplied or approved by the system owner before implementing the requested student/admin features:

1. **Existing backend owner and deployment:** identify the service that can host new endpoints and its origin, authentication/session mechanism, TLS setup, and operations owner. Do not put controller or RADIUS shared secrets in this static repository.
2. **Trusted session lookup:** a server-side operation that derives the current authenticated student from a protected session and returns only that student's controller/RADIUS session attributes. It must not accept a student ID or MAC from the browser as authority.
3. **Password changes:** an endpoint in the actual credential authority, current-password verification, its password policy and storage format, rate limiting/CSRF protection, and the session-preservation policy. RADIUS/controller passwords must not be edited in a parallel database unless that is the configured source of truth.
4. **Announcements:** protected admin identity/authorization; separate before-login and after-login content; backend-validated image upload/storage; publication schedule and display settings; and a public read interface that exposes only published content. Before-login content must reject registration actions. After-login URLs must be validated server-side and opened safely by the client.
5. **Authentication lifecycle:** the controller's supported logout behavior and a documented post-authentication return flow. After-login notices cannot be reliably tied to a student's login session if successful authentication immediately leaves the captive portal and no authenticated return page/session bridge is provided.
6. **Infrastructure policy verification:** controller/RADIUS configuration evidence for one-active-device, MAC binding, SSID/User Group assignment, session expiry, rate limits, and disconnect/CoA behavior. None of these controls should be simulated in frontend code.

## Safe implementation boundary

Until the above interfaces and deployment context are known, this repository can safely retain and refine the public login UI, but it cannot honestly deliver connected-session data, password changes, persistent announcement management, protected admin operations, or real disconnect/session controls. The login must remain independent of any future announcement service so an outage cannot block authentication. No speculative controller endpoints or student/session identifiers should be introduced.

## Verification status

Source inspection confirms the request contract described above. No controller hardware, RADIUS server, student account database, backend credentials, or test environment is included. Therefore valid/invalid authentication, logout, password changes, session details, device enforcement, announcements, media upload, admin authorization, and the requested screenshots remain unverified and are not claimed as implemented.
