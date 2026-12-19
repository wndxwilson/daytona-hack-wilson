const room = document.querySelector('#room').getContext('2d');
const ink = '#2e1a27';
const fill = (x, y, w, h, color) => {
  room.fillStyle = color;
  room.fillRect(x, y, w, h);
};
const polygon = (points, color) => {
  room.fillStyle = color;
  room.beginPath();
  points.forEach(([x, y], index) => index ? room.lineTo(x, y) : room.moveTo(x, y));
  room.closePath();
  room.fill();
};
const wood = (x, y, w, h) => {
  fill(x, y, w, h, '#492833');
  fill(x + 1, y + 1, w - 2, h - 2, '#865047');
  fill(x + 2, y + 1, w - 4, 1, '#bc7855');
};
let seed = 19;
const rand = (limit) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed % limit;
};

function architecture() {
  fill(0, 0, 480, 270, '#57343e');
  fill(0, 16, 480, 100, '#633c45');
  for (let y = 18; y < 127; y += 9) {
    for (let x = -(y % 2) * 11; x < 480; x += 22) {
      fill(x, y, 21, 8, ['#603943', '#643d47', '#67404a', '#603944'][rand(7) % 4]);
      if (rand(5) === 0) fill(x + 2, y + 1, 10, 1, '#734551');
    }
  }
  fill(0, 123, 480, 61, '#59333b');
  for (let x = 0; x < 480; x += 18) {
    fill(x + 1, 125, 16, 51, '#633940');
    fill(x + 2, 126, 1, 48, '#76474b');
  }
  wood(0, 119, 480, 6);
  wood(0, 174, 480, 8);
  fill(0, 181, 480, 89, '#714345');
  for (let y = 184; y < 270; y += 8) {
    fill(0, y, 480, 1, '#4e303c');
    fill(0, y + 1, 480, 1, '#89534b');
    for (let x = -((y * 9) % 62); x < 480; x += 63) {
      fill(x, y + 1, 1, 7, '#553440');
      fill(x + 3 + rand(15), y + 4, 8 + rand(20), 1, '#7d4b48');
    }
  }
  polygon([[89, 181], [391, 181], [438, 224], [42, 224]], '#4e303b');
  polygon([[91, 182], [389, 182], [431, 221], [49, 221]], '#956052');
  polygon([[94, 184], [386, 184], [423, 218], [57, 218]], '#79484a');
  for (let y = 187; y < 218; y += 5) {
    const spread = y - 184;
    fill(94 - spread, y, 292 + spread * 2, 1, '#86504c');
  }
  fill(0, 0, 480, 12, '#2f1c30');
  fill(0, 12, 480, 4, '#44263a');
  wood(0, 15, 480, 5);
  wood(0, 0, 8, 182);
}

function sunsetWindow() {
  fill(192, 24, 206, 136, '#352232');
  fill(196, 27, 198, 129, '#b27157');
  fill(200, 31, 190, 121, '#563947');
  const sky = [
    [34, '#735473'], [44, '#8d5e79'], [54, '#ad6b7e'], [64, '#c98284'],
    [74, '#dc9286'], [84, '#e9a087'], [94, '#f1b28c'], [106, '#f6c894'],
    [114, '#f9d29e'], [124, '#f3b884'],
  ];
  sky.forEach(([y, color], i) => fill(203, y, 184, (sky[i + 1]?.[0] ?? 150) - y, color));
  for (const [x, y, w] of [[211, 62, 36], [222, 64, 26], [250, 50, 30], [254, 48, 17],
    [286, 76, 34], [326, 60, 42], [335, 57, 35], [212, 95, 45], [335, 89, 49]]) {
    fill(x, y, w, 2, '#f3bc99');
  }
  const sun = '#ffdfaa';
  fill(293, 83, 31, 2, sun);
  fill(289, 85, 39, 4, sun);
  fill(286, 89, 45, 7, sun);
  fill(284, 96, 49, 17, sun);
  fill(286, 113, 45, 4, sun);
  for (let x = 204; x < 385;) {
    const width = 6 + rand(10);
    const top = 110 + rand(19);
    fill(x, top, width, 40, '#8c6780');
    fill(x + 1, top - 2, width - 2, 2, '#8c6780');
    if (width > 10) fill(x + 3, top - 6, 1, 4, '#936981');
    x += width + 1;
  }
  for (let x = 203; x < 385;) {
    const width = Math.min(387 - x, 7 + rand(8));
    const top = 123 + rand(11);
    fill(x, top, width, 150 - top, '#5d4968');
    fill(x + 1, top - 2, width - 2, 2, '#5d4968');
    for (let y = top + 4; y < 146; y += 5) {
      for (let offset = 2; offset < width - 1; offset += 4) {
        if (rand(5) > 1) fill(x + offset, y, 2, 2, ['#e3a980', '#bc7a7a', '#f6c785'][rand(3)]);
      }
    }
    x += width + 1;
  }
  fill(203, 144, 184, 6, '#4d3858');
  for (const x of [249, 294, 341]) {
    fill(x, 31, 4, 121, '#583740');
    fill(x + 1, 33, 1, 119, '#a96f63');
  }
  fill(200, 106, 190, 4, '#583740');
  fill(202, 106, 185, 1, '#a66a60');
  for (const x of [212, 255, 303, 348]) {
    polygon([[x + 20, 35], [x + 23, 35], [x + 2, 93], [x + 1, 93]], '#ffffff1b');
  }
  wood(188, 151, 212, 8);
}

function light(x, y) {
  fill(x, 18, 2, y - 18, '#382639');
  fill(x + 1, 20, 1, y - 20, '#a67259');
  fill(x - 9, y + 4, 20, 9, '#eeb17620');
  fill(x - 15, y + 9, 32, 11, '#f5ae6517');
  fill(x - 3, y, 8, 3, '#362439');
  fill(x - 6, y + 3, 14, 3, '#5e3e44');
  fill(x - 9, y + 6, 20, 3, '#a46751');
  fill(x - 11, y + 9, 24, 2, '#452837');
  fill(x - 8, y + 11, 18, 2, '#f7bd7b');
  fill(x - 5, y + 13, 12, 2, '#ffe2a3');
}

function plant(x, y, scale, variant) {
  const draw = (dx, dy, w, h, color) => fill(x + dx * scale, y + dy * scale, w * scale, h * scale, color);
  const green = variant ? '#526c55' : '#436b56';
  const bright = variant ? '#8a8c60' : '#77906a';
  draw(-7, -6, 14, 4, '#462b36');
  draw(-6, -2, 12, 8, '#a36150');
  draw(-4, 6, 8, 1, '#4c2e39');
  draw(-5, 0, 2, 5, '#c07b58');
  draw(4, -1, 2, 6, '#80483e');
  draw(-6, -5, 12, 2, '#d28b65');
  draw(0, -22, 1, 16, '#879462');
  draw(-6, -13, 6, 1, '#657b57');
  draw(1, -16, 6, 1, '#657b57');
  draw(-8, -18, 5, 4, green);
  draw(-10, -20, 5, 3, bright);
  draw(-4, -24, 5, 3, bright);
  draw(-2, -22, 3, 5, green);
  draw(4, -23, 7, 4, green);
  draw(8, -24, 3, 2, bright);
  draw(5, -20, 5, 4, green);
  draw(3, -15, 4, 4, green);
  draw(-4, -15, 3, 4, green);
  draw(-7, -14, 4, 2, bright);
}

function counter() {
  wood(17, 86, 133, 4);
  wood(21, 109, 137, 5);
  for (let x = 33; x < 131; x += 9) {
    fill(x, 98, 6, 10, '#382734');
    fill(x + 1, 99, 5, 8, ['#b16b58', '#789078', '#d49d72'][rand(3)]);
    fill(x + 1, 102, 5, 3, '#e7c2a0');
  }
  plant(113, 81, 1, false);
  plant(143, 81, 1, true);
  for (const x of [41, 48, 55, 62, 69]) {
    fill(x, 80, 6, 5, '#e4b995');
    fill(x + 2, 81, 5, 3, '#90675c');
    fill(x, 80, 4, 4, '#eccba0');
  }
  fill(19, 154, 155, 33, '#3d2732');
  fill(23, 159, 146, 25, '#815046');
  for (let x = 27; x < 165; x += 23) wood(x, 160, 22, 21);
  wood(19, 178, 153, 5);
  wood(15, 147, 163, 9);
  fill(17, 148, 158, 1, '#d09365');
  fill(22, 151, 147, 2, '#9c5f50');
  fill(32, 128, 52, 19, '#362834');
  fill(34, 122, 48, 8, '#9d7a74');
  fill(36, 123, 44, 4, '#c6a197');
  fill(36, 130, 45, 5, '#6b565f');
  fill(37, 135, 15, 9, '#563e45');
  fill(66, 135, 14, 9, '#563e45');
  fill(32, 145, 52, 2, '#b88f80');
  for (const x of [42, 64]) {
    fill(x, 131, 7, 1, '#e3b991');
    fill(x + 2, 133, 3, 3, '#b48d7f');
    fill(x + 1, 139, 6, 5, '#efd2aa');
    fill(x + 6, 140, 3, 2, '#e1b78b');
  }
  fill(73, 129, 3, 2, '#efa278');
  fill(90, 126, 12, 18, '#3c2b38');
  fill(92, 127, 8, 8, '#9d7469');
  fill(93, 129, 6, 5, '#785447');
  fill(89, 124, 14, 2, '#542e39');
  fill(90, 143, 13, 3, '#a87a63');
  fill(109, 132, 40, 14, '#63454d');
  fill(111, 130, 35, 14, '#b08379');
  fill(113, 132, 31, 10, '#d5a28b');
  for (const x of [115, 124, 133]) {
    fill(x, 136, 7, 5, '#a65c49');
    fill(x + 1, 135, 5, 2, '#ecb476');
    fill(x + 2, 136, 1, 1, '#ffcf8e');
  }
  fill(111, 130, 35, 1, '#efd1a0');
  fill(108, 145, 43, 2, '#52333b');
}

const tables = [[100, 180], [299, 379]];
const chairY = 189;

function seating([left, right]) {
  const center = (left + right) / 2;
  polygon([[left - 17, 209], [right + 16, 209], [right + 24, 215], [right + 15, 219],
    [left - 17, 219], [left - 23, 215]], '#593540');
  for (const x of [left, right]) {
    wood(x - 11, 181, 22, 7);
    wood(x - 11, 186, 3, 25);
    wood(x + 8, 186, 3, 25);
    wood(x - 12, 199, 24, 5);
    fill(x - 9, 200, 18, 2, '#bd795e');
  }
  wood(center - 22, 201, 5, 14);
  wood(center + 17, 201, 5, 14);
  fill(center - 18, 210, 36, 2, '#54313b');
  polygon([[center - 19, 193], [center + 19, 193], [center + 26, 197],
    [center + 26, 202], [center + 20, 205], [center - 20, 205], [center - 26, 202],
    [center - 26, 197]], '#452a36');
  polygon([[center - 19, 192], [center + 19, 192], [center + 26, 197],
    [center + 20, 201], [center - 20, 201], [center - 26, 197]], '#bd7859');
  fill(center - 19, 197, 38, 1, '#d39264');
  for (const x of [center - 18, center + 10]) {
    fill(x, 196, 9, 2, '#754449');
    fill(x + 1, 195, 7, 1, '#e3a575');
    fill(x + 2, 191, 5, 5, '#eed3a8');
    fill(x + 3, 191, 3, 1, '#9d6351');
    fill(x + 7, 192, 2, 2, '#c88f73');
  }
  fill(center - 4, 194, 8, 4, '#67404a');
  fill(center - 2, 190, 4, 6, '#d79460');
  fill(center - 1, 186, 2, 5, '#fbd78e');
  fill(center, 185, 1, 3, '#fff0ae');
}

architecture();
sunsetWindow();
room.save();
room.translate(0, -12);
counter();
room.restore();
wood(423, 103, 21, 21);
fill(425, 105, 17, 17, '#c89b75');
fill(427, 107, 13, 13, '#664856');
fill(430, 112, 7, 5, '#e9bd8d');
fill(437, 113, 2, 3, '#e9bd8d');
fill(431, 113, 5, 1, '#9e6559');
fill(429, 117, 10, 1, '#edc598');
light(166, 49);
light(241, 35);
light(355, 42);
plant(264, 148, 1, false);
plant(389, 147, 1, false);
plant(420, 198, 2, true);
plant(446, 203, 1, false);
plant(30, 199, 2, false);
room.save();
room.translate(0, -12);
tables.forEach(seating);
room.restore();

const letters = {
  D: ['1110', '1001', '1001', '1001', '1110'],
  O: ['0110', '1001', '1001', '1001', '0110'],
  P: ['1110', '1001', '1110', '1000', '1000'],
  E: ['1111', '1000', '1110', '1000', '1111'],
  L: ['1000', '1000', '1000', '1000', '1111'],
  C: ['0111', '1000', '1000', '1000', '0111'],
  A: ['0110', '1001', '1111', '1001', '1001'],
  F: ['1111', '1000', '1110', '1000', '1000'],
};
const brand = document.querySelector('#wordmark').getContext('2d');
function writePixels(word, y, color) {
  [...word].forEach((letter, index) => {
    letters[letter].forEach((row, rowIndex) => {
      [...row].forEach((pixel, colIndex) => {
        if (pixel === '0') return;
        const x = index * 10 + colIndex * 2;
        brand.fillStyle = '#3a2532';
        brand.fillRect(x + 1, y + rowIndex * 2 + 2, 2, 2);
        brand.fillStyle = color;
        brand.fillRect(x, y + rowIndex * 2, 2, 2);
      });
    });
  });
}
writePixels('DOPPEL', 1, '#fff0ca');
writePixels('CAFE', 20, '#ffb17b');
brand.fillStyle = '#ffb17b';
brand.fillRect(35, 15, 3, 2);
brand.fillRect(33, 17, 3, 2);

const stage = document.querySelector('#guests');
const tags = document.querySelector('#names');
const guestTemplate = document.querySelector('#guest');
const activity = document.querySelector('#activity');
const occupancy = document.querySelector('#occupancy');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const twins = new Map();
const stations = [240, 143, 337, 46, 434, 94, 192, 288, 386];
const aisleY = 216;
const floorY = 239;
let crossing;

function crossAisle(twin) {
  const destination = twin.leaving ? [twin.targetX ?? twin.home, twin.targetX == null ? floorY : aisleY] : twin.chair;
  twin.route = [[twin.x, aisleY], [destination[0], aisleY], destination];
}

function walk(now) {
  const guests = [...twins.values()];
  // A single guest at a time uses the aisle between the chairs and the walking area.
  if (!crossing?.crossing || !guests.includes(crossing)) {
    crossing = guests.find(twin => twin.leaving) ?? guests.find(twin => twin.crossing);
  }
  for (const twin of guests) {
    const { chair, home } = twin;
    const elapsed = Math.min(0.1, (now - twin.last) / 1000);
    twin.last = now;
    if (!chair && !twin.crossing && twin.targetX != null) {
      twin.route = [[twin.targetX, aisleY]];
    } else if (!chair && !twin.crossing && !twin.route.length && now >= twin.rest) {
      const next = twin.x < home ? home + 7 : home - 7;
      twin.route.push([next, floorY + (next > home ? 2 : -1)]);
    }
    const [x, y] = twin.route[0] ?? [twin.x, twin.y];
    const dx = x - twin.x;
    const dy = y - twin.y;
    const distance = Math.hypot(dx, dy);
    let moved = 0;
    if (reducedMotion.matches) {
      [twin.x, twin.y] = chair ?? [twin.targetX ?? home, twin.targetX == null ? floorY : aisleY];
      twin.route.length = 0;
      twin.crossing = false;
      twin.leaving = false;
    } else if (!twin.crossing || twin === crossing) {
      const step = elapsed * (twin.crossing ? 148 : 26);
      if (distance > step) {
        twin.x += dx / distance * step;
        twin.y += dy / distance * step;
        moved = step;
      } else {
        twin.x = x;
        twin.y = y;
        moved = distance;
        if (twin.route.shift() && !twin.route.length) {
          twin.crossing = twin.leaving && Boolean(twin.chair);
          twin.leaving = false;
          if (twin.crossing) crossAisle(twin);
          if (crossing === twin) crossing = undefined;
          twin.rest = now + 400 + Math.random() * 900;
        }
      }
    }
    const seated = chair && !twin.crossing;
    const facing = seated ? twin.facingAtTable : moved && Math.abs(dx) > 1 ? Math.sign(dx) : twin.facing ?? 0;
    const stride = seated ? null : moved ? [0, 3, 0, -3][Math.floor((twin.travel += moved) / 5) % 4] : 0;
    const { node } = twin;
    node.style.left = Math.round(twin.x) / 4.8 + '%';
    node.style.top = Math.round(twin.y) / 2.7 + '%';
    node.style.zIndex = Math.round(twin.y);
    node.classList.toggle('roaming', !seated);
    drawAvatar(twin.canvas, twin.avatar, facing, stride, twin.head);
    twin.facing = facing;
    twin.stride = stride;
  }

  const labels = [];
  for (const twin of guests.sort((a, b) => a.y - b.y)) {
    const x = Math.round(twin.x);
    const y = Math.round(twin.y);
    let top = y - (twin.stride === null ? 52 : 61);
    while (labels.some(label => Math.abs(label.x - x) < 65 &&
      top < label.top + 12 + (twin.speaking ? 15 : 0) &&
      top > label.top - 12 - (label.speaking ? 15 : 0))) top -= 12;
    labels.push({ x, top, speaking: twin.speaking });
    twin.label.style.left = x / 4.8 + '%';
    twin.label.style.top = top / 2.7 + '%';

  }
  requestAnimationFrame(walk);
}
requestAnimationFrame(walk);

function updateScene(cafe) {
  const occupants = [...cafe.guests, ...(cafe.companies ?? [])];
  for (const [id, twin] of twins) {
    if (occupants.some(guest => guest.id === id)) continue;
    twin.node.remove();
    twin.label.remove();
    twins.delete(id);
  }
  for (const guest of occupants) {
    let twin = twins.get(guest.id);
    if (!twin) {
      const home = stations.find(x => ![...twins.values()].some(other => other.home === x));
      if (home === undefined) continue;
      const node = guestTemplate.content.firstElementChild.cloneNode(true);
      const label = node.querySelector('.guest-name');
      twin = { node, label, canvas: node.querySelector('canvas'), home, x: guest.x ?? home,
        y: guest.x == null ? floorY : aisleY,
        route: [], chair: null, travel: 0, last: performance.now(), rest: 0 };
      const letters = Array.from(guest.name);
      label.textContent = letters.length > 14 ? letters.slice(0, 13).join("") + "…" : guest.name;
      label.classList.toggle('company', Boolean(guest.role));
      label.title = guest.name;
      stage.append(node);
      tags.append(label);
      twins.set(guest.id, twin);
    }
    twin.targetX = guest.x;
    twin.speaking = guest.speaking;
    twin.avatar = guest.avatar;
    twin.head = guest.head;
    twin.node.classList.toggle('speaking', guest.speaking);
    twin.label.classList.toggle('speaking', guest.speaking);
    const chairX = tables[guest.table]?.[guest.side];
    if (twin.chair?.[0] !== chairX) {
      twin.chair = chairX === undefined ? null : [chairX, chairY];
      twin.facingAtTable = guest.side === 0 ? 1 : -1;
      if (!twin.leaving) {
        twin.leaving = !twin.chair || twin.y < aisleY;
        twin.crossing = true;
        crossAisle(twin);
      }
    }
  }
  const activeTables = new Set(cafe.guests.filter(guest => guest.table !== null).map(guest => guest.table)).size;
  const status = activeTables === 2 ? 'Two conversations underway'
    : activeTables === 1 ? 'One conversation underway'
    : cafe.guests.length ? 'Guests exploring the café' : cafe.companies?.length ? 'AI coffee chats available' : 'Waiting for guests';
  const count = cafe.guests.length + ' / ' + cafe.capacity + ' guests';
  if (activity.textContent !== status) activity.textContent = status;
  if (occupancy.textContent !== count) occupancy.textContent = count;
}

async function poll() {
  try {
    const response = await fetch('/api/cafe', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('Café state unavailable');
    updateScene(await response.json());
  } catch {
    activity.textContent = 'Reconnecting to the café';
    for (const { node, label } of twins.values()) {
      node.classList.remove('speaking');
      label.classList.remove('speaking');
    }
  } finally {
    setTimeout(poll, 1000);
  }
}
poll();
