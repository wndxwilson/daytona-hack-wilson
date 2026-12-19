(() => {
  const outfits = [
    { skin: '#e6a173', shade: '#b16754', hair: '#3c2533', light: '#664250', jacket: '#418a81', trim: '#7db6a0', style: 'crop' },
    { skin: '#9a593f', shade: '#683d38', hair: '#301c2c', light: '#614151', jacket: '#b36c4c', trim: '#efad71', style: 'curls' },
    { skin: '#efb188', shade: '#bc7662', hair: '#693951', light: '#a35864', jacket: '#676a9a', trim: '#a196ca', style: 'bob' },
    { skin: '#c48361', shade: '#925647', hair: '#302638', light: '#53415a', jacket: '#c29752', trim: '#f0ce76', style: 'beanie' },
  ];

  const portraits = new WeakMap();

  function paintAvatar(canvas, { index, facing, stride, image }) {
    const { skin, shade, hair, light, jacket, trim, style } = outfits[index] ?? outfits[0];
    canvas.width = 32;
    canvas.height = stride === null ? 40 : 48;
    const ctx = canvas.getContext('2d');
    const ink = '#2b1b29';
    const fill = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };

    if (stride !== null) {
      for (const side of [-1, 1]) {
        const offset = side * stride;
        const x = 13 + side * 5 + offset;
        const lift = offset < 0 ? 2 : 0;
        fill(x, 37, 6, 10 - lift, ink);
        fill(x + 1, 38, 4, 5 - lift, '#514054');
        fill(x + Math.min(0, facing * 2), 44 - lift, 8, 3, ink);
        fill(x + facing, 45 - lift, 6, 1, trim);
      }
      ctx.translate(0, stride ? -1 : 0);
    }
    fill(5, 22, 22, 14, ink);
    fill(3, 26, 26, 9, ink);
    fill(6, 35, 20, 4, ink);
    fill(7, 25, 18, 12, jacket);
    fill(4, 28, 5, 6, jacket);
    fill(24, 28, 4, 6, jacket);
    fill(8, 26, 3, 6, trim);
    fill(21, 26, 3, 6, trim);
    fill(7, 36, 18, 1, hair);
    fill(14, 26, 4, 10, '#f4deba');
    fill(13, 24, 6, 3, shade);
    fill(15, 25, 3, 2, skin);
    fill(11, 31, 2, 1, trim);
    fill(20, 31, 2, 1, trim);
    fill(4, 33, 4, 2, skin);
    fill(24, 33, 4, 2, skin);

    if (style === 'bob' || style === 'curls') {
      // Keep the silhouette and collar visible even with a custom portrait.
      fill(6, 13, 20, 13, ink);
      fill(7, 14, 18, 11, hair);
      fill(8, 24, 3, 4, hair);
      fill(21, 24, 3, 4, hair);
      fill(12, 26, 8, 2, trim);
      fill(14, 28, 4, 2, trim);
      fill(15, 29, 2, 2, '#ffda88');
      fill(13, 31, 6, 5, jacket);
      fill(7, 34, 18, 2, trim);
      if (style === 'curls') {
        fill(10, 0, 12, 6, ink);
        fill(11, 1, 10, 4, hair);
        fill(12, 1, 4, 2, light);
      }
    }
    if (image?.complete && image.naturalWidth && image.naturalWidth === image.naturalHeight) {
      fill(10, 2, 12, 22, ink);
      fill(8, 4, 16, 18, ink);
      fill(6, 7, 20, 12, ink);
      ctx.beginPath();
      ctx.rect(11, 3, 10, 20);
      ctx.rect(9, 5, 14, 16);
      ctx.rect(7, 8, 18, 10);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      if (facing < 0) {
        ctx.translate(32, 0);
        ctx.scale(-1, 1);
      }
      const scale = image.naturalWidth / 48;
      ctx.drawImage(image, 5 * scale, 0, 38 * scale, 35 * scale, 5, 2, 22, 22);
      return;
    }

    fill(8, 4, 16, 19, ink);
    fill(10, 2, 12, 22, ink);
    fill(6, 8, 20, 11, ink);
    fill(9, 8, 14, 12, skin);
    fill(11, 19, 10, 4, skin);
    fill(12, 22, 8, 1, shade);
    fill(8, 14, 2, 4, shade);
    fill(22, 14, 2, 4, shade);
    fill(9, 18, 3, 1, shade);
    fill(20, 18, 3, 1, shade);
    ctx.translate(facing * 2, 0);
    fill(12, 14, 2, 2, ink);
    fill(19, 14, 2, 2, ink);
    fill(15, 17, 2, 1, shade);
    fill(15, 20, 3, 1, '#8a4d53');

    ctx.translate(-facing * 2, 0);
    if (style === 'crop') {
      fill(10, 4, 13, 5, hair);
      fill(8, 7, 7, 4, hair);
      fill(8, 9, 3, 5, hair);
      fill(22, 8, 3, 5, hair);
      fill(12, 5, 8, 2, light);
      fill(17, 8, 5, 2, hair);
    } else if (style === 'curls') {
      fill(9, 4, 15, 6, hair);
      fill(7, 7, 4, 7, hair);
      fill(22, 8, 3, 6, hair);
      fill(9, 5, 3, 3, light);
      fill(13, 3, 3, 4, light);
      fill(18, 5, 4, 3, light);
      fill(21, 9, 2, 3, light);
      fill(9, 18, 2, 2, '#f6c46a');
    } else if (style === 'bob') {
      fill(9, 4, 15, 6, hair);
      fill(7, 8, 4, 15, hair);
      fill(21, 8, 4, 15, hair);
      fill(11, 8, 5, 4, hair);
      fill(11, 5, 10, 2, light);
      fill(8, 12, 2, 8, light);
      fill(23, 12, 1, 7, light);
      fill(10, 11, 3, 1, '#f3c77a');
    } else {
      fill(9, 5, 14, 7, '#985455');
      fill(11, 3, 10, 5, '#bb6e63');
      fill(8, 9, 16, 3, '#d08771');
      fill(10, 9, 1, 2, '#f4a77f');
      fill(14, 9, 1, 2, '#f4a77f');
      fill(18, 9, 1, 2, '#f4a77f');
      fill(22, 9, 1, 2, '#f4a77f');
      fill(9, 12, 2, 2, hair);
      fill(22, 12, 2, 2, hair);
      fill(11, 13, 4, 1, light);
      fill(18, 13, 4, 1, light);
    }
  }

  window.drawAvatar = (canvas, index, facing = 0, stride = null, head = null) => {
    const previous = portraits.get(canvas);
    if (previous?.head === head && previous.index === index && previous.facing === facing && previous.stride === stride) return;
    const state = { index, facing, stride, head, image: previous?.head === head ? previous.image : null };
    portraits.set(canvas, state);
    if (!state.image && typeof head === 'string' && head.startsWith('data:image/png;base64,')) {
      const image = new Image();
      state.image = image;
      image.onload = () => {
        const current = portraits.get(canvas);
        if (current?.image === image) paintAvatar(canvas, current);
        image.onload = null;
      };
      image.src = head;
    }
    paintAvatar(canvas, state);
  };
})();
