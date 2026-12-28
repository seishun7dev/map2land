# map2land

Draw a game map in 2D, edit it by hand or with AI, and turn it into Unreal terrain. It runs on your computer.

## Use it

Open `page/index.html` in Chrome or Edge, or your own website, see below. Press **Maps** to make a map. Then choose a folder for your maps, for example `maps/`. Git ignores that folder. Each map is one file, and every change is saved to it by itself.

Press **Help** in the editor to see all features.

## Work in a team

Share the editor online, see below.

- **Sync now** sends your changes and gets the changes of others. If two people changed the same thing, you see both maps side by side and choose what to keep.
- **Lock** a map to be the only one who can send changes. Others can make their own locked copy. An AI can join the copies later.

Without a website, start from the same file and keep a copy of that first file. An AI can then join your files.

## Use an AI (optional)

You need Node.js 20 or later. Run `npm install` in `mcp/`, then connect your AI program. For Claude Code:

```bash
claude mcp add map2land -- node "/full/path/to/map2land/mcp/server.mjs"
```

## Send a map to Unreal (optional)

Made with Unreal 5.9. It uses landscape functions that Epic marks as experimental. Do the AI step first, because the export uses the same packages.

1. Run `node unreal/export.mjs maps/my-map.json`.
2. In Unreal, turn on the Python plugin. Choose **Tools > Execute Python Script** and pick `unreal/import.py`.

You get the land, ground types, water and stairs, with plain blocks for buildings and trees. Set your own models, and the time of day for a new level, in `unreal/assets.json`. Run both steps again after a change: only what changed is written.

Unreal takes map sides in steps of 63 m. **Map size** in the editor uses these steps.

## Share online (optional)

This puts the editor on your own Cloudflare account, so friends can edit one map together. In `online/`:

```bash
npx wrangler login
npx wrangler deploy
npx wrangler secret put PASSWORD
```

## Tests

```bash
node sync.check.mjs
node mcp/check.mjs
```

## Contribute

Fork the repo, make your change, run the tests, and open a pull request. For a large change, open an issue first. Keep it simple, and add no packages unless you must.

Other engines are welcome, for example Unity or Godot. Add a folder such as `unity/` next to `unreal/`, and use `unreal/export.mjs` as the example. The map file and the editor stay the same for all engines.

## License

GPL-3.0
