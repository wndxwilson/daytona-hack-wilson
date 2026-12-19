// Keep drafts and scroll position intact while polling.
function chatBox(parent, title, placeholder, send) {
  const box = document.createElement("details");
  box.className = "chat-box";
  box.innerHTML = `<summary></summary><p class="chat-hint"></p>
    <ol role="log"></ol><p class="chat-state" role="status"></p>
    <form><input required maxlength="400" autocomplete="off">
    <button class="primary">Send</button></form><p class="error" role="alert"></p>`;
  parent.append(box);
  const summary = box.querySelector("summary");
  summary.textContent = title;
  const log = box.querySelector("ol");
  const input = box.querySelector("input");
  input.placeholder = placeholder;
  input.setAttribute("aria-label", placeholder);
  const error = box.querySelector(".error");
  const button = box.querySelector("button");
  let pending = false;
  let sending = false;
  box.addEventListener("toggle", () => {
    if (box.open) {
      summary.textContent = title;
      log.scrollTop = log.scrollHeight;
    }
  });
  box.querySelector("form").onsubmit = async event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || pending || sending) return;
    error.textContent = "";
    button.disabled = sending = true;
    try {
      await send(text);
      if (input.value.trim() === text) input.value = "";
    } catch (err) {
      error.textContent = err.message;
    } finally {
      sending = false;
      button.disabled = pending;
    }
  };
  return {
    box,
    hint: box.querySelector(".chat-hint"),
    update(messages, author, busy = false, failed = false) {
      pending = busy;
      button.disabled = sending || pending;
      const status = box.querySelector(".chat-state");
      status.textContent = busy ? "Thinking…" : failed ? "No reply received. Try asking again." : "";
      status.classList.toggle("typing", busy);
      const start = log.childElementCount;
      for (const message of messages.slice(start)) {
        const row = document.createElement("li");
        const label = document.createElement("strong");
        label.textContent = author(message);
        row.classList.toggle("mine", label.textContent === "You");
        row.append(label, message.text);
        log.append(row);
      }
      if (messages.length > start) {
        if (box.open) log.scrollTop = log.scrollHeight;
        else if (start || messages.at(-1).sender === "host") summary.textContent = title + " · New";
      }
    },
  };
}
