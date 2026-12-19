#!/usr/bin/env python3
"""Отправка отчёта в Telegram-группу: текстовая сводка и (необязательно) файл.

Переменные окружения:
  TELEGRAM_BOT_TOKEN  токен бота (обязательно; никогда не выводится)
  TELEGRAM_CHAT_ID    id группы, вида -100...
  TELEGRAM_THREAD_ID  номер темы в группе (необязательно)

Пример:
  python3 send_telegram.py --text-file summary.html --document Отчёт.docx \
      --caption "Отчёт.docx — полный отчёт"

Текст — в разметке HTML Telegram (<b>, <i>, <u>, <a href>, <code>, <pre>).
Длинный текст режется на части до 4000 символов по границам строк.
Выход: 0 — всё отправлено; 1 — ошибка (описание в stderr, без токена).
"""
import argparse
import os
import sys
import time

import requests

API = "https://api.telegram.org/bot{token}/{method}"
LIMIT = 4000


def env(name, required=True):
    value = os.environ.get(name, "").strip()
    if required and not value:
        sys.exit(f"Нет переменной окружения {name}")
    return value


def split_text(text, limit=LIMIT):
    parts, current = [], ""
    for line in text.splitlines(keepends=True):
        while len(line) > limit:  # слишком длинная строка — режем жёстко
            if current:
                parts.append(current)
                current = ""
            parts.append(line[:limit])
            line = line[limit:]
        if len(current) + len(line) > limit:
            parts.append(current)
            current = ""
        current += line
    if current.strip():
        parts.append(current)
    return parts


def call(method, data, files=None, retries=1):
    token = env("TELEGRAM_BOT_TOKEN")
    url = API.format(token=token, method=method)
    for attempt in range(retries + 1):
        try:
            r = requests.post(url, data=data, files=files, timeout=60)
            j = r.json()
        except (requests.RequestException, ValueError) as e:
            j = {"ok": False, "description": type(e).__name__}
        if j.get("ok"):
            return j
        wait = (j.get("parameters") or {}).get("retry_after")
        if attempt < retries:
            time.sleep(min(int(wait or 3), 60))
            if files:  # файл нужно открыть заново для повторной отправки
                for f in files.values():
                    f[1].seek(0)
    raise RuntimeError(f"{method}: {j.get('description')}")


def base_fields():
    fields = {"chat_id": env("TELEGRAM_CHAT_ID")}
    thread = env("TELEGRAM_THREAD_ID", required=False)
    if thread:
        fields["message_thread_id"] = thread
    return fields


def send_text(text):
    for part in split_text(text):
        call("sendMessage", {**base_fields(), "text": part, "parse_mode": "HTML",
                             "disable_web_page_preview": "true"})


def send_document(path, caption=""):
    name = os.path.basename(path)
    with open(path, "rb") as f:
        call("sendDocument", {**base_fields(), "caption": caption[:1000], "parse_mode": "HTML"},
             files={"document": (name, f)})


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--text-file", help="файл с текстом сводки (HTML Telegram)")
    p.add_argument("--document", help="файл для отправки (например .docx)")
    p.add_argument("--caption", default="", help="подпись к файлу, до 1000 символов")
    a = p.parse_args()
    if not a.text_file and not a.document:
        p.error("нужен --text-file и/или --document")
    try:
        if a.text_file:
            with open(a.text_file, encoding="utf-8") as f:
                send_text(f.read())
        if a.document:
            send_document(a.document, a.caption)
    except RuntimeError as e:
        print(f"Telegram: ошибка — {e}", file=sys.stderr)
        return 1
    print("Telegram: ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())
