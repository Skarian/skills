# iPad Shortcut

This automation uploads each screenshot you mark up and save to Photos.

## Build it

In Shortcuts, create an automation with these steps in order:

| # | Step | Settings |
| --- | --- | --- |
| 1 | Trigger: **When I save a screenshot to Photos** | Tap **›**: **Enabled** on, **Notify** off |
| 2 | **Wait** | 5 seconds |
| 3 | **Get Latest Screenshots** | Count **1** |
| 4 | **Get contents of URL** | URL: your upload URL. Method: **PUT**. Header: `Authorization` = `Bearer <token>`. Request Body: **File** → **Latest Screenshots** |

The token is in `~/.sketch/token` on the computer.

Then tap **▶** in the editor once, and allow every permission prompt. Background runs can't show prompts, so the automation fails silently until you do this.

## Use it

1. Take a screenshot. A swipe up from a bottom corner with Apple Pencil works.
2. Draw on it. To add a voice note, tap **+ → Add Text** and dictate into the text box.
3. Tap **Done → Save to Photos**.

Screenshots you delete are never uploaded. Keep the iPad connected to Tailscale; **VPN On Demand** in the Tailscale app does that for you.

## Troubleshooting

- **Wait matters.** The trigger fires when you save, slightly before your markup reaches Photos. Without the wait, you get the unmarked screenshot.
- **Method, Headers and Request Body don't show** when you expand **Get contents of URL**: force-quit Shortcuts and reopen the automation.
- **"The network connection was lost"** usually means a bad header name. Check that `Authorization` has no space before or after it.
- **A file field opens a file browser:** cancel it, then long-press the field and choose **Select Variable**.
- **Nothing arrives:** open your upload URL in Safari on the iPad. If Safari can't reach it, the problem is the network or Tailscale, not the shortcut.
