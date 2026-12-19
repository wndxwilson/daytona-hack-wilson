import base64
import io
import os
import unittest
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from PIL import Image, PngImagePlugin

import cafe


def png(size):
    buffer = io.BytesIO()
    metadata = PngImagePlugin.PngInfo()
    metadata.add_text("Comment", "private metadata")
    Image.new("RGB", (size, size), "orange").save(buffer, "PNG", pnginfo=metadata)
    return buffer.getvalue()


class AvatarTest(unittest.IsolatedAsyncioTestCase):
    headers = {"content-type": "image/png", "X-Avatar-Consent": "yes"}

    async def asyncSetUp(self):
        @asynccontextmanager
        async def sandbox():
            yield SimpleNamespace(id="fake")

        self.enterContext(patch.dict(os.environ, COMFYUI_URL="https://example.invalid"))
        self.enterContext(patch.object(cafe, "room", cafe.Room()))
        self.enterContext(patch.object(cafe, "guest_sandbox", sandbox))
        self.render = self.enterContext(patch("cafe.avatar.render", return_value=png(512)))
        await self.enterAsyncContext(cafe.lifespan(cafe.app))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=cafe.app), base_url="http://localhost"))

    async def test_local_generation(self):
        self.assertEqual((await self.client.get("/nosana")).status_code, 200)
        for data, code in [(b"bad", 400), (png(512), 200)]:
            response = await self.client.post("/api/nosana", content=data, headers=self.headers)
            self.assertEqual(response.status_code, code)
        self.assertEqual(response.content, self.render.return_value)
        remote = await self.client.post("http://cafe.test/api/nosana", content=png(512), headers=self.headers)
        self.assertEqual(remote.status_code, 403)

    async def test_consent_dimensions_and_provider_failure(self):
        post = self.client.post
        self.assertEqual((await post("/api/avatar", content=png(32))).status_code, 400)
        for data, code in [(png(512), 400), (b"bad", 400), (bytes(17000), 413)]:
            response = await post("/api/avatar", content=data, headers=self.headers)
            self.assertEqual(response.status_code, code)
        self.render.assert_not_called()
        self.render.side_effect = TimeoutError
        self.assertEqual((await post("/api/avatar", content=png(32), headers=self.headers)).status_code, 504)

    async def test_avatar_rate_limit(self):
        for status in [200] * 5 + [429]:
            result = await self.client.post("/api/avatar", content=png(32), headers=self.headers)
            self.assertEqual(result.status_code, status)

    async def test_approval_and_reset(self):
        preview = (await self.client.post("/api/avatar", content=png(32), headers=self.headers)).json()
        self.assertNotIn(b"private metadata", self.render.call_args.args[0])
        head = base64.b64decode(preview["head"].split(",")[1])
        self.assertEqual(Image.open(io.BytesIO(head)).size, (48, 48))
        self.assertNotIn(b"private metadata", head)
        self.assertNotIn(preview["head"], (await self.client.get("/api/cafe")).text)
        profile = dict(name="A", bio="Robots", goal="Vision", avatar=2, avatar_token=preview["token"])
        self.assertEqual((await self.client.post("/api/join", json=profile)).status_code, 200)
        for path in ["/api/cafe", "/api/session"]:
            state = (await self.client.get(path)).json()
            self.assertEqual(state["guests"][0]["head"], preview["head"])
            self.assertEqual(state["guests"][0]["avatar"], 2)
            self.assertNotIn(preview["token"], str(state))
        self.client.cookies.clear()
        self.assertEqual((await self.client.post("/api/join", json=profile)).status_code, 409)
        fresh = await self.client.post("/api/avatar", content=png(32), headers=self.headers)
        profile["avatar_token"] = fresh.json()["token"]
        cafe.room.clear()
        self.assertEqual((await self.client.post("/api/join", json=profile)).status_code, 409)
