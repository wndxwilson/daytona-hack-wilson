const signIn = document.querySelector('#sign-in');
const hostKey = document.querySelector('#host-key');
const signOut = document.querySelector('#sign-out');
const dashboard = document.querySelector('#dashboard');
const message = document.querySelector('#admin-message');
const connection = document.querySelector('#connection');
const reset = document.querySelector('#reset');
const guests = document.querySelector('#guests');
const guestRow = document.querySelector('#guest-row');
const rows = new Map();
const inbox = document.querySelector("#inbox");
const requests = new Map();
let session;

function showMessage(text) {
  message.textContent = text;
  message.hidden = !text;
}

function logOut(text = '') {
  if (session) {
    session.key = '';
    session.controller.abort();
  }
  session = undefined;
  hostKey.value = '';
  hostKey.disabled = false;
  signIn.querySelector('button').disabled = false;
  signIn.hidden = false;
  signOut.hidden = true;
  dashboard.hidden = true;
  reset.disabled = false;
  rows.clear();
  requests.clear();
  inbox.replaceChildren();
  guests.replaceChildren();
  document.querySelector('#guest-count').textContent = '';
  document.querySelector('#sandbox-count').textContent = '';
  document.querySelector('#cleanup').textContent = '';
  connection.hidden = true;
  showMessage(text);
}

function render(state) {
  document.querySelector('#guest-count').textContent = `${state.guests.length} / ${state.capacity}`;
  document.querySelector('#sandbox-count').textContent = state.guests.filter(guest => guest.sandbox_id).length;
  document.querySelector('#empty').hidden = state.guests.length > 0;
  const cleanup = document.querySelector('#cleanup');
  cleanup.textContent = `Sandbox cleanup · ${state.cleanup_pending} pending · ${state.cleanup_failed} failed`;
  cleanup.hidden = !(state.cleanup_pending || state.cleanup_failed);

  const stale = new Set(requests.keys());
  for (const item of state.inbox ?? []) {
    const path = "/api/admin/reply/" + item.guest_id + "/" + item.company_id;
    stale.delete(path);
    let chat = requests.get(path);
    if (!chat) {
      chat = chatBox(inbox, item.guest + " · " + item.company, "Reply as café host", async text => {
        const result = await fetch(path, {
          method: "POST", signal: session.controller.signal,
          headers: { "X-Cafe-Host": "Bearer " + session.key, "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        if (!result.ok) throw new Error("Reply failed. Check the guest is still here.");
      });
      chat.box.open = true;
      requests.set(path, chat);
    }
    chat.update(item.messages, m => m.sender === "host" ? "You" : item.guest);
  }
  for (const path of stale) {
    requests.get(path).box.remove();
    requests.delete(path);
  }
  const remaining = new Set(rows.keys());
  for (const guest of state.guests) {
    let row = rows.get(guest.id);
    if (!row) {
      row = guestRow.content.firstElementChild.cloneNode(true);
      rows.set(guest.id, row);
      guests.append(row);
      row.querySelector('button').addEventListener('click', () => {
        if (window.confirm(`Remove ${guest.name} from the café?`)) {
          update(`/api/admin/kick/${encodeURIComponent(guest.id)}`);
        }
      });
    }
    remaining.delete(guest.id);
    window.drawAvatar?.(row.querySelector('canvas'), guest.avatar, 0, null, guest.head);
    row.querySelector('h3').textContent = guest.name;
    row.querySelector('.eyebrow').textContent = guest.status;
    row.querySelector('.sandbox').textContent = guest.sandbox_id ? `Sandbox ${guest.sandbox_id}` : 'No sandbox assigned';
    row.querySelector('button').setAttribute('aria-label', `Remove guest ${guest.name}`);
    const seconds = Math.max(0, guest.expires_in);
    const minutes = Math.floor(seconds / 60);
    row.querySelector('.expiry').textContent = `Expires in ${minutes}:${String(seconds % 60).padStart(2, '0')}`;
  }
  for (const id of remaining) {
    rows.get(id).remove();
    rows.delete(id);
  }
}

function disableActions(disabled) {
  reset.disabled = disabled;
  guests.querySelectorAll('button').forEach(button => { button.disabled = disabled; });
}

async function update(action) {
  const current = session;
  if (!current) return;
  if (action) {
    current.action = action;
    showMessage('');
    disableActions(true);
  }
  if (current.busy) return;
  current.busy = true;
  action = current.action;
  current.action = undefined;
  if (action) disableActions(true);
  const options = {
    headers: { "X-Cafe-Host": `Bearer ${current.key}` },
    cache: 'no-store',
    signal: current.controller.signal,
  };
  try {
    if (action) {
      const result = await fetch(action, { ...options, method: 'POST' });
      if (session !== current) return;
      if (result.status === 401 || result.status === 403) {
        logOut('Sign in again to manage the café.');
        return;
      }
      if (!result.ok) throw new Error();
    }

    const result = await fetch('/api/admin', options);
    if (session !== current) return;
    if (result.status === 401 || result.status === 403) {
      logOut('The host key was rejected.');
      hostKey.focus();
      return;
    }
    if (!result.ok) throw new Error();
    const state = await result.json();
    if (session !== current) return;
    render(state);
    connection.hidden = true;
    if (dashboard.hidden) {
      signIn.hidden = true;
      signOut.hidden = false;
      dashboard.hidden = false;
      signOut.focus();
    }
  } catch {
    if (session !== current) return;
    if (dashboard.hidden) logOut('Could not connect to the café. Try again.');
    else if (action) showMessage('The café could not confirm the change.');
    else {
      connection.textContent = 'Could not refresh the guest list.';
      connection.hidden = false;
    }
  } finally {
    if (session === current) {
      current.busy = false;
      if (current.action) update();
      else if (action) disableActions(false);
    }
  }
}

signIn.addEventListener('submit', event => {
  event.preventDefault();
  if (session) return;
  session = { key: hostKey.value, controller: new AbortController(), busy: false };
  hostKey.value = '';
  hostKey.disabled = true;
  signIn.querySelector('button').disabled = true;
  showMessage('');
  update();
});

reset.addEventListener('click', () => {
  if (window.confirm('Reset the café and remove all guests?')) update('/api/reset');
});
signOut.addEventListener('click', () => {
  logOut();
  hostKey.focus();
});
window.addEventListener('pagehide', () => logOut());
setInterval(() => update(), 1000);
