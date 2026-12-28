# Ben's Model Railway

The website for a 00 gauge model railway inspired by Cornwall and Devon. Built with Next.js and three.js.

- `src/lib/railway/` is the 3D railway: `track.ts` holds the driving rules and `engine.ts` puts a layout on screen.
  - `network.ts` is how trains follow the track, take their points and signals, and keep out of each other's way.
  - The loft: `loft-plan.ts` is the boards and track plans A, B and C in real millimetres, `loft-sets.ts` what stands round each plan, `loft.ts` the scene, `loft-trains.ts` Ben's trains.
  - The imagined harbour: `track.ts` is its plan, `landscape.ts` the ground, `scenery.ts` and `trains.ts` the models.
  - `layouts.ts` lists both for the control panel, and `worlds.ts` for the engine.
- `src/lib/lines.ts` holds the real railways, with their dates and sources. The page and its map are both drawn from it.
- `src/app/globals.css` holds all the colours, for day and night, at the top.

## Working on it

```bash
npm ci
npm run dev
npm run lint
npm test              # track and driving rules
npm run build && npm start
npm run test:preview  # browser checks, with the site running on port 3000
```

Pushing to `main` publishes to railway.benjob.me.
