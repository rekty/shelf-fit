"""Generates the two sample input pictures for the recorded example.

Usage: python scripts/make-inputs.py
Requires Pillow and a Pollinations key in POLLINATIONS_API_KEY or in
~/.pollinations/credentials.json (written by the polli CLI).
The key is never printed and never saved in the repository.
"""
import base64
import io
import json
import os
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "example"
API = "https://gen.pollinations.ai/v1/images/generations"
MODEL = "tongyi-mai/z-image-turbo"
MAX_EDGE = 768

JOBS = [
    (
        "person.jpg",
        "Full body photo of a smiling adult woman in her late twenties, standing "
        "relaxed against a plain warm white wall, wearing a plain white t-shirt, "
        "straight blue jeans and white sneakers, arms at her sides, soft natural "
        "daylight, realistic photograph, sharp focus, centred, whole outfit visible",
    ),
    (
        "garment.jpg",
        "Product photo of an olive green oversized knit sweater on a plain white "
        "background, front view, laid flat with the sleeves spread, soft even studio "
        "light, catalogue style, no person, no text, no logo",
    ),
]


def read_key() -> str:
    key = os.environ.get("POLLINATIONS_API_KEY", "").strip()
    if key:
        return key
    path = Path.home() / ".pollinations" / "credentials.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    key = str(data.get("apiKey", "")).strip()
    if not key:
        raise SystemExit("No Pollinations key found.")
    return key


def generate(key: str, name: str, prompt: str) -> None:
    body = json.dumps(
        {
            "model": MODEL,
            "prompt": prompt,
            "size": "1024x1024",
            "response_format": "b64_json",
            "seed": 20261227,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        API,
        data=body,
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=180) as res:
        data = json.loads(res.read().decode("utf-8"))
    first = (data.get("data") or [{}])[0]
    b64 = first.get("b64_json")
    if not b64:
        raise SystemExit(f"No image for {name}: {str(data)[:300]}")
    img = Image.open(io.BytesIO(base64.b64decode(b64)))
    img = img.convert("RGB")
    img.thumbnail((MAX_EDGE, MAX_EDGE), Image.LANCZOS)
    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / name
    img.save(target, format="JPEG", quality=86, optimize=True)
    print(f"wrote example/{name} ({target.stat().st_size // 1024} KB)")


def main() -> None:
    key = read_key()
    for name, prompt in JOBS:
        generate(key, name, prompt)


if __name__ == "__main__":
    main()
