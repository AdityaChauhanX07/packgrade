# Open Food Facts packaging taxonomies

These three source files are from [Open Food Facts Product Opener](https://github.com/openfoodfacts/openfoodfacts-server/tree/99cbbb773602939b09630310be6e1ddce9d14e33/taxonomies) at revision `99cbbb773602939b09630310be6e1ddce9d14e33`. The upstream repository includes the AGPL-3.0 license, copied here with the source files.

Run `npm run taxonomy` from the project root to regenerate the JSON tables in `lib/taxonomy`. The converter keeps canonical IDs, parent links, and unambiguous English and language-independent aliases. Repeated canonical IDs are merged.
