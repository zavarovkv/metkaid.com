# MetkaID

[![Checks](https://github.com/zavarovkv/metkaid.com/actions/workflows/check.yml/badge.svg)](https://github.com/zavarovkv/metkaid.com/actions/workflows/check.yml)

<p align="center">
  <a href="README.md">English</a> | <a href="README.ru.md">Русский</a>
</p>

**Invisible PDF watermarks for authors and publishers.**

If a PDF turns up online, a hidden mark can help you trace the copy back to its recipient. [MetkaID](https://metkaid.com/) stores the mark in two places on every page, so it can still read the code if only one record survives. Files stay on your device.

**[Quick start](#quick-start)** · **[How it works](#how-it-works)** · **[Technical guide](docs/guide.md)**

## Quick start

Requires Git and Node.js.

```sh
git clone https://github.com/zavarovkv/metkaid.com.git
cd metkaid.com
node server.mjs
```

Open [MetkaID in your browser](http://localhost:4173/).

## How it works

1. Choose or drop a PDF up to 100 MiB. MetkaID checks it automatically in your browser.
2. If no mark is found, enter a unique code and select **Download marked PDF**. Keep a separate record of who received each code.
3. To identify a copy, open it the same way. If MetkaID finds a mark, it displays the code for you to look up.

Anyone with the PDF can read the mark. Keep personal information out of the code. A match cannot prove who shared the file.

[PDF format](docs/guide.md#pdf-records) · [Browser storage](docs/guide.md#browser-storage) · [Tests](docs/guide.md#tests) · [Updating Beauty.css](docs/guide.md#styles)
