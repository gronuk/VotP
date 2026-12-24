# Voice of the People (VotP)

Gronuk Labs, Inc.

**Disclaimer:** Code generation was assisted by Claude, an AI model made by Anthropic,
at the request of Gronuk Labs, Inc.

Star ratings for YouTube. Chrome/Edge extension


## 1. Start IRIS (needs Docker)

    docker compose up -d

Open http://localhost:52773/csp/sys/UtilHome.csp, sign in as `_SYSTEM` / `SYS`,
and set a new password when asked.

## 2. Load the server code

    docker compose exec iris iris session iris -U USER

At the `USER>` prompt:

    do $system.OBJ.LoadDir("/src","ck",,1)
    do ##class(VotP.Setup).Run()
    halt

For VS Code, open this folder and add a connection (host localhost, port 52773,
namespace USER, user _SYSTEM). Local files in `server/src` are the source of truth.

## 3. Test the API (needs Node 18+)

    node api/contract-test.mjs

## 4. Load the extension

Go to `chrome://extensions` (or `edge://extensions`), turn on Developer mode,
choose **Load unpacked** and pick the `extension` folder. Then open or reload a
YouTube video.

After changing extension code, click reload on the extensions page and refresh YouTube.

## Troubleshooting

- **401/403 from the API:** in the Management Portal, check that the `UnknownUser`
  account is enabled (needed only for this no-login development setup).
- **Nothing answers on 52773:** check `docker compose logs iris`. If your image
  has no built-in web server, you will need to add the InterSystems Web Gateway container.

## Not built yet

Sign-in, rate limiting, HTTPS, data deletion for users, Firefox build.
