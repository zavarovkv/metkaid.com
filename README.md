# MetkaID

[![Checks](https://github.com/zavarovkv/metkaid.com/actions/workflows/check.yml/badge.svg)](https://github.com/zavarovkv/metkaid.com/actions/workflows/check.yml)

<p align="center">
  <a href="README.md">English</a> | <a href="README.ru.md">Русский</a>
</p>

**Invisible PDF watermarks for authors and publishers.**

Mark each buyer’s copy with an order number. If the PDF turns up online, read the mark to find the order. Files stay on your device.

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

1. Choose an original PDF up to 100 MiB. Enter an order number such as `A-42`.
2. Select **Download marked PDF**. MetkaID marks every page of the copy and leaves the original unchanged.
3. Open the copy under **Check a PDF** and select **Check mark** to read `A-42`.

Anyone with the PDF can read the mark. It cannot prove who shared the file.

[PDF format](docs/guide.md#pdf-records) · [Browser storage](docs/guide.md#browser-storage) · [Tests](docs/guide.md#tests) · [Updating Beauty.css](docs/guide.md#styles)
