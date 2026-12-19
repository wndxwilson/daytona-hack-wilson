const byId = (id) => document.getElementById(id);
const joinForm = byId("join-form");
const enterButton = byId("enter");
const alookChannel = "https://alook.ai/c/channels/NI3hezMCHEeHOZLhnPrfm/xa3WGdFx-Bu1oEM4Cl8pw";
const connection = byId("connection");
const messageList = byId("messages");
let requestVersion = 0;
let lastSnapshot = "";
let lastGuests = "";
let conversation = null;
let joining = false;
const photo = { pending: null, localHead: null, generated: null, approved: false };
const reference = byId("avatar-reference");
const photoInputs = [byId("avatar-camera"), byId("avatar-photo")];
const photoOptIn = byId("photo-opt-in");
const avatarStatus = byId("avatar-status");

function showMessage(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function avatarCanvas(index, head) {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 112;
  canvas.setAttribute("aria-hidden", "true");
  drawAvatar(canvas, index, 0, null, head);
  return canvas;
}

const styles = ["Male · Teal", "Female · Rust", "Female · Violet", "Male · Gold"];
for (const index of [0, 3, 1, 2]) {
  const option = document.createElement("label");
  const radio = document.createElement("input");
  const tile = document.createElement("span");
  option.className = "avatar-option";
  radio.type = "radio";
  radio.name = "avatar";
  radio.value = index;
  radio.defaultChecked = index === 0;
  radio.setAttribute("aria-label", styles[index]);
  radio.addEventListener("change", renderPhoto);
  tile.className = "avatar-choice";
  tile.append(avatarCanvas(index), styles[index].split(" · ")[0]);
  option.append(radio, tile);
  byId("avatar-picker").append(option);
}
renderPhoto();

function renderPhoto() {
  const pending = !!photo.pending;
  const index = Number(joinForm.elements.avatar.value);
  const head = photo.generated?.head ?? photo.localHead;
  const reviewing = head && !photo.approved;
  byId("preview-label").textContent = reviewing ? "Private preview" : "On the café screen";
  byId("preview-help").textContent = reviewing
    ? photo.generated ? "Select Use avatar to confirm this head." : "Generate this head or use a default avatar."
    : "Anyone with the link can see your name and avatar.";
  photoOptIn.disabled = joining;
  for (const input of photoInputs) input.disabled = !photoOptIn.checked || pending || joining;
  byId("avatar-sample").disabled = pending || joining;
  byId("avatar-reference-review").hidden = !photo.localHead;
  byId("avatar-generate").hidden = !photo.localHead || pending;
  byId("avatar-generate").disabled = joining;
  byId("avatar-result").hidden = !photo.generated || photo.approved;
  byId("avatar-use").hidden = !photo.generated || photo.approved;
  byId("avatar-use").disabled = joining;
  byId("avatar-cancel").hidden = !pending;
  byId("avatar-default").hidden = pending || (!photo.localHead && !head && avatarStatus.hidden);
  byId("avatar-default").disabled = joining;
  enterButton.disabled = pending || joining;
  enterButton.textContent = reviewing ? "Finish avatar selection" : "Enter Café";
  for (const radio of joinForm.elements.avatar) {
    radio.disabled = joining;
    drawAvatar(radio.nextElementSibling.querySelector("canvas"), Number(radio.value), 0, null, head);
  }
  drawAvatar(byId("avatar-generated"), index, 0, null, head);
  drawAvatar(byId("preview"), index, 0, null, head);
}

function clearReference() {
  photo.localHead = null;
  reference.getContext("2d").clearRect(0, 0, reference.width, reference.height);
}

function clearPhoto(message = "") {
  photo.pending?.abort();
  photo.pending = null;
  photo.generated = null;
  photo.approved = false;
  for (const input of photoInputs) input.value = "";
  clearReference();
  showMessage(avatarStatus, message);
  renderPhoto();
}

async function preparePhoto(file) {
  clearPhoto();
  const operation = new AbortController();
  const image = new Image();
  const source = file ? URL.createObjectURL(file) : "/nosana/sample.png";
  operation.signal.addEventListener("abort", () => image.removeAttribute("src"), { once: true });
  photo.pending = operation;
  showMessage(avatarStatus, "Preparing pixel reference…");
  renderPhoto();
  try {
    image.src = source;
    await image.decode();
    if (photo.pending !== operation) return;
    const { naturalWidth, naturalHeight } = image;
    const size = Math.min(naturalWidth, naturalHeight);
    const ctx = reference.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, (naturalWidth - size) / 2, (naturalHeight - size) / 2, size, size, 0, 0, 32, 32);
    photo.localHead = reference.toDataURL("image/png");
    showMessage(avatarStatus, "");
  } catch {
    if (photo.pending === operation) showMessage(avatarStatus, "Couldn’t open that image. Try another photo or the sample.");
  } finally {
    if (file) URL.revokeObjectURL(source);
    if (photo.pending === operation) {
      photo.pending = null;
      renderPhoto();
    }
  }
}

photoOptIn.addEventListener("change", () => {
  if (photoOptIn.checked) renderPhoto();
  else clearPhoto();
});
for (const input of photoInputs) {
  input.addEventListener("change", () => {
    if (photoOptIn.checked && input.files[0]) preparePhoto(input.files[0]);
  });
}
byId("avatar-sample").addEventListener("click", () => preparePhoto());
byId("avatar-cancel").addEventListener("click", () => {
  if (photo.localHead) {
    photo.pending.abort();
    photo.pending = null;
    showMessage(avatarStatus, "Stopped waiting. You can try again or use a default avatar.");
    renderPhoto();
  } else {
    clearPhoto("Canceled.");
  }
});
byId("avatar-default").addEventListener("click", () => clearPhoto());
byId("avatar-use").addEventListener("click", () => {
  if (!photo.generated) return;
  photo.approved = true;
  showMessage(avatarStatus, "Generated avatar selected.");
  renderPhoto();
});
byId("avatar-generate").addEventListener("click", async () => {
  if (!photo.localHead || photo.pending || joining) return;
  const operation = new AbortController();
  const timer = setTimeout(() => operation.abort(), 15000);
  photo.pending = operation;
  showMessage(avatarStatus, "Generating your avatar…");
  renderPhoto();
  try {
    const body = await new Promise((resolve) => reference.toBlob(resolve, "image/png"));
    if (photo.pending !== operation) return;
    if (!body) throw new Error();
    const response = await fetch("/api/avatar", {
      method: "POST",
      headers: { "Content-Type": "image/png", "X-Avatar-Consent": "yes" },
      body,
      signal: operation.signal,
    });
    const result = await response.json();
    if (photo.pending !== operation) return;
    if (operation.signal.aborted) throw new Error();
    if (!response.ok) throw new Error(typeof result?.detail === "string" ? result.detail : "");
    if (typeof result?.token !== "string" || !result.token || typeof result.head !== "string" ||
        !result.head.startsWith("data:image/png;base64,")) throw new Error();
    const portrait = new Image();
    portrait.src = result.head;
    await portrait.decode();
    if (photo.pending !== operation) return;
    if (portrait.naturalWidth !== 48 || portrait.naturalHeight !== 48) throw new Error("Invalid avatar. Try again.");
    photo.generated = { token: result.token, head: result.head };
    clearReference();
    showMessage(avatarStatus, "");
  } catch (error) {
    if (photo.pending === operation) {
      showMessage(avatarStatus, operation.signal.aborted
        ? "Generation timed out. Try again or use a default avatar."
        : error.message || "Couldn’t generate an avatar. Try again or use a default avatar.");
    }
  } finally {
    clearTimeout(timer);
    if (photo.pending === operation) {
      photo.pending = null;
      renderPhoto();
    }
  }
});

joinForm.addEventListener("reset", () => {
  clearPhoto();
  byId("photo-avatar").open = false;
  queueMicrotask(renderPhoto);
});

byId("name").addEventListener("input", (event) => {
  byId("preview-name").textContent = event.target.value.trim() || "Your name";
});

async function post(path, body) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) {
    throw new Error(typeof result.detail === "string" ? result.detail : "The café couldn’t save that. Please try again.");
  }
}

joinForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (joining || photo.pending) return;
  if (photo.localHead || (photo.generated && !photo.approved)) {
    byId("photo-avatar").open = true;
    const action = byId(photo.localHead ? "avatar-generate" : "avatar-use");
    action.focus();
    action.scrollIntoView({ block: "center" });
    return;
  }
  const form = new FormData(joinForm);
  const name = form.get("name").trim();
  const bio = form.get("bio").trim();
  const goal = form.get("goal").trim();
  const error = byId("join-error");
  if (!name || !bio || !goal) {
    showMessage(error, "Please fill in all three profile fields.");
    return;
  }
  const profile = { name, bio, goal, avatar: Number(form.get("avatar")) };
  if (photo.approved) profile.avatar_token = photo.generated.token;
  joining = true;
  renderPhoto();
  showMessage(error, "");
  try {
    await post("/api/join", profile);
    requestVersion++;
    clearPhoto();
    byId("registration").hidden = true;
    showMessage(connection, "Taking your seat…");
  } catch (err) {
    showMessage(error, err.message);
  } finally {
    joining = false;
    renderPhoto();
  }
});

function bindDecision(path, yes, no, error) {
  async function decide(accept) {
    const id = conversation;
    yes.disabled = no.disabled = true;
    showMessage(error, "");
    try {
      await post(path, { accept, conversation: id });
      if (id !== conversation) return;
      requestVersion++;
      yes.parentElement.hidden = true;
    } catch (err) {
      if (id === conversation) showMessage(error, err.message);
    } finally {
      yes.disabled = no.disabled = false;
    }
  }
  yes.addEventListener("click", () => decide(true));
  no.addEventListener("click", () => decide(false));
}
bindDecision("/api/decision", byId("accept"), byId("pass"), byId("decision-error"));
bindDecision("/api/brief-approval", byId("approve-brief"), byId("skip-brief"), byId("brief-feedback"));

function renderHandoff(handoff) {
  const status = handoff?.status;
  byId("handoff").hidden = !handoff;
  const brief = byId("brief");
  const text = handoff?.brief ?? "";
  if (brief.textContent !== text) showMessage(brief, text);
  byId("brief-audience").hidden = !text;
  byId("brief-actions").hidden = status !== "review";
  byId("brief-export").hidden = status !== "ready";
  if (status === "ready") byId("open-alook").href = alookChannel;
  else byId("open-alook").removeAttribute("href");
  byId("brief-status").textContent = {
    review: "You both need to approve this exact text before sharing.",
    waiting: "You approved. Waiting for your match.",
    ready: "You both approved. One of you can copy the brief, open Alook and paste it into the channel.",
    skipped: "Sharing skipped. You can still meet and chat here.",
  }[status] ?? "";
  if (status !== "ready") showMessage(byId("brief-feedback"), "");
}

byId("copy-brief").addEventListener("click", async () => {
  if (byId("brief-export").hidden) return;
  const id = conversation;
  const brief = byId("brief");
  const feedback = byId("brief-feedback");
  try {
    await navigator.clipboard.writeText(brief.textContent);
    if (id === conversation && !byId("brief-export").hidden) showMessage(feedback, "Copied. Paste the brief in Alook.");
  } catch {
    if (id !== conversation || byId("brief-export").hidden) return;
    window.getSelection()?.selectAllChildren(brief);
    showMessage(feedback, "Copy the selected text manually, then paste it in Alook.");
  }
});

byId("next").addEventListener("click", async () => {
  byId("next").disabled = true;
  try {
    await post("/api/next", {});
    requestVersion++;
    renderHandoff();
    byId("next").hidden = true;
  } catch (err) {
    showMessage(connection, err.message);
  } finally {
    byId("next").disabled = false;
  }
});

function renderCompanies(companies) {
  byId("coffee").hidden = !companies.length;
  if (!companies.length) showMessage(byId("coffee-error"), "");
  const list = byId("companies");
  list.replaceChildren();
  for (const company of companies) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    const role = document.createElement("small");
    role.textContent = company.role;
    button.append(avatarCanvas(company.avatar), company.name, role);
    button.addEventListener("click", async () => {
      button.disabled = true;
      showMessage(byId("coffee-error"), "");
      try {
        await post("/api/coffee/" + company.id, {});
        requestVersion++;
        byId("coffee").hidden = true;
      } catch (err) {
        showMessage(byId("coffee-error"), err.message);
        button.disabled = false;
      }
    });
    list.append(button);
  }
}

const threads = new Map();
let directChat;

function renderChats(state) {
  if (conversation !== state.conversation) {
    byId("direct").replaceChildren();
    directChat = null;
  }
  if (state.direct) {
    const path = "/api/direct/" + state.conversation;
    if (!directChat) {
      directChat = chatBox(byId("direct"), "Continue in person or message here",
        "Send a private message", text => post(path, { text }));

      directChat.box.open = true;
    }
    directChat.hint.textContent = state.partner_present
      ? "Only you and your match see these messages. Leaving ends the chat."
      : "Your match has left this chat.";
    directChat.box.querySelector("form").hidden = !state.partner_present;
    directChat.update(state.direct, m => m.speaker === state.me ? "You" : state.guests[m.speaker].name);
  }
  const visits = state.visits ?? [];
  byId("visits").hidden = !visits.length;
  for (const visit of visits) {
    if (!threads.has(visit.id)) {
      const root = byId("threads");
      const path = "/api/coffee/" + visit.id;
      const ai = chatBox(root, visit.name + " AI", "Ask a follow-up", text => post(path + "/ask", { text }));
      if (visit.id === "alook") {
        const link = document.createElement("a");
        link.href = alookChannel;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Explore Alook";
        ai.hint.append(link);
      }
      const human = chatBox(root, "Talk to a person · " + visit.name, "Ask the host for an introduction",
        text => post(path + "/host", { text }));
      human.hint.textContent = "Your name, sponsor choice and messages here go to the café host. The host can help you find a representative. Your AI chat stays private.";
      ai.box.open = state.status === "coffee" && state.guests[1]?.id === visit.id;
      threads.set(visit.id, { ai, human });
    }
    const { ai, human } = threads.get(visit.id);
    ai.update(visit.messages, m => m.human ? "You" : m.speaker ? visit.name + " AI" : "Your twin",
      visit.pending, visit.error);
    human.update(visit.host, m => m.sender === "guest" ? "You" : "Café host");
  }
}

function renderSession(state) {
  renderChats(state);
  renderHandoff(state.handoff);
  renderCompanies(state.companies ?? []);
  if (conversation !== state.conversation) {
    conversation = state.conversation;
    messageList.replaceChildren();
    showMessage(byId("decision-error"), "");
    for (const id of ["recommendation-title", "reason", "opener"]) byId(id).textContent = "";
  }
  byId("next").hidden = !conversation || !["matched", "closed", "failed", "coffee"].includes(state.status);
  const other = state.guests[1 - state.me];
  const name = other?.name ?? "the other guest";
  const status = {
    starting: ["Checking in", "Your twin is arriving.", "Starting your private sandbox…"],
    waiting: ["Waiting for a guest", "Your twin is exploring.", "Nearby twins will meet automatically. You can also visit a sponsor."],
    coffee: ["Sponsor chat", name, "Your turn. Ask the AI a question or talk to the café host."],
    talking: other?.role ? ["AI coffee chat", name, `Exploring a sample role · ${other.role}`] : ["Conversation in progress", "The twins are talking.", `Your AI twin is networking with ${name}’s AI.`],
    deciding: ["Time to decide", state.decided ? "Your choice is in." : "Your twin has a recommendation.", state.decided ? "Waiting for the other guest’s choice." : ""],
    matched: ["It’s a match", `Meet ${name} in person.`, state.location ?? ""],
    closed: ["Session closed", "Your café session has ended.", ""],
    failed: ["Exchange interrupted", "Your twin couldn’t finish.", "Ask the host for help or try another introduction."],
  }[state.status];

  byId("status-label").textContent = status[0];
  byId("status-title").textContent = status[1];
  showMessage(byId("status-detail"), status[2]);

  const twins = byId("twins");
  const guests = JSON.stringify(state.guests);
  if (lastGuests !== guests) {
    lastGuests = guests;
    twins.replaceChildren(...state.guests.map((guest, index) => {
      const twin = document.createElement("div");
      const label = document.createElement("span");
      twin.className = "twin";
      label.textContent = index === state.me ? `${guest.name} (you)` : guest.name;
      twin.append(avatarCanvas(guest.avatar, guest.head), label);
      return twin;
    }));
  }
  twins.hidden = state.guests.length === 0;

  [...twins.children].forEach((node, index) => {
    node.classList.toggle("speaking", state.status === "talking" && state.messages.length < 4 &&
      state.messages.length % 2 === index);
  });
  const recommendation = state.recommendation;
  byId("recommendation").hidden = state.status !== "deciding" || !recommendation;
  if (recommendation) {
    byId("recommendation-title").textContent = recommendation.recommend_meeting
      ? `You should meet ${name}.`
      : "Your twin suggests passing on this match.";
    byId("reason").textContent = recommendation.reason;
    byId("starter").hidden = !recommendation.conversation_starter;
    byId("opener").textContent = recommendation.conversation_starter ?? "";
    byId("actions").hidden = state.decided;
  }

  byId("conversation").hidden = state.status === "coffee" || state.messages.length === 0;
  if (state.status === "coffee") return;
  for (const message of state.messages.slice(messageList.childElementCount)) {
    const item = document.createElement("li");
    const speaker = document.createElement("strong");
    speaker.textContent = `${state.guests[message.speaker]?.name ?? "Guest"}’s AI`;
    item.append(speaker, message.text);
    messageList.append(item);
  }
}

async function poll() {
  const version = requestVersion;
  try {
    const response = await fetch("/api/session", { cache: "no-store" });
    if (!response.ok && response.status !== 401) throw new Error();
    const state = response.ok ? await response.json() : null;
    if (version !== requestVersion) return;
    if (state) {
      if (!lastSnapshot) clearPhoto();
      const snapshot = JSON.stringify(state);
      if (snapshot !== lastSnapshot) {
        renderSession(state);
        lastSnapshot = snapshot;
      }
    } else if (lastSnapshot) {
      renderHandoff();
      threads.clear();
      directChat = null;
      byId("direct").replaceChildren();
      byId("threads").replaceChildren();
      conversation = null;
      lastSnapshot = "";
      lastGuests = "";
      joinForm.reset();
      byId("preview-name").textContent = "Your name";
      byId("twins").replaceChildren();
      messageList.replaceChildren();
      for (const id of ["status-title", "status-detail", "recommendation-title", "reason", "opener"]) {
        byId(id).textContent = "";
      }
      showMessage(byId("join-error"), "");
      showMessage(byId("decision-error"), "");
    }
    byId("session").hidden = !state;
    byId("registration").hidden = !!state;
    showMessage(connection, "");
  } catch {
    showMessage(connection, "Connection interrupted. Reconnecting…");
  } finally {
    setTimeout(poll, 1000);
  }
}

poll();
