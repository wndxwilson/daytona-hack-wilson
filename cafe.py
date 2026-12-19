import asyncio
import logging
import os
import secrets
import time
from collections import deque
from contextlib import asynccontextmanager
from itertools import combinations
from dataclasses import dataclass, field
from pathlib import Path

import httpx
import qrcode
from fastapi.concurrency import run_in_threadpool
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from qrcode.image.svg import SvgPathImage

from agents import CleanupError, converse, guest_sandbox, sponsor_reply
from nosana import avatar

load_dotenv()
load_dotenv(Path(avatar.__file__).with_name(".env"))
web = Path(__file__).parent / "web"
CAPACITY = 5
CHAT_DISTANCE = 54
SESSION_SECONDS = 600
guest_cookie = os.getenv("CAFE_COOKIE", "cafe_guest")


@asynccontextmanager
async def lifespan(app):
    movement = asyncio.create_task(room.walk())
    try:
        yield
    finally:
        movement.cancel()
        await asyncio.gather(movement, return_exceptions=True)
        room.clear()
        if room.cleaning:
            await asyncio.gather(*room.cleaning, return_exceptions=True)


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/web", StaticFiles(directory=web))
host_key = os.getenv("CAFE_RESET_KEY")
location = os.getenv("CAFE_LOCATION", "By the projector")


@app.get("/nosana")
async def nosana_page():
    return FileResponse(web / "nosana.html")


@app.get("/nosana/sample.png")
async def nosana_sample():
    return FileResponse(Path(avatar.__file__).with_name("sample-face.png"))


@app.post("/api/nosana")
async def test_avatar(request: Request):
    if request.client.host not in ("127.0.0.1", "::1") or request.url.hostname not in (
        "localhost", "127.0.0.1", "::1"
    ):
        raise HTTPException(403, "Open this test on localhost.")
    png = await generate(request, 512)
    return Response(png, media_type="image/png")


async def generate(request, size):
    if not os.getenv("COMFYUI_URL"):
        raise HTTPException(503, "Avatar generation is unavailable. Choose a default avatar.")
    if request.headers.get("content-type") != "image/png":
        raise HTTPException(415, "Expected a PNG image.")
    photo = bytearray()
    limit = 16384 if size == 32 else 2_000_000
    async for chunk in request.stream():
        if len(photo) + len(chunk) > limit:
            raise HTTPException(413, "Image too large.")
        photo.extend(chunk)
    try:
        reference = avatar.clean_png(photo, size, size)
    except (OSError, ValueError, SyntaxError, avatar.Image.DecompressionBombError):
        raise HTTPException(400, f"Expected a {size} × {size} PNG.") from None
    if room.generating >= 2:
        raise HTTPException(429, "Avatar generator busy. Retry or choose a default avatar.")
    now = time.monotonic()
    if len(room.avatar_requests) == CAPACITY and now - room.avatar_requests[0] < 60:
        raise HTTPException(429, "Try again in a minute or choose a default avatar.")
    room.avatar_requests.append(now)
    room.generating += 1
    try:
        work = (run_in_threadpool(avatar.generate_head, reference) if size == 32
                else run_in_threadpool(avatar.render, reference, ".png"))
        return await asyncio.wait_for(work, 15)
    except (TimeoutError, httpx.TimeoutException):
        raise HTTPException(504, "Generation timed out. Retry or choose a default avatar.") from None
    except (httpx.HTTPError, RuntimeError, KeyError, ValueError, IndexError, TypeError,
            OSError, SyntaxError, avatar.Image.DecompressionBombError):
        raise HTTPException(502, "Generation failed. Retry or choose a default avatar.") from None
    finally:
        room.generating -= 1


@app.post("/api/avatar")
async def preview_avatar(request: Request):
    if request.headers.get("x-avatar-consent") != "yes":
        raise HTTPException(400, "Confirm consent before generating an avatar.")
    if len(room.guests) >= CAPACITY or request.cookies.get(guest_cookie) in room.guests:
        raise HTTPException(409, "No open seat for this session.")
    previews = room.previews
    if len(previews) >= 30:
        raise HTTPException(429, "Too many previews. Choose a default avatar or retry later.")
    head = await generate(request, 32)
    if previews is not room.previews:
        raise HTTPException(409, "The café was reset. Generate a new preview.")
    token = secrets.token_urlsafe()
    previews[token] = head
    asyncio.get_running_loop().call_later(300, previews.pop, token, None)
    return dict(token=token, head=head)


@dataclass(frozen=True)
class Company:
    id: str
    name: str
    avatar: int
    bio: str
    role: str

    def identity(self):
        return dict(id=self.id, name=self.name, avatar=self.avatar, role=self.role)

    @property
    def profile(self):
        return dict(**self.identity(), bio=self.bio,
                    goal=f"Meet builders interested in this sample role: {self.role}.")


COMPANIES = {c.id: c for c in (
    Company("daytona", "Daytona", 0, "Daytona provides isolated sandboxes for running AI-generated code.", "Developer tools engineer"),
    Company("alook", "Alook", 1, "Alook gives collaborators a workspace to turn a shared brief into tasks.", "Product engineer"),
    Company("nosana", "Nosana", 2, "Nosana provides decentralized GPU compute for AI workloads.", "GPU infrastructure engineer"),
    Company("qwen", "Qwen Cloud", 3, "Qwen Cloud gives developers access to Qwen models through APIs.", "AI applications engineer"),
)}


class Profile(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=24)
    bio: str = Field(min_length=1, max_length=240)
    goal: str = Field(min_length=1, max_length=240)
    avatar: int = Field(strict=True, ge=0, le=3)
    avatar_token: str | None = Field(default=None, min_length=1, max_length=64)


class Decision(BaseModel):
    accept: StrictBool
    conversation: str


class Note(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    text: str = Field(min_length=1, max_length=400)


@dataclass
class Visit:
    messages: list[dict]
    host: list[dict] = field(default_factory=list)
    task: asyncio.Task | None = None
    error: bool = False

    @property
    def pending(self):
        return bool(self.task and not self.task.done())

    async def reply(self, company, shared):
        try:
            async with asyncio.timeout(45):
                text = await sponsor_reply(await shared.get(), company.profile, self.messages)
            self.messages.append(dict(speaker=1, text=text))
        except Exception as exc:
            logging.error("Sponsor reply failed (%s)", type(exc).__name__)
            self.error = True


@dataclass
class Conversation:
    table: int
    guests: list[dict]
    id: str = field(default_factory=secrets.token_urlsafe)
    messages: list[dict] = field(default_factory=list)
    recommendations: list[dict] = field(default_factory=list)
    direct: list[dict] = field(default_factory=list)
    accepts: set[int] = field(default_factory=set)
    brief: str | None = None
    brief_approvals: dict[int, bool] = field(default_factory=dict)
    status: str = "talking"
    task: asyncio.Task | None = None

    def brief_status(self, side):
        if False in self.brief_approvals.values():
            return "skipped"
        if len(self.brief_approvals) == 2:
            return "ready"
        return "waiting" if side in self.brief_approvals else "review"

    async def talk(self, pair, shared=None):
        try:
            async with asyncio.timeout(90):
                partner = await shared.get() if shared else pair[1].sandbox
                self.recommendations = await converse(
                    [g.profile for g in pair], self.messages, [pair[0].sandbox, partner])
            if shared:
                pair[0].visits[pair[1].id] = Visit(self.messages)
                self.status = "coffee"
            else:
                self.brief = self.recommendations[1].pop("brief", None)
                self.status = "deciding"
        except Exception as exc:
            logging.error("Conversation failed (%s)", type(exc).__name__)
            self.status = "failed"


@dataclass
class Guest:
    profile: dict
    head: str | None = None
    id: str = field(default_factory=secrets.token_urlsafe)
    expires: float = field(default_factory=lambda: time.monotonic() + SESSION_SECONDS)
    visits: dict[str, Visit] = field(default_factory=dict)
    x: int = 40
    direction: int = 1
    met: set[str] = field(default_factory=set)
    sandbox: object | None = None
    failed: bool = False
    task: asyncio.Task | None = None
    conversation: Conversation | None = None
    side: int = 0

    def identity(self):
        return dict(id=self.id, name=self.profile["name"], avatar=self.profile["avatar"], head=self.head)

    @property
    def status(self):
        if self.conversation:
            return self.conversation.status
        if self.sandbox:
            return "waiting"
        return "failed" if self.failed else "starting"


class CompanySandbox:
    def __init__(self, room):
        self.room = room
        self.slot = asyncio.Lock()  # Finish deletion before a replacement starts.
        self.task = None

    async def get(self):
        if self.task and time.monotonic() >= self.renew_at:
            self.close(drain=True)
        if self.task is None:
            self.renew_at = time.monotonic() + SESSION_SECONDS
            self.users = set()
            self.ready = asyncio.get_running_loop().create_future()
            self.task = asyncio.create_task(self._host(self.ready, self.users))
        ready = self.ready
        sandbox = await asyncio.shield(ready)
        if self.task is None or ready is not self.ready:
            raise asyncio.CancelledError
        chat = asyncio.current_task()
        self.users.add(chat)
        chat.add_done_callback(self.users.discard)
        return sandbox

    async def _host(self, ready, users):
        try:
            async with self.slot, guest_sandbox() as sandbox:
                ready.set_result(sandbox)
                try:
                    await asyncio.Future()
                except asyncio.CancelledError:
                    if users:
                        await asyncio.wait(users, timeout=90)
        except Exception as exc:
            if not ready.done():
                ready.set_exception(exc)
                ready.exception()  # All waiting chats may already have timed out.
            if isinstance(exc, CleanupError):
                self.room.cleanup_failed += 1
                logging.error("Company sandbox cleanup failed (%s)", type(exc).__name__)
        finally:
            ready.cancel()
            if self.ready is ready:
                self.task = None

    def close(self, *, drain=False):
        if self.task is None:
            return
        task, self.task = self.task, None
        self.ready.cancel()
        self.room.cleaning.add(task)
        task.add_done_callback(self.room.cleaning.discard)
        if not drain:
            self.users.clear()
        task.cancel()


class Room:
    def __init__(self):
        self.guests = {}
        self.previews = {}
        self.generating = 0
        self.avatar_requests = deque(maxlen=CAPACITY)
        self.slots = asyncio.Semaphore(CAPACITY)
        self.cleaning = set()
        self.cleanup_failed = 0
        self.shared = CompanySandbox(self)

    def guest(self, request):
        guest = self.guests.get(request.cookies.get(guest_cookie))
        if guest is None:
            raise HTTPException(401, "Join the café first.")
        return guest

    def partner_present(self, guest):
        return any(other is not guest and other.conversation is guest.conversation
                   for other in self.guests.values())

    def free_tables(self):
        busy = {g.conversation.table for g in self.guests.values() if g.status == "talking"}
        return sorted({0, 1} - busy)

    def active_partners(self):
        return {g.conversation.guests[1]["id"]: g.conversation
                for g in self.guests.values() if g.status == "talking"}

    def choices(self, guest):
        if guest.status != "waiting" or not self.free_tables():
            return []
        unavailable = guest.visits.keys() | self.active_partners().keys()
        return [c for c in COMPANIES.values() if c.id not in unavailable]

    async def walk(self):
        while True:
            await asyncio.sleep(0.25)
            self.step()

    def nearest(self):
        waiting = [g for g in self.guests.values() if g.status == "waiting"]
        pairs = [(a, b) for a, b in combinations(waiting, 2) if b.id not in a.met]
        return sorted(pairs, key=lambda pair: abs(pair[0].x - pair[1].x))

    def step(self):
        # Move toward the closest new partner. Unpaired twins patrol the aisle.
        moving = set()
        for a, b in self.nearest():
            if a.id in moving or b.id in moving:
                continue
            moving.update((a.id, b.id))
            if abs(a.x - b.x) > CHAT_DISTANCE:
                delta = 6 if a.x < b.x else -6
                a.x += delta
                b.x -= delta
        for g in self.guests.values():
            if g.status == "waiting" and g.id not in moving:
                if g.x <= 40 or g.x >= 440:
                    g.direction = 1 if g.x <= 40 else -1
                g.x += g.direction * 5
        self.match()

    def match(self):
        for table in self.free_tables():
            pairs = self.nearest()
            if not pairs or abs(pairs[0][0].x - pairs[0][1].x) > CHAT_DISTANCE:
                break
            pair = pairs[0]
            chat = Conversation(table, [g.identity() for g in pair])
            for side, guest in enumerate(pair):
                guest.conversation = chat
                guest.side = side
                guest.met.add(pair[1 - side].id)
            chat.task = asyncio.create_task(chat.talk(pair))
            chat.task.add_done_callback(self.table_released)

    def table_released(self, task):
        if not task.cancelled():
            self.match()

    async def host_guest(self, token, guest):
        try:
            async with self.slots, guest_sandbox() as sandbox:
                guest.sandbox = sandbox
                if token not in self.guests:
                    return
                self.match()
                await asyncio.sleep(max(0, guest.expires - time.monotonic()))
                self.remove(token)
        except Exception as exc:
            if isinstance(exc, CleanupError):
                self.cleanup_failed += 1
            logging.error("Guest sandbox failed (%s)", type(exc).__name__)
            guest.failed = True
            guest.sandbox = None
            if token in self.guests:
                await asyncio.sleep(max(0, guest.expires - time.monotonic()))
                self.remove(token)

    def remove(self, token, *, reset=False):
        guest = self.guests.pop(token)
        for visit in guest.visits.values():
            if visit.pending:
                visit.task.cancel()
        chat = guest.conversation
        if chat and not chat.task.done():
            chat.task.cancel()
        for other in self.guests.values():
            other.met.discard(guest.id)
            if chat and other.conversation is chat:
                other.conversation = None
                other.side = 0
        if not guest.task.done():
            self.cleaning.add(guest.task)
            guest.task.add_done_callback(self.cleaning.discard)
            if guest.task is not asyncio.current_task():
                guest.task.cancel()
        if not self.guests:
            self.shared.close()
        if not reset:
            self.match()

    def clear(self):
        self.previews.clear()
        self.previews = {}
        for token in list(self.guests):
            self.remove(token, reset=True)


room = Room()


@app.middleware("http")
async def privacy(request: Request, call_next):
    if request.url.path == "/web/admin.html":
        return Response(status_code=404)
    if request.method == "POST" and request.headers.get("sec-fetch-site") == "cross-site":
        return Response(status_code=403)
    response = await call_next(request)
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/")
async def projector():
    return FileResponse(web / "index.html")


@app.get("/join")
async def register():
    return FileResponse(web / "join.html")


@app.get("/api/qr")
async def qr(request: Request):
    origin = os.getenv("CAFE_URL") or str(request.base_url)
    code = qrcode.make(origin.rstrip("/") + "/join", image_factory=SvgPathImage)
    return Response(code.to_string(), media_type="image/svg+xml")


@app.post("/api/join")
async def join(profile: Profile, request: Request, response: Response):
    if request.cookies.get(guest_cookie) in room.guests:
        raise HTTPException(409, "You already have a seat.")
    if len(room.guests) >= CAPACITY:
        raise HTTPException(409, "All five seats are taken. Try again when a guest leaves.")
    token = secrets.token_urlsafe()
    head = None
    if profile.avatar_token:
        head = room.previews.pop(profile.avatar_token, None)
        if not head:
            raise HTTPException(409, "Avatar expired. Generate another or choose a default avatar.")
    guest = Guest(profile.model_dump(exclude={"avatar_token"}), head=head)
    guest.x = max((40, 440, 240, 140, 340),
                  key=lambda x: min((abs(x - g.x) for g in room.guests.values()), default=0))
    room.guests[token] = guest
    guest.task = asyncio.create_task(room.host_guest(token, guest))
    response.set_cookie(guest_cookie, token, httponly=True, samesite="lax",
                        secure=request.url.scheme == "https")
    return {"ok": True}


@app.get("/api/cafe")
async def public():
    guests = []
    for g in room.guests.values():
        chat = g.conversation if g.status == "talking" else None
        guests.append(dict(**g.identity(), x=g.x, table=chat.table if chat else None,
                           side=g.side if chat else None,
                           speaking=bool(chat and len(chat.messages) < 4
                                         and len(chat.messages) % 2 == g.side)))
    companies = []
    partners = room.active_partners()
    for c in COMPANIES.values():
        chat = partners.get(c.id)
        companies.append(dict(**c.identity(), table=chat.table if chat else None, side=1,
                              speaking=bool(chat and len(chat.messages) in (1, 3)) or any(
                                  c.id in g.visits and g.visits[c.id].pending
                                  for g in room.guests.values())))
    return dict(capacity=CAPACITY, guests=guests, companies=companies)


@app.post("/api/coffee/{company_id}")
async def coffee(company_id: str, request: Request):
    guest = room.guest(request)
    company = COMPANIES.get(company_id)
    if not company:
        raise HTTPException(404, "Unknown company.")
    if company not in room.choices(guest):
        raise HTTPException(409, "This coffee chat is unavailable.")
    chat = Conversation(room.free_tables()[0], [guest.identity(), company.identity()])
    guest.conversation = chat
    chat.task = asyncio.create_task(chat.talk((guest, company), room.shared))
    chat.task.add_done_callback(room.table_released)
    return {"ok": True}


@app.get("/api/session")
async def session(request: Request):
    g = room.guest(request)
    chat = g.conversation
    state = dict(companies=[c.identity() for c in room.choices(g)],
                 guests=chat.guests if chat else [g.identity()], me=g.side, status=g.status,
                 conversation=chat.id if chat else None, messages=chat.messages if chat else [],
                 recommendation=chat.recommendations[g.side] if chat and chat.recommendations else None,
                 decided=bool(chat and g.side in chat.accepts))
    state["visits"] = [dict(**COMPANIES[key].identity(), messages=v.messages,
                            pending=v.pending, error=v.error, host=v.host)
                       for key, v in g.visits.items()]
    if g.status == "matched":
        state["direct"] = chat.direct
        state["partner_present"] = room.partner_present(g)
        state["location"] = location
        if chat.brief and state["partner_present"]:
            status = chat.brief_status(g.side)
            state["handoff"] = dict(status=status)
            if status != "skipped":
                state["handoff"]["brief"] = chat.brief
    return state


def visit_for(guest, company_id):
    if company_id not in guest.visits:
        raise HTTPException(404, "Open a sponsor chat first.")
    return guest.visits[company_id]


@app.post("/api/coffee/{company_id}/ask")
async def ask(company_id: str, note: Note, request: Request):
    guest = room.guest(request)
    visit = visit_for(guest, company_id)
    if any(v.pending for v in guest.visits.values()):
        raise HTTPException(409, "Wait for the current reply.")
    if sum(1 for message in visit.messages if message.get("human")) >= 5:
        raise HTTPException(429, "You’ve used all five follow-up questions for this company.")
    visit.messages.append(dict(speaker=0, text=note.text, human=True))
    visit.error = False
    visit.task = asyncio.create_task(visit.reply(COMPANIES[company_id], room.shared))
    return {"ok": True}


@app.post("/api/coffee/{company_id}/host")
async def contact_host(company_id: str, note: Note, request: Request):
    visit = visit_for(room.guest(request), company_id)
    visit.host.append(dict(sender="guest", text=note.text))
    return {"ok": True}


@app.post("/api/admin/reply/{guest_id}/{company_id}")
async def host_reply(guest_id: str, company_id: str, note: Note, request: Request):
    authorize(request)
    guest = next((g for g in room.guests.values() if g.id == guest_id), None)
    if not guest:
        raise HTTPException(404, "Guest already left.")
    visit = visit_for(guest, company_id)
    if not visit.host:
        raise HTTPException(404, "Request no longer available.")
    visit.host.append(dict(sender="host", text=note.text))
    return {"ok": True}


@app.post("/api/direct/{conversation}")
async def direct(conversation: str, note: Note, request: Request):
    g = room.guest(request)
    if g.status != "matched" or g.conversation.id != conversation:
        raise HTTPException(403, "Both guests must agree to meet first.")
    if not room.partner_present(g):
        raise HTTPException(409, "The other guest has left this chat.")
    g.conversation.direct.append(dict(speaker=g.side, text=note.text))
    return {"ok": True}


@app.post("/api/decision")
async def decide(choice: Decision, request: Request):
    g = room.guest(request)
    chat = g.conversation
    if g.status != "deciding" or choice.conversation != chat.id or g.side in chat.accepts:
        raise HTTPException(409, "Voting is closed.")
    if not choice.accept:
        chat.status = "closed"
    else:
        chat.accepts.add(g.side)
        if len(chat.accepts) == 2:
            chat.status = "matched"
    return {"ok": True}


@app.post("/api/brief-approval")
async def approve_brief(choice: Decision, request: Request):
    g = room.guest(request)
    chat = g.conversation
    if (g.status != "matched" or choice.conversation != chat.id or not chat.brief
            or not room.partner_present(g) or chat.brief_status(g.side) != "review"):
        raise HTTPException(409, "Sharing is closed for this match.")
    chat.brief_approvals[g.side] = choice.accept
    return {"ok": True}


@app.post("/api/next")
async def next_guest(request: Request):
    g = room.guest(request)
    if not g.conversation or g.status not in ("matched", "closed", "failed", "coffee"):
        raise HTTPException(409, "Finish your conversation first.")
    g.conversation = None
    g.side = 0
    room.match()
    return {"ok": True}


def local_host(request):
    if (request.client and request.client.host in ("127.0.0.1", "::1")
            and request.url.hostname in ("localhost", "127.0.0.1", "::1")
            and not os.getenv("CAFE_REMOTE_ADMIN")):
        return True
    if request.url.scheme != "https":
        raise HTTPException(403, "Open admin on localhost or HTTPS.")


def authorize(request):
    if local_host(request):
        origin = request.headers.get("origin")
        if origin and origin != f"{request.url.scheme}://{request.url.netloc}":
            raise HTTPException(403, "Open admin on this server.")
        if request.method == "GET" or request.headers.get("x-cafe-host") == "local":
            return
        raise HTTPException(403, "Use the host desk.")
    if not host_key or not secrets.compare_digest(
        request.headers.get("x-cafe-host", request.headers.get("authorization", "")).encode(), f"Bearer {host_key}".encode()
    ):
        raise HTTPException(403, "Host only.")


@app.get("/admin")
async def admin_page(request: Request):
    local_host(request)
    return FileResponse(web / "admin.html")


@app.get("/api/admin")
async def admin(request: Request):
    authorize(request)
    guests = [dict(**g.identity(), status="closed" if g.status == "matched" else g.status,
                   sandbox_id=g.sandbox.id if g.sandbox else None,
                   expires_in=max(0, int(g.expires - time.monotonic())))
              for g in room.guests.values()]
    inbox = [dict(guest_id=g.id, guest=g.profile["name"], company_id=key,
                  company=COMPANIES[key].name, messages=v.host)
             for g in room.guests.values() for key, v in g.visits.items() if v.host]
    return dict(capacity=CAPACITY, guests=guests, inbox=inbox, cleanup_pending=len(room.cleaning),
                cleanup_failed=room.cleanup_failed)


@app.post("/api/admin/kick/{guest_id}")
async def kick(guest_id: str, request: Request):
    authorize(request)
    for token, guest in room.guests.items():
        if guest.id == guest_id:
            room.remove(token)
            return {"ok": True}
    raise HTTPException(404, "Guest already left.")


@app.post("/api/reset")
async def reset(request: Request):
    authorize(request)
    room.clear()
    return {"ok": True}
