# Font licenses

Every file in this folder is a font copied byte for byte from the npm package named in its row. All four families are under the SIL Open Font License, version 1.1 (`OFL-1.1`). The license is confirmed from the `license` field of each package's `package.json` and from the first lines of its `LICENSE` file. The full license text of each family is in `licenses/`, copied from the package's `LICENSE` file.

| Family | Package | Version | License | Copyright, from the package's LICENSE | Files shipped |
|---|---|---|---|---|---|
| Newsreader | `@fontsource-variable/newsreader` | 5.3.1 | OFL-1.1 | Copyright 2020 The Newsreader Project Authors | `newsreader-latin-standard-normal.woff2`, `newsreader-latin-ext-standard-normal.woff2` |
| Reddit Sans | `@fontsource-variable/reddit-sans` | 5.3.1 | OFL-1.1 | Copyright (c) 2020-2023, Reddit, Inc. | `reddit-sans-latin-wght-normal.woff2`, `reddit-sans-latin-ext-wght-normal.woff2`, `reddit-sans-latin-wght-italic.woff2`, `reddit-sans-latin-ext-wght-italic.woff2` |
| JetBrains Mono | `@fontsource-variable/jetbrains-mono` | 5.3.1 | OFL-1.1 | Copyright 2020 The JetBrains Mono Project Authors | `jetbrains-mono-latin-wght-normal.woff2`, `jetbrains-mono-latin-ext-wght-normal.woff2` |
| OpenDyslexic | `@fontsource/opendyslexic` | 5.3.1 | OFL-1.1 | Copyright (c) 2019-07-29, Abbie Gonzalez, with Reserved Font Name OpenDyslexic. Copyright (c) 12/2012 - 2019 | `opendyslexic-latin-400-normal.woff2`, `opendyslexic-latin-400-italic.woff2`, `opendyslexic-latin-700-normal.woff2`, `opendyslexic-latin-700-italic.woff2` |

`styles/fonts.css` declares one `@font-face` per file and loads each from this folder. Nothing is fetched from a network at runtime. `styles/__tests__/fonts.test.ts` fails when a declared file is missing, when a file here is not declared, or when a file is missing from this table.
