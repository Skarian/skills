# iPad Shortcut

This automation uploads each screenshot you mark up and save to Photos, but only while a **Sketch** Focus is on. Tested on iPadOS 27.

## 1. Create the Sketch Focus

The Focus is your on/off switch.

1. Open **Settings → Focus → +**, choose **Custom**, name it `Sketch` and pick an icon.
2. Leave the people and app lists under **Silence notifications from** empty, so the Focus silences nothing.

iPadOS capitalizes the name. Whatever it shows, the check in step 2 must match it exactly, capitals included.

## 2. Build the automation

In Shortcuts, create an automation. When it's done, it reads top to bottom:

1. When I save a screenshot to Photos
2. Get Current Focus
3. Text: **Current Focus**
4. If **Text** is not `Sketch`
5. Stop This Shortcut
6. Otherwise (leave it empty)
7. End If
8. Wait 5 seconds
9. Get the latest 1 screenshot
10. Get contents of URL

Build it like this. To add an action, search for it in the sidebar, tap it, then press and hold it and drag it into place.

1. **Trigger:** choose **When I save a screenshot to Photos**. Tap its **›** and set **Enabled** on and **Notify** off.
2. **Get Current Focus:** add it. It has no settings.
3. **Text:**
   1. Add it, then tap its empty box.
   2. In the bar above the keyboard, tap **Current Focus** to insert it.
   3. Tap the inserted token, choose **Name** under **Get**, and swipe the panel down.
4. **If:**
   1. Add it. If a second, empty **Condition** row appears, remove it with its **⊖**.
   2. Tap the variable in the condition row, choose **Select Variable**, and tap the **Text** action.
   3. Set the condition to **is not** and type `Sketch`.

   You can't compare the Focus directly: it only offers "has any value". That's why the Text step is there.
5. **Stop This Shortcut:** add it and drag it inside the If, above **Otherwise**.
6. **Wait:** set it to 5 seconds. Without it, you get the screenshot before your markup is saved.
7. **Get Latest Screenshots:** set the count to 1.
8. **Get contents of URL:**
   1. Enter your upload URL and tap **›** to expand the action.
   2. Set **Method** to **PUT**.
   3. Add a header: `Authorization` = `Bearer <token>`. The token is in `~/.sketch/token` on the computer.
   4. Set **Request Body** to **File**, then choose **Latest Screenshots**.

Then turn the Sketch Focus on and tap **▶** in the editor once. Allow every permission prompt. Background runs can't show prompts, so the automation fails silently until you do this.

## 3. Use it

1. Turn on the **Sketch** Focus in Control Center.
2. Take a screenshot. A swipe up from a bottom corner with Apple Pencil works.
3. Draw on it. To add a voice note, tap **+ → Add Text** and dictate into the text box.
4. Tap **Done → Save to Photos**.

Nothing is uploaded while the Focus is off, or for screenshots you delete. Keep the iPad connected to Tailscale; **VPN On Demand** in the Tailscale app does that for you.

## Troubleshooting

- **Nothing uploads with the Focus on:** check capitals. The If compares text exactly, so `sketch` won't match a Focus named `Sketch`. To see the real value, add **Show Content** of **Text** under the Text action and tap **▶**.
- **Method, Headers and Request Body don't show** when you expand **Get contents of URL:** force-quit Shortcuts and reopen the automation.
- **"The network connection was lost":** usually a bad header name. Check that `Authorization` has no space before or after it.
- **A file field opens a file browser:** cancel it, then long-press the field and choose **Select Variable**.
- **Uploads arrive without your markup:** the Wait step is missing or too short.
- **Nothing arrives at all:** open your upload URL in Safari on the iPad. If Safari can't reach it, the problem is the network or Tailscale, not the shortcut.
