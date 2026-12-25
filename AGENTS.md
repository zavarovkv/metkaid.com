# MetkaID

Follow the code conventions of [zavarov.com](https://github.com/zavarovkv/zavarov.com)
and [Hugo Mini](https://github.com/zavarovkv/hugo-mini).

## Interface

- Load `assets/css/beauty.css` once, before the site's own CSS. Use semantic HTML,
  native form controls, visible labels and keyboard focus.
- Use Beauty's `--beauty-*` properties for typography, spacing and colors. Keep
  MetkaID layout and behavior in separate CSS and JavaScript files.
- Treat the vendored stylesheet as generated. Update the CSS, license and
  revision metadata together using the instructions in README.md.
- Check narrow and wide layouts, light and dark schemes, and keyboard navigation.

## Code and tests

- Follow `.editorconfig`. Prefer small named functions and early returns.
  Keep document processing independent of the UI.
- Keep document bytes on the device. Use synthetic fixtures for tests.
- Test marking and detection together. Cover unmarked files, damaged inputs and
  conflicting IDs. Report uncertain results without attributing them to a person.
