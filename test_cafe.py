import asyncio
import json
import unittest
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import patch

import httpx

import agents
import cafe


async def exchange(profiles, messages, sandboxes):
    for i in range(4):
        messages.append(dict(speaker=i % 2, text=profiles[i % 2]["name"]))
    if "role" in profiles[1]:
        return []
    recommendations = [dict(reason=p["bio"], recommend_meeting=True, conversation_starter="Hi")
                       for p in profiles]
    recommendations[1]["brief"] = "Test a shared prototype"
    return recommendations


class CafeTests(unittest.IsolatedAsyncioTestCase):
    auth = {"Authorization": "Bearer host"}

    async def asyncSetUp(self):
        self.active = set()
        self.count = 0

        @asynccontextmanager
        async def sandbox():
            self.count += 1
            name = f"sandbox-{self.count}"
            self.active.add(name)
            try:
                yield SimpleNamespace(id=name)
            finally:
                self.active.remove(name)

        cafe.room = cafe.Room()
        self.enterContext(patch.object(cafe, "host_key", "host"))
        self.enterContext(patch.object(cafe, "guest_sandbox", sandbox))
        self.enterContext(patch.object(cafe, "converse", exchange))
        await self.enterAsyncContext(cafe.lifespan(cafe.app))
        self.clients = [
            await self.enterAsyncContext(httpx.AsyncClient(
                transport=httpx.ASGITransport(app=cafe.app), base_url="https://cafe.test"))
            for _ in range(6)]
        self.host = self.clients[-1]

    async def join(self, i):
        name = "ABCDEF"[i]
        return await self.clients[i].post("/api/join", json=dict(
            name=name, bio="private " + name, goal="Roboto", avatar=1))

    async def fill(self, n=5):
        for i in range(n):
            self.assertEqual((await self.join(i)).status_code, 200)
            if i % 2:
                await self.approach()

    async def approach(self):
        for _ in range(38):
            cafe.room.step()
            await asyncio.sleep(0)

    async def state(self, i):
        return (await self.clients[i].get("/api/session")).json()

    async def vote(self, i, accept):
        return await self.clients[i].post("/api/decision", json=dict(
            accept=accept, conversation=(await self.state(i))["conversation"]))

    async def admin(self):
        return (await self.host.get("/api/admin", headers=self.auth)).json()

    async def test_local_desk_needs_no_password(self):
        transport = httpx.ASGITransport(app=cafe.app)
        with patch.object(cafe, "host_key", None):
            async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1:8137") as desk:
                page = await desk.get("/admin")
                self.assertEqual(page.status_code, 200)
                self.assertNotIn("host-key", page.text)
                self.assertEqual((await desk.get("/api/admin")).status_code, 200)
                self.assertEqual((await desk.post("/api/reset")).status_code, 403)
                headers = {"X-Cafe-Host": "local", "Origin": "http://127.0.0.1:8137"}
                self.assertEqual((await desk.post("/api/reset", headers=headers)).status_code, 200)
                headers["Origin"] = "http://localhost:9999"
                self.assertEqual((await desk.post("/api/reset", headers=headers)).status_code, 403)
                self.assertEqual((await desk.get("/api/admin", headers={"Host": "other.test"})).status_code, 403)

    async def test_host_header_through_preview(self):
        self.assertEqual((await self.host.get("/api/admin", headers={"X-Cafe-Host": "local"})).status_code, 403)
        for key, status in [("invalid", 403), ("host", 200)]:
            response = await self.host.get("/api/admin", headers={"X-Cafe-Host": "Bearer " + key})
            self.assertEqual(response.status_code, status)

    async def test_capacity_privacy_and_access(self):
        await self.fill()
        self.assertEqual((await self.join(5)).status_code, 409)
        self.assertEqual((await self.host.get("/api/session")).status_code, 401)
        info = await self.admin()
        self.assertEqual({g["sandbox_id"] for g in info["guests"]}, self.active)
        self.assertEqual(len(self.active), 5)
        self.assertNotIn("private", str(info))
        kick = "/api/admin/kick/" + info["guests"][1]["id"]
        for path, method in [(kick, "POST"), ("/api/admin", "GET"), ("/api/reset", "POST")]:
            res = await self.clients[0].request(method, path, headers={"Authorization": "Bearer bad"})
            self.assertEqual(res.status_code, 403)
        public = (await self.host.get("/api/cafe")).text
        for secret in ["private", "sandbox-", "messages", "location", "decision"]:
            self.assertNotIn(secret, public)
        self.assertNotIn("private B", str(await self.state(0)))
        self.assertEqual((await self.state(4))["status"], "waiting")
        await self.vote(0, True)
        self.assertNotIn("location", await self.state(1))
        await self.vote(1, True)
        for i in range(2):
            self.assertEqual((await self.state(i))["location"], cafe.location)
        for i in range(2, 5):
            self.assertNotIn("location", await self.state(i))

    async def test_kick_rematch_and_reset(self):
        await self.fill()
        old = await self.state(0)
        other = await self.state(2)
        guest = (await self.admin())["guests"][1]
        path = "/api/admin/kick/" + guest["id"]
        self.assertEqual((await self.host.post(path, headers=self.auth)).status_code, 200)
        await self.approach()
        self.assertEqual((await self.clients[1].get("/api/session")).status_code, 401)
        self.assertNotIn(guest["sandbox_id"], self.active)
        self.assertEqual(await self.state(2), other)
        self.assertEqual((await self.state(0))["guests"][1]["name"], "E")
        stale = await self.clients[0].post("/api/decision", json=dict(
            accept=True, conversation=old["conversation"]))
        self.assertEqual(stale.status_code, 409)
        self.assertEqual((await self.join(5)).status_code, 200)
        self.assertEqual((await self.host.post(path, headers=self.auth)).status_code, 404)
        await self.host.post("/api/reset", headers=self.auth)
        self.assertFalse(self.active)
        self.assertEqual((await self.admin())["guests"], [])
        self.assertEqual((await self.clients[2].get("/api/session")).status_code, 401)

    async def test_pass_and_next(self):
        await self.fill(3)
        await self.vote(0, False)
        self.assertEqual((await self.state(1))["status"], "closed")
        self.assertNotIn("location", await self.state(1))
        await self.clients[0].post("/api/next")
        await self.approach()
        self.assertEqual((await self.state(0))["guests"][1]["name"], "C")
        self.assertEqual((await self.state(1))["status"], "closed")

    async def test_failure(self):
        with patch.object(cafe, "converse", side_effect=TimeoutError), self.assertLogs():
            await self.fill(2)
            self.assertEqual((await self.state(0))["status"], "failed")

    async def test_reset_during_inference(self):
        started = asyncio.Event()

        async def delayed(*args):
            started.set()
            try:
                await asyncio.sleep(10)
            except asyncio.CancelledError:
                return await exchange(*args)

        with patch.object(cafe, "converse", delayed):
            await self.fill(2)
            await asyncio.wait_for(started.wait(), 1)
            await self.host.post("/api/reset", headers=self.auth)
            await self.join(2)
            state = await self.state(2)
            self.assertEqual(state["status"], "waiting")
            self.assertEqual(state["messages"], [])

    async def test_expiry_releases_sandbox(self):
        with patch.object(cafe, "SESSION_SECONDS", 0):
            await self.join(0)
        self.assertEqual((await self.clients[0].get("/api/session")).status_code, 401)
        self.assertFalse(self.active)

    async def test_admin_rejects_lan_http_even_with_key(self):
        transport = httpx.ASGITransport(app=cafe.app, client=("192.168.1.10", 8888))
        async with httpx.AsyncClient(transport=transport, base_url="http://cafe.test") as remote:
            for path in ["/admin", "/api/admin"]:
                self.assertEqual((await remote.get(path, headers=self.auth)).status_code, 403)

    async def test_kick_during_concurrent_conversations(self):
        async def slow(*args):
            await asyncio.sleep(60)

        with patch.object(cafe, "converse", slow):
            await self.fill()
            others = await self.state(2)
            guest = (await self.admin())["guests"][0]
            await self.host.post("/api/admin/kick/" + guest["id"], headers=self.auth)
            await self.approach()
            self.assertEqual(await self.state(2), others)
            state = await self.state(1)
            self.assertEqual(state["status"], "talking")
            self.assertEqual([g["name"] for g in state["guests"]], ["B", "E"])
            self.assertEqual(len(self.active), 4)

    async def test_company_hosts_stay_on_projector(self):
        async def check_hosts():
            public = (await self.host.get("/api/cafe")).json()
            self.assertEqual([c["name"] for c in public["companies"]],
                             ["Daytona", "Alook", "Nosana", "Qwen Cloud"])

        await check_hosts()
        self.assertEqual(self.count, 0)
        await self.fill()
        await check_hosts()
        await self.host.post("/api/reset", headers=self.auth)
        await check_hosts()
        self.assertFalse(self.active)

    async def test_coffee_tour(self):
        calls = []

        async def run(sandbox, *, env, **kwargs):
            request = json.loads(env["QWEN_REQUEST"])
            data = json.loads(request["messages"][1]["content"])
            calls.append((sandbox.id, data))
            return SimpleNamespace(exit_code=0, stdout=json.dumps(data["your_profile"]["name"]))

        @asynccontextmanager
        async def provider():
            self.count += 1
            box = SimpleNamespace(id=str(self.count))
            box.exec = lambda **kwargs: run(box, **kwargs)
            yield box

        self.enterContext(patch.object(cafe, "guest_sandbox", provider))
        self.enterContext(patch.object(cafe, "converse", agents.converse))
        self.enterContext(patch.object(agents, "_setting", return_value="demo"))
        await self.fill(1)
        self.assertEqual(self.count, 1)
        companies = (await self.state(0))["companies"]
        self.assertEqual([c["name"] for c in companies], ["Daytona", "Alook", "Nosana", "Qwen Cloud"])
        client = self.clients[0]
        for company in companies:
            path = "/api/coffee/" + company["id"]
            self.assertEqual((await client.post(path)).status_code, 200)
            state = await self.state(0)
            self.assertEqual(state["status"], "coffee")
            self.assertEqual([m["text"] for m in state["messages"]], ["A", company["name"]] * 2)
            self.assertNotIn("location", state)
            self.assertNotIn("handoff", state)
            self.assertEqual((await self.vote(0, True)).status_code, 409)
            await client.post("/api/next")
            self.assertEqual((await client.post(path)).status_code, 409)
        self.assertEqual([box for box, _ in calls], ["1", "2"] * 8)
        self.assertEqual([len(d["transcript"]) for _, d in calls], [0, 1, 2, 3] * 4)
        self.assertEqual((await self.state(0))["companies"], [])

    async def test_brief_uses_second_evaluation_only(self):
        brief = dict(overlap="Vision", project="Detect defects", first_task="Pick a sample")
        calls = []

        async def run(*, env, **kwargs):
            request = json.loads(env["QWEN_REQUEST"])
            calls.append(request["messages"][0]["content"])
            reply = "Vision"
            if "response_format" in request:
                reply = json.dumps(dict(recommend_meeting=True, reason="Fit",
                                        conversation_starter="Hi", brief=brief))
            return SimpleNamespace(exit_code=0, stdout=json.dumps(reply))

        self.enterContext(patch.object(agents, "credentials", return_value=("demo", "demo")))
        profiles = [dict(name=n, bio="Robot", goal="Vision") for n in "AB"]
        boxes = [SimpleNamespace(id=n, exec=run) for n in "AB"]
        a, b = await agents.converse(profiles, [], boxes)
        self.assertEqual(len(calls), 6)
        self.assertEqual(sum("brief" in prompt for prompt in calls), 1)
        self.assertNotIn("brief", a)
        self.assertEqual(b["brief"], "Shared interest: Vision\nSuggested project: Detect defects\nFirst step: Pick a sample")
        for brief in [None, {}, dict(overlap="x", project="y", first_task=["z"]),
                      dict(overlap="x", project="y", first_task="a\u202eb"),
                      dict(overlap="x", project="y", first_task="Email a@b.com")]:
            _, b = await agents.converse(profiles, [], boxes)
            self.assertEqual(b["reason"], "Fit")
            self.assertNotIn("brief", b)

    async def test_brief_needs_a_match_and_two_approvals(self):
        await self.fill(3)
        path = "/api/brief-approval"
        body = dict(conversation=(await self.state(0))["conversation"], accept=True)
        for i in (0, 1):
            state = await self.state(i)
            self.assertNotIn("handoff", state)
            self.assertNotIn("Test a shared prototype", str(state))
            self.assertEqual((await self.clients[i].post(path, json=body)).status_code, 409)
            await self.vote(i, True)
        self.assertEqual((await self.host.post(path, json=body)).status_code, 401)
        self.assertEqual((await self.clients[2].post(path, json=body)).status_code, 409)
        self.assertEqual((await self.clients[0].post(path, json={**body, "conversation": "old"})).status_code, 409)
        for i in (0, 1):
            self.assertEqual((await self.state(i))["handoff"], dict(status="review", brief="Test a shared prototype"))
        self.assertEqual((await self.clients[0].post(path, json=body)).status_code, 200)
        self.assertEqual((await self.clients[0].post(path, json=body)).status_code, 409)
        self.assertEqual((await self.state(0))["handoff"]["status"], "waiting")
        self.assertEqual((await self.state(1))["handoff"]["status"], "review")
        self.assertEqual((await self.clients[1].post(path, json=body)).status_code, 200)
        for i in (0, 1):
            state = await self.state(i)
            self.assertEqual(state["handoff"], dict(status="ready", brief="Test a shared prototype"))
            self.assertNotIn("brief", state["recommendation"])
        for view in (await self.admin(), (await self.host.get("/api/cafe")).json(), await self.state(2)):
            self.assertNotIn("Test a shared prototype", str(view))
        await self.clients[0].post("/api/next")
        self.assertNotIn("handoff", await self.state(1))

    async def test_skip_or_leave_closes_only_brief_voting(self):
        await self.fill(4)
        for i in range(4):
            await self.vote(i, True)
        path = "/api/brief-approval"
        body = dict(conversation=(await self.state(0))["conversation"], accept=False)
        self.assertEqual((await self.clients[0].post(path, json=body)).status_code, 200)
        state = await self.state(1)
        self.assertEqual(state["location"], cafe.location)
        self.assertEqual(state["handoff"], dict(status="skipped"))
        self.assertEqual((await self.clients[1].post(path, json=body)).status_code, 409)
        body = dict(conversation=(await self.state(2))["conversation"], accept=True)
        await self.clients[3].post("/api/next")
        self.assertEqual((await self.clients[2].post(path, json=body)).status_code, 409)

    async def test_parallel_coffee_and_cleanup(self):
        async def slow(*args):
            await asyncio.Event().wait()

        self.enterContext(patch.object(cafe, "converse", slow))
        for i, name in enumerate(("daytona", "nosana")):
            await self.join(i)
            if i:
                self.assertEqual((await self.clients[i].post("/api/coffee/daytona")).status_code, 409)
            self.assertEqual((await self.clients[i].post("/api/coffee/" + name)).status_code, 200)
        public = (await self.host.get("/api/cafe")).json()
        self.assertEqual([c["table"] for c in public["companies"]], [0, None, 1, None])
        self.assertEqual(len(self.active), 3)
        await self.host.post("/api/admin/kick/" + public["guests"][0]["id"], headers=self.auth)
        self.assertEqual((await self.state(1))["status"], "talking")
        self.assertEqual(len(self.active), 2)
        await self.host.post("/api/reset", headers=self.auth)
        self.assertFalse(self.active)

    async def test_proximity_and_direct_chat(self):
        await self.join(0)
        await self.join(1)
        before = (await self.host.get("/api/cafe")).json()["guests"]
        self.assertEqual((await self.state(0))["status"], "waiting")
        self.assertGreater(abs(before[0]["x"] - before[1]["x"]), 54)
        await self.approach()
        after = (await self.host.get("/api/cafe")).json()["guests"]
        self.assertLessEqual(abs(after[0]["x"] - after[1]["x"]), 54)
        path = "/api/direct/" + (await self.state(0))["conversation"]
        body = {"text": "See you in five"}
        await self.vote(0, True)
        self.assertEqual((await self.clients[0].post(path, json=body)).status_code, 403)
        await self.vote(1, True)
        self.assertEqual((await self.clients[0].post(path, json=body)).status_code, 200)
        self.assertEqual((await self.state(1))["direct"][0]["text"], body["text"])
        self.assertNotIn(body["text"], str(await self.admin()))
        self.assertNotIn(body["text"], (await self.host.get("/api/cafe")).text)

    async def test_sponsor_question_limit(self):
        await self.fill(1)
        guest = self.clients[0]
        path = "/api/coffee/nosana"
        await guest.post(path)
        await guest.post("/api/next")
        with patch.object(cafe, "sponsor_reply", return_value="Answer"):
            for status in [200] * 5 + [429]:
                result = await guest.post(path + "/ask", json={"text": "Question"})
                self.assertEqual(result.status_code, status)

    async def test_return_to_sponsor_and_host_handoff(self):
        await self.fill(1)
        guest = self.clients[0]
        path = "/api/coffee/nosana"
        await guest.post(path)
        await guest.post("/api/next")
        self.assertEqual((await self.state(0))["status"], "waiting")
        with patch.object(cafe, "sponsor_reply", return_value="AI answer"):
            response = await guest.post(path + "/ask", json={"text": "Private question"})
            self.assertEqual(response.status_code, 200)
            visit = (await self.state(0))["visits"][0]
            self.assertEqual(visit["messages"][-1]["text"], "AI answer")
        self.assertEqual((await self.admin())["inbox"], [])
        await guest.post(path + "/host", json={"text": "Can I meet someone?"})
        inbox = (await self.admin())["inbox"]
        self.assertEqual(inbox[0]["messages"][0]["text"], "Can I meet someone?")
        self.assertNotIn("Private question", str(inbox))
        route = "/api/admin/reply/" + inbox[0]["guest_id"] + "/nosana"
        self.assertEqual((await guest.post(route, json={"text": "fake"})).status_code, 403)
        await self.host.post(route, headers=self.auth, json={"text": "Meet at reception"})
        self.assertEqual((await self.state(0))["visits"][0]["host"][-1]["text"], "Meet at reception")
        self.assertNotIn("reception", (await self.host.get("/api/cafe")).text)
        await self.join(1)
        self.assertEqual((await self.state(1))["visits"], [])
        self.assertEqual((await self.clients[1].post(path + "/ask", json={"text": "x"})).status_code, 404)
        await self.host.post("/api/reset", headers=self.auth)
        self.assertEqual((await self.admin())["inbox"], [])
