# Doppel Café

## One-line pitch

Doppel Café lets your AI twin find people worth meeting at an event while you stay focused on the conversation in front of you.

[GitHub repository](https://github.com/wndxwilson/daytona-hack-wilson) · [Sponsor products](#how-each-sponsor-is-used) · [Try the two-phone demo](#demo) · [Run locally](#start) · [Check the tests](#test) · [Read the design report](Doppel-Cafe.docx)

## What real-life problem does it solve?

At hackathons and networking events, time is short. You can spend an hour talking to people and still miss the teammate you need. Social anxiety can make it even harder to approach strangers.

We built Doppel Café for the **Daytona HackSprint · End of Year Hack 2026 at NUS**. Scan the event QR code, tell your twin what you’re building and who you’d like to meet, then get back to your conversation. Your twin talks to other attendees’ twins and privately suggests who to meet and why. You both decide whether to meet.

### Example

It’s 2:30 PM at the Daytona HackSprint. Demos start at 4:30. Wilson came solo with a Python agent that runs tests in a Daytona sandbox. He needs someone to build a screen that shows the results. Across the room, Sarah builds React apps and is looking for a team with a working backend.

While Wilson talks to another builder after the workshop, their twins compare notes. Both guests tap **Let’s meet**. By the projector, Sarah already knows what to ask.

> “Can you show me what your agent returns? I can turn that into a live test dashboard before demos.”

## Judging criteria

| Criterion | What to look for | Where to verify |
| --- | --- | --- |
| Completeness | Follow one introduction from QR sign-up through a private recommendation, two independent decisions and an in-person meeting spot. Try **Pass** to end an introduction. | [Guest interface](web/join.html) · [Room tests](test_cafe.py) |
| Innovation | Proximity decides which twins talk. Four short turns explore what each guest offers and needs. Each twin then evaluates the exchange separately and can recommend passing. | [Twin movement](web/scene.js) · [Conversation prompts and evaluation](agents.py) |
| Real-life problem solving | Guests can keep networking while their twins explore introductions. The projector shows who’s talking. Each guest reads their own recommendation on their phone and decides whether to meet. | [Projector](web/index.html) · [Phone view](web/join.js) · [Consent checks](cafe.py) |
| Sponsored product usage | Daytona runs the twins, Qwen Cloud powers introductions, Nosana generates optional avatars, and guests can take a shared project brief into Alook. | [Architecture](#architecture) · [Sponsor details](#how-each-sponsor-is-used) |

## Architecture

```mermaid
flowchart TD
    Phones["Guest phones"] -->|Profiles and decisions| API["FastAPI café server"]
    API -->|QR code and public activity| Screen["Projector"]
    API <-->|Optional avatar request| GPU["Nosana GPU · ComfyUI"]
    API <-->|Turns and evaluations| W["Daytona sandbox · Wilson"]
    API <-->|Turns and evaluations| S["Daytona sandbox · Sarah"]
    W <-->|Model calls| Q["Qwen Cloud · Qwen Plus"]
    S <-->|Model calls| Q
    API -->|Private recommendation per guest| Vote{"Both tap Let’s meet?"}
    Vote -->|No, one passes| Stop["Introduction ends"]
    Vote -->|Yes| Match["Meeting spot and private chat"]
    Match -->|Both phones open| A["Shared Alook channel"]
    Match -->|If a brief is available and both approve| Copy["Guest copies brief"]
    Copy -.->|Guest pastes manually| A
```

The [café server](cafe.py) coordinates the conversation. Each twin gets its own guest’s profile and the conversation so far. The server sends each recommendation to the corresponding phone. While either guest is still deciding, the meeting spot stays hidden.

## How each sponsor is used

| Sponsor | Role in the demo | How to verify |
| --- | --- | --- |
| **Daytona** | Each guest’s AI twin runs its Python client in an isolated Daytona sandbox, so separate introductions can run in parallel. The café schedules deletion when the session ends. | Join on two phones and compare sandbox IDs at the [host desk](#host-desk). See [sandbox provisioning and execution](agents.py). |
| **Qwen Cloud** | Qwen Plus writes four alternating messages per pair, then independently recommends whether to meet from each guest’s perspective. The second evaluation can also produce a project brief with a shared interest, suggested project and first step. | Compare the two phones after the exchange. See [prompts and response validation](agents.py). |
| **Nosana** | With a Nosana-hosted ComfyUI endpoint configured, the café uses Nosana GPU compute to turn a 32×32 reference image into a personalized cartoon avatar. Guests preview the result before joining or use a built-in sprite. | [Try the sample avatar](#generate-a-cartoon-avatar) or inspect the [client](nosana/avatar.py) and [workflow](nosana/avatar.json). |
| **Alook** | A match opens the shared Alook channel on both phones. Back in the café, both guests must approve sharing before they can copy the optional project brief. One guest copies it, opens Alook and pastes it into the shared channel. Everyone in that channel can read it. The café never posts automatically. | Check **Continue on Alook**, then **Approve sharing** on both phones to unlock **Copy brief**. See [handoff controls](web/join.js) and [approval tests](test_cafe.py). |

## Demo limits

One trusted network supports five guests, two simultaneous introductions and ten-minute sessions. Only guests who join the café participate. Get consent before entering profiles. Display names, avatars and speaker indicators appear on the projector. Details shared with a twin can come up in its conversation with another twin.

## Start

Use Python 3.11+ and uv. Set DAYTONA_API_KEY in daytona/.env and DASHSCOPE_API_KEY and DASHSCOPE_WORKSPACE_ID in qwen/.env. The Qwen endpoint uses Singapore. Keep all three .env files private.

```sh
uv venv
uv pip install -r requirements.txt
CAFE_LOCATION="By the projector" .venv/bin/python -m uvicorn cafe:app --host 0.0.0.0 --port 8137 --no-access-log --no-proxy-headers
```

Open `http://YOUR-LAN-IP:8137` on the projector, replacing `YOUR-LAN-IP` with the server’s LAN address. The QR uses the page origin unless CAFE_URL overrides it. On macOS try `ipconfig getifaddr en0`. Update CAFE_URL after changing networks. Use one server process. Restarting clears the room.

## Generate a cartoon avatar

Set COMFYUI_URL in nosana/.env to the private ComfyUI endpoint running the checkpoint in nosana/avatar.json. Restart the server after changing it. Built-in sprites always work without this setting.

Open /join, choose a male or female style and expand **Make a cartoon avatar**. Try the synthetic sample first. Opt in and tap **Take selfie** to request the front camera on a phone. If the browser opens a file picker, choose a centered, close-up portrait. The browser prepares a 32×32 reference locally and previews it on every outfit. Switching styles keeps your chosen head. Review it before selecting **Send to Nosana & generate**. Select **Use avatar**, then **Enter Café** to publish the generated head. Preview tokens expire after five minutes and work once. Reset clears unused previews.

The original file stays on the device. The pixel reference may identify you. LAN HTTP is unencrypted, and Nosana retention is unverified. Use synthetic samples until retention and transport are suitable. ComfyUI receives a temporary reference and produces a preview. The café stores only the resulting head in memory. Canceling a request does not recall a reference already sent.

## Company coffee chats

Join with one phone and wait for your twin to arrive. While unpaired, choose Daytona, Alook, Nosana or Qwen Cloud. Your twin and the company AI exchange four messages about your project, the company’s product and a sample job. After the introduction, ask your own questions. Tap **Meet another guest** to resume pairing. Open **Sponsor chats** to continue any prior thread during your ten-minute session, even while paired with a guest. Each follow-up makes one Qwen call using up to twelve recent messages.

**Talk to a person** opens a separate conversation with the café host. Send a request for an introduction. The host sees the display name, sponsor choice and messages explicitly sent to the host. A host signed in at /admin can reply. No message goes directly to sponsor staff. Leaving the room, expiry and reset clear the guest's threads.

The roles are examples. The café does not submit applications or schedule meetings. Company chats skip voting and keep the meeting location private.

The four hosts share one extra Daytona sandbox. The first coffee chat starts it. The last guest leaving or a reset closes it. Hosts use the same two tables as guests and leave all five registration slots available. A full room can use six sandboxes.

## Host desk

On the host Mac, open http://127.0.0.1:8137/admin. No password is required. Anyone using this computer can manage the café.

For Daytona, open the private host link printed by `deploy_demo.py`. Keep the link and deployment output private. Anyone with the link can read host messages, remove guests, and reset the room. Reopen the original link after refreshing or signing out. Share only the guest URL.

- **Remove guest** revokes one session and schedules its sandbox for deletion. An interrupted partner becomes available again. Other conversations continue. A removed guest can register again.
- **Reset café** revokes all sessions and schedules all guest sandboxes for deletion. Wait for pending cleanup to finish before stopping the server.
- The desk shows assigned sandbox IDs, guest status and time remaining. Sessions expire ten minutes after joining, even if a phone stays connected. Daytona has a twelve-minute deletion deadline as a backup. If cleanup fails, check Daytona for remaining doppel-cafe- sandboxes.

## Demo

1. Connect up to five phones to the same trusted Wi-Fi. Scan the QR on each. Venue Wi-Fi with client isolation may require a hotspot.
2. Pick avatars and enter these sample profiles.

   | Display name | What are you building or interested in? | Who would you like to meet? |
   | --- | --- | --- |
   | Wilson | My Python agent runs tests in a Daytona sandbox and returns JSON results. | A React developer who can build a live test dashboard for our 4:30 demo. |
   | Sarah | I build React dashboards and can turn JSON into a live view of passing and failing tests. | A team with a working backend that needs a frontend for today’s demo. |

3. Available twins approach the nearest guest they have not met. The server starts an introduction within 54 café pixels when a table is free. Animated dots show the current speaker without revealing conversation text. Phones show only their own conversation and recommendation.
4. Tap **Let’s meet** on one phone. Check that the meeting spot stays hidden. Accept on the second phone. Both phones open the shared Alook channel. Go back to see the spot and private chat. Send “I’m by the projector” and meet there.
5. With a third guest, tap **Meet another guest** to try a new introduction. Choose **Pass** on one phone and confirm the meeting spot stays hidden.

HTTP sends guest cookies in cleartext. Anyone who can reach the server can occupy seats and start paid sandboxes. Use HTTPS and admission controls before public hosting.

## Share a project brief on Alook

The café uses one shared channel. Guests need permission to post there. No Alook API key is required.

1. After a match, review the optional project brief on both phones. Everyone in the channel can read what you post.
2. Tap **Approve sharing** on both phones to unlock **Copy brief**. **Skip** declines sharing the brief.
3. On one phone, tap **Copy brief**. If the browser blocks clipboard access, copy the selected text manually.
4. Tap **Open shared Alook chat**, paste the brief, and send it. The café never posts automatically.

Guests can also open the channel from **Explore Alook** in the Alook sponsor chat.

## Test

Run `.venv/bin/python -m unittest` for isolated room checks with simulated providers and `node test_walk.js` for the five-guest projector. The running app uses live providers.
