// 사진을 줄여서 dataURL(JPEG)로 바꿔요. Storage 없이 데이터베이스에 바로 저장해요.
async function load(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    return img;
  }
}
function encode(c, maxBytes) {
  let q = 0.82, url = c.toDataURL('image/jpeg', q);
  while (url.length * 0.75 > maxBytes && q > 0.35) { q -= 0.1; url = c.toDataURL('image/jpeg', q); }
  return url;
}
// 깃발: 가운데 3:2를 잘라 300×200
export async function makeFlag(file) {
  const bmp = await load(file);
  const W = 300, H = 200, r = W / H;
  let sw = bmp.width, sh = bmp.height, sx = 0, sy = 0;
  if (sw / sh > r) { sw = Math.round(sh * r); sx = Math.round((bmp.width - sw) / 2); }
  else { sh = Math.round(sw / r); sy = Math.round((bmp.height - sh) / 2); }
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  c.getContext('2d').drawImage(bmp, sx, sy, sw, sh, 0, 0, W, H);
  return encode(c, 40000);
}
// 문제 이미지: 긴 변 800px
export async function makeQuestionImage(file) {
  const bmp = await load(file);
  const k = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return encode(c, 160000);
}
