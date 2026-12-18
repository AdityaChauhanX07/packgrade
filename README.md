# PackGrade

PackGrade is a design-for-recycling tool for food packaging. It estimates the recyclable share by weight with packaging data from [Open Food Facts](https://world.openfoodfacts.org/). These estimates are independent of local collection rules and official recyclability certifications.

## Development

Use Node.js 24.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. Run `npm test` for unit tests, `npm run typecheck` for TypeScript, and `npm run build` for a production build.

## Packaging taxonomies

Run `npm run taxonomy` to regenerate the material, shape and recycling tables from the [pinned Open Food Facts source files](data/off-taxonomies/README.md). The generated tables are checked in so a build does not need to fetch them.

## Demo reports

The home page links to seven illustrative packs. Their reports run without the Open Food Facts API. The engine scores each component by material and shape, aggregates by weight, and recalculates the grade for proposed changes at the same weight. Grades use the model assumptions in the engine and do not certify recycling eligibility.
