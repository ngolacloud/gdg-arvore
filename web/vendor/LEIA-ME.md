# web/vendor/dxjs.js

O bundle de browser do dxjs (core + dom + component + ui + query + forms) num só
ESM, sem bundler do lado desta app.

- **Versão:** dxjs v1.5.0 (tag `v1.5.0`, commit `e413cac`).
- **sha256:** `6710b5a20b11993f5af1cb1ff447ab84c1e005af8ec74b6144641c5fb4dc5b48`
- **Como foi feito:** o `cdn/dxjs.js` não vem nos artefactos da release (só os
  `.tgz` de cada pacote) e está no `.gitignore` do dxjs. Por isso foi construído
  a partir das fontes da tag:

  ```sh
  git -C ../dxjs archive v1.5.0 | tar -x -C /tmp/dxjs-v150
  cd /tmp/dxjs-v150
  mkdir -p node_modules/@dxjs
  for p in packages/*; do ln -s ../../$p node_modules/@dxjs/$(basename $p); done
  # esbuild com as mesmas opções do scripts/build.mjs do dxjs, mais a condição
  # `development` (os exports apontam para src/*.ts, sem precisar do dist/):
  #   bundle, minify, format esm, platform browser, target es2021,
  #   legalComments none, conditions ["development"],
  #   entryPoints ["cdn/dxjs.entry.ts"]
  ```

Para actualizar: repetir com a tag nova e mudar a versão e o sha256 aqui.
