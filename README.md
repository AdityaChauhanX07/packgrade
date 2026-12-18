# PackGrade

PackGrade is a design-for-recycling tool for food packaging. It estimates the recyclable share by weight with packaging data from [Open Food Facts](https://world.openfoodfacts.org/). These estimates are independent of local collection rules and official recyclability certifications.

## Development

Use Node.js 24.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. Run `npm test` for unit tests, `npm run typecheck` for TypeScript, and `npm run build` for a production build.
