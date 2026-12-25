# MetkaID

[![Проверки](https://github.com/zavarovkv/metkaid.com/actions/workflows/check.yml/badge.svg)](https://github.com/zavarovkv/metkaid.com/actions/workflows/check.yml)

<p align="center">
  <a href="README.md">English</a> | <a href="README.ru.md">Русский</a>
</p>

**Невидимые метки в PDF для авторов и издателей.**

Добавьте номер заказа в копию для покупателя. Если PDF попадёт в сеть, по метке можно найти заказ. Файлы остаются на вашем устройстве.

**[Быстрый старт](#быстрый-старт)** · **[Как это работает](#как-это-работает)** · **[Алгоритм](docs/algorithm.ru.md)**

## Быстрый старт

Понадобятся Git и Node.js.

```sh
git clone https://github.com/zavarovkv/metkaid.com.git
cd metkaid.com
node server.mjs
```

Откройте [MetkaID в браузере](http://localhost:4173/ru/).

## Как это работает

1. Выберите исходный PDF размером до 100 МиБ. Введите номер заказа, например `A-42`.
2. Нажмите **Скачать PDF с меткой**. MetkaID пометит каждую страницу копии. Оригинал останется без изменений.
3. Откройте копию во вкладке **Проверить PDF** и нажмите **Проверить метку**. Вы увидите `A-42`.

Метку может прочитать любой, у кого есть PDF. По ней нельзя доказать, кто распространил файл.

[Техническое руководство на английском](docs/guide.md) · [Тесты](docs/guide.md#tests)
