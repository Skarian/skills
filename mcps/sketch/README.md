# sketch

Draw on an iPad screenshot, save it, and your coding agents can see it.

sketch is a small MCP server. An iPad Shortcut uploads each marked-up screenshot when you save it to Photos, while a Sketch Focus is on. Agents fetch the images with two tools:

| Tool | What it does |
| --- | --- |
| `fetch_new` | Returns every unread sketch with its image, and claims it so no other agent gets it |
| `find` | Returns earlier sketches by `last`, `date`, `from`/`to` or `ids`, without changing anything |

Say "check my sketches" to an agent to use it.

## Requirements

- Node.js 22 or newer. sketch uses only the standard library.
- [Tailscale](https://tailscale.com) on the computer and the iPad, with HTTPS certificates enabled for your tailnet.
- iPadOS 27 or newer, for the screenshot automation trigger.

## Set up

1. **Start the server.**

   ```bash
   node server.mjs
   ```

   - It listens on `127.0.0.1:7842` for uploads and `127.0.0.1:7843/mcp` for agents.
   - Sketches and a `token` file go in `~/.sketch`. Set `SKETCH_HOME` to use another folder.

2. **Let the iPad reach the upload port** over HTTPS, through Tailscale Serve:

   ```bash
   tailscale serve --bg --https=14443 http://127.0.0.1:7842
   ```

   Any free port works in place of 14443. Your upload URL is `https://<machine>.<tailnet>.ts.net:14443/upload`.

3. **Register the MCP server** with your agent as a Streamable HTTP server at `http://127.0.0.1:7843/mcp`.

4. **Set up the iPad Shortcut.** Follow [shortcut.md](shortcut.md).

## Run it as a service

To keep sketch running across restarts:

- **Windows:** wrap it with [WinSW](https://github.com/winsw/winsw). Rerun `install` after editing the XML.

  ```xml
  <service>
    <id>sketch</id>
    <executable>C:\Program Files\nodejs\node.exe</executable>
    <arguments>"C:\path\to\server.mjs"</arguments>
    <env name="SKETCH_HOME" value="C:\Users\you\.sketch" />
    <startmode>Automatic</startmode>
    <onfailure action="restart" delay="10 sec" />
  </service>
  ```

- **macOS:** use a launchd agent with `KeepAlive`.
- **Linux:** use a systemd unit with `Restart=on-failure`.

Copy `server.mjs` somewhere stable and run it from there, so editing the repo doesn't change the running service.

## Security

- Both ports bind to `127.0.0.1`. Only Tailscale Serve exposes the upload port, and only to your tailnet.
- Uploads need the bearer token from `~/.sketch/token`.
- The MCP endpoint rejects requests whose `Origin` header isn't local.
