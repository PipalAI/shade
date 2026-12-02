# pipal/shade

**A darker side of Pipal.** Shade grew out of my love for Linux terminals and the tinkering spirit of ’90s hacker culture. Change a few colors, pick a font you like, and even a bare prompt starts to feel like home. I wanted Pipal to feel that way too.

That’s where Shade gets its retro look. Each new chat opens with a system readout in your chosen palette and font, and there’s a Markdown notebook for the next command you’ll want to remember.

## In the workspace

New chats show a fastfetch-style summary of the current runtime and workspace. Expand the **features** row to see what the chat interface provides and refresh the list of extensions currently available on the Pipal server. Tool access depends on the selected profile and workspace. Hover over a feature to see its extension ID.

Open **Appearance** to pick light and dark palettes, follow the system scheme, change font and accent, or hide the workspace summary. The defaults are Kanagawa for dark mode and Catppuccin Latte for light mode. Pipal keeps your saved palette for each mode while it is available. Shade bundles JetBrains Mono (the default) and Fira Code. Select **System** to use Pipal’s standard interface font.

Comfortable uses a 14px reading scale with 13px code and controls at the browser’s default text size. Compact reduces text sizes without shrinking the layout or touch targets. Both use consistent spacing across conversations, Notes, and Appearance, with subtle palette-derived surfaces and borders. Mobile text fields remain at least 16px.

Click the **Notes** icon immediately to the left of **Appearance** in the header, or run `/new-note`. The first nonempty Markdown line supplies the title. Notes autosave, support pinning, preview and interactive checklists, and can be copied or inserted into a draft. Select text in a conversation, including tool output, and choose **Save note**. A selection containing chat messages links to the first one. Tool output selected on its own links to the conversation. Use **⌘K** or **Ctrl+K** to find a note by title or switch themes. Search inside Notes to match body text as well.

## Install

Pipal installs `@pipalai/shade` from Git.

Use Node 26.13.1 or newer in the 26.x series and Pipal’s pnpm installation. The tested Pipal Core revision is `2ce2773`.

From the Pipal root, inspect the Shade revision and enable it. The commands below assume sibling checkouts named `pipal` and `shade`.

```sh
shade_commit=$(git -C ../shade rev-parse HEAD)
git -C ../shade show --stat "$shade_commit"
pnpm ui-extension enable shade ../shade "$shade_commit"
pnpm build
```

For notes, append `"shade"` to the existing `[extensions].enabled` array in `config.toml`. If the array is implicit, make the defaults for your deployment explicit first. Pipal’s `config.example.toml` lists the local defaults. Add the following entry under `[extensions.modules]`, substituting the full Shade commit printed by `git -C ../shade rev-parse HEAD`.

```toml
[extensions.modules]
shade = "./packages/web/src/.pipal-ui/shade-<full-commit>/host/notes.mjs"
```

This path assumes `config.toml` is in the Pipal root. It points the server at the same pinned source as the UI. Restart Pipal and reload the workspace. The notes API uses the signed-in Pipal session. No model credentials or profile tool grants are required.

## Storage and updates

Each Pipal instance stores its notebook under `<storage.data_dir>/extensions/shade/notes.sqlite`, separate from the conversation database. Browsers signed into that instance share the notebook. Browser preferences keep the selected appearance and panel state. Concurrent edits produce a conflict choice. Delete offers Undo, and the database retains soft-deleted notes for up to 30 days of restore eligibility.

Include the extension data directory in your stopped-server backup. To update or roll back, enable the desired Shade commit, point the host module at that snapshot, rebuild and restart.

To turn Shade off for this workspace in the current browser, uncheck **shade** under **Settings → Extensions** and select **Reload to apply**. The host module stays enabled and keeps serving the notebook to other clients.

To uninstall, run `pnpm ui-extension disable shade`, remove the Shade entries from the server configuration, rebuild and restart. The notebook stays in the extension data directory.

Run `npm test` from this repository to check note storage, the notes API, and Markdown capture and preview without browser dependencies. Run `npm run test:browser` to exercise Notes in Chromium using `@playwright/test` from `../pipal`. Install Chromium once with `pnpm exec playwright install chromium --only-shell` from the Pipal root. For editor diagnostics, run `pnpm install` in both Shade and the sibling Pipal checkout at `../pipal`. Shade provides its local Svelte 5 compiler for editors and resolves Pipal’s host API from the sibling checkout. The Svelte components build inside Pipal through its UI extension loader.

## Credits

Shade’s color palettes draw on [Omarchy](https://github.com/basecamp/omarchy). The terminal-style welcome screen and Markdown notebook grew out of ideas I first explored in my own extension for term-llm, [term-llm-hacker](https://github.com/arpitjalan/term-llm-hacker).

See [LICENSE](LICENSE).
