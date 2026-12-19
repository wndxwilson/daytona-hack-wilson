"""Run .venv/bin/python deploy_demo.py to publish a new four-hour café."""
import io
import secrets
import tarfile
import time
from pathlib import Path
from uuid import uuid4

from daytona import Daytona, DaytonaConfig
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parent
FILES = (
    "agents.py", "cafe.py", "requirements.txt",
    "nosana/avatar.py", "nosana/avatar.json", "nosana/sample-face.png",
    "web/admin.css", "web/admin.html", "web/admin.js", "web/avatar.js", "web/chat.js",
    "web/index.html", "web/join.css", "web/join.html", "web/join.js", "web/nosana.html",
    "web/scene.css", "web/scene.js",
)
INSTALL = """
set -eu
mkdir /tmp/cafe
cd /tmp/cafe
tar -xzf /tmp/cafe.tar.gz
if command -v uv >/dev/null; then
    uv venv --python '>=3.11'
    uv pip install -r requirements.txt
else
    python3 -c 'import sys; sys.exit(sys.version_info < (3, 11))'
    python3 -m venv .venv
    .venv/bin/python -m pip install -r requirements.txt
fi
"""


def credentials():
    env = {"CAFE_RESET_KEY": secrets.token_hex(32), "CAFE_REMOTE_ADMIN": "1"}
    for path, keys in (
        ("daytona/.env", ("DAYTONA_API_KEY",)),
        ("qwen/.env", ("DASHSCOPE_API_KEY", "DASHSCOPE_WORKSPACE_ID")),
    ):
        values = dotenv_values(ROOT / path)
        for key in keys:
            if not values.get(key):
                raise SystemExit(f"Missing {key} in {path}")
            env[key] = values[key]
    comfy = dotenv_values(ROOT / "nosana/.env").get("COMFYUI_URL")
    if comfy:
        env["COMFYUI_URL"] = comfy
    return env


def verify(sandbox, url):
    for _ in range(12):
        result = sandbox.exec(
            argv=["curl", "-fsS", "--max-time", "6", "-H", "X-Daytona-Skip-Preview-Warning: true", url + "/api/cafe"])
        if result.exit_code == 0 and '"capacity":5' in result.stdout:
            return
        time.sleep(2)
    raise TimeoutError("Public café health check failed")


def main():
    env = credentials()
    archive = io.BytesIO()
    with tarfile.open(fileobj=archive, mode="w:gz") as tar:
        for path in FILES:
            tar.add(ROOT / path, arcname=path, recursive=False)

    name = f"doppel-demo-{uuid4().hex}"
    with Daytona(DaytonaConfig(api_key=env["DAYTONA_API_KEY"])) as daytona:
        client = daytona.v2
        sandbox = None
        stage = "create"
        try:
            sandbox = client.create(
                name=name, persistent=False, wait_seconds=0,
                lifecycle_policy={"timeout_seconds": 14400, "on_timeout": "delete",
                                  "idle_expiry_seconds": -1},
            )
            sandbox.wait(timeout=60)
            stage = "install"
            sandbox.fs.write_bytes("/tmp/cafe.tar.gz", archive.getvalue())
            result = sandbox.exec(INSTALL, timeout=180)
            if result.exit_code != 0:
                print(result.stderr[-500:])
                raise RuntimeError("Python 3.11+ setup failed")
            stage = "preview"
            url = sandbox.ports.expose(8137, public=True).url.rstrip("/")
            print("Checking", url, flush=True)
            stage = "start"
            sandbox.process.start(
                argv=[".venv/bin/python", "-m", "uvicorn", "cafe:app", "--host", "0.0.0.0",
                      "--port", "8137", "--workers", "1", "--no-access-log",
                      "--proxy-headers", "--forwarded-allow-ips", "*"],
                cwd="/tmp/cafe", env={**env, "CAFE_URL": url},
            )
            stage = "verify"
            verify(sandbox, url)
            sandbox.refresh_data()
            print(f"Private host link (do not share): {url}/admin#{env['CAFE_RESET_KEY']}")
            print(f"id={sandbox.id}\nurl={url}\ntimeout_at={sandbox.lifecycle_policy.timeout_at}")
        except BaseException as error:
            try:
                for item in (sandbox,) if sandbox else client.find_by_name(name):
                    item.delete()
            except Exception:
                print(f"Check Daytona for failed cleanup of {name}")
            raise SystemExit(f"Deployment failed during {stage} ({type(error).__name__})") from None


if __name__ == "__main__":
    main()
