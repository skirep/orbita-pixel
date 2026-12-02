'use strict';

const BrunaBaked = (() => {
  // Keep the three most recently seen directions; don't fetch unseen angles on mobile.
  const clips = Object.keys(brunaBakedFrames);
  const loaded = new Map();
  let activeDirection = null;

  function setView(direction) {
    if (activeDirection === direction) return;
    activeDirection = direction;
    for (const clip of clips) {
      const file = brunaBakedFrames[clip][direction].file;
      let image = loaded.get(file);
      if (image) {
        loaded.delete(file);
      } else {
        image = new Image();
        image.decoding = 'async';
        image.src = './characters/bruna-baked/' + file + '?v=1';
      }
      loaded.set(file, image);
    }
    while (loaded.size > 3*clips.length) {
      const [oldFile, oldImage] = loaded.entries().next().value;
      if (!oldImage.complete) oldImage.removeAttribute('src');
      loaded.delete(oldFile);
    }
  }

  function draw(ctx, clip, frame, direction, x, y, scale) {
    const sheet = brunaBakedFrames[clip]?.[direction];
    const rect = sheet?.frames[frame];
    const image = sheet && loaded.get(sheet.file);
    if (!rect || !image?.complete || !image.naturalWidth) return false;
    const [sx,sy,w,h,left,top] = rect;
    const dx = Math.round(x+left*scale), dy = Math.round(y+top*scale);
    const dw = Math.round(x+(left+w)*scale)-dx, dh = Math.round(y+(top+h)*scale)-dy;
    if (dw > 0 && dh > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image,sx,sy,w,h,dx,dy,dw,dh);
    }
    return true;
  }

  return {setView, draw, hasClip: clip => Object.hasOwn(brunaBakedFrames, clip)};
})();
