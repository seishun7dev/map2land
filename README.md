# map2land

Draw a game map in 2D, edit it by hand or with AI, and turn it into Unreal terrain. It runs on your computer.

## Use it

Open `page/index.html` in Chrome or Edge. Make a new map file, or open `example-map.json`. Keep your own maps in `maps/`. Git ignores that folder.

Press **Help** in the editor to see all features.

## Use an AI (optional)

You need Node.js 20 or later. Run `npm install` in `mcp/`, then connect your AI program. For Claude Code:

```bash
claude mcp add map2land -- node "/full/path/to/map2land/mcp/server.mjs"
```

## Send a map to Unreal (optional)

Made with Unreal 5.9. It uses landscape functions that Epic marks as experimental. Do the AI step first, because the export uses the same packages.

1. Run `node unreal/export.mjs maps/my-map.json`.
2. In Unreal, turn on the Python plugin. Choose **Tools > Execute Python Script** and pick `unreal/import.py`.

You get the land, ground types and water, with plain blocks for buildings and trees. Set your own models in `unreal/assets.json`.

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

## License

GPL-3.0
