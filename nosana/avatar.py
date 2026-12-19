"""Run with COMFYUI_URL set. Use synthetic inputs until server retention is verified."""
import base64
import io
import json
import os
from pathlib import Path
import sys
import time
import uuid

import httpx
from PIL import Image


def clean_png(data, size, output_size):
    with Image.open(io.BytesIO(data), formats=("PNG",)) as image:
        if image.size != (size, size) or image.is_animated:
            raise ValueError("Unexpected portrait dimensions")
        clean = image.convert("RGB")
        clean.info.clear()
        if output_size != size:
            clean = clean.resize((output_size, output_size), Image.Resampling.BOX)
        output = io.BytesIO()
        clean.save(output, format="PNG")
        return output.getvalue()


def generate_head(reference):
    png = render(reference, ".png")
    head = clean_png(png, 512, 48)
    return "data:image/png;base64," + base64.b64encode(head).decode("ascii")



def render(photo, suffix):
    graph = json.loads(Path(__file__).with_suffix(".json").read_text())
    start = time.monotonic()
    with httpx.Client(base_url=os.environ["COMFYUI_URL"], timeout=15) as client:
        name = uuid.uuid4().hex + suffix
        upload = client.post("/upload/image", data={"type": "temp"},
                             files={"image": (name, photo)}).raise_for_status().json()
        graph["4"]["inputs"]["image"] = upload["name"] + " [temp]"
        job = client.post("/prompt", json={"prompt": graph}).raise_for_status().json()
        key = job["prompt_id"]
        while time.monotonic() - start < 15:
            history = client.get("/history/" + key).raise_for_status().json()
            if key in history:
                result = history[key]
                if result["status"]["status_str"] != "success":
                    raise RuntimeError(f"ComfyUI job failed: {key}")
                image = result["outputs"]["7"]["images"][0]
                data = client.get("/view", params=image).raise_for_status().content
                if not data.startswith(b"\x89PNG\r\n\x1a\n"):
                    raise ValueError("Expected PNG from ComfyUI")
                return data
            time.sleep(0.25)
        raise TimeoutError("Avatar unavailable within 15 seconds")


def generate(source, destination):
    with source.open("rb") as photo:
        data = render(photo, source.suffix)
    with destination.open("xb") as output:
        output.write(data)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: python nosana/avatar.py reference.png avatar.png")
    generate(Path(sys.argv[1]), Path(sys.argv[2]))
