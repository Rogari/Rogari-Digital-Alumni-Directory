// 사진은 올리기 전에 휴대폰(브라우저) 안에서 줄입니다.
// 프로필 512px 정사각, 활동 사진 긴 변 1600px, 미리보기 가로 400px.

async function load(file: File): Promise<ImageBitmap> {
  if (!file.type.startsWith('image/')) throw new Error('사진 파일만 올릴 수 있어요')
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('이 사진 형식은 열 수 없어요. JPG나 PNG로 올려 주세요')
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('사진 변환에 실패했어요'))), 'image/jpeg', quality),
  )
}

function draw(img: ImageBitmap, w: number, h: number, sx = 0, sy = 0, sw = img.width, sh = img.height) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h)
  return c
}

/** 가운데를 정사각형으로 잘라 512px로 줄입니다 (약 100KB). */
export async function resizeProfile(file: File): Promise<Blob> {
  const img = await load(file)
  const side = Math.min(img.width, img.height)
  const size = Math.min(512, side)
  return toBlob(draw(img, size, size, (img.width - side) / 2, (img.height - side) / 2, side, side), 0.82)
}

function fit(img: ImageBitmap, longEdge: number) {
  const scale = Math.min(1, longEdge / Math.max(img.width, img.height))
  return [Math.round(img.width * scale), Math.round(img.height * scale)] as const
}

/** 활동 사진 원본(약 300KB)과 미리보기(약 30KB)를 만듭니다. */
export async function resizePostPhoto(file: File): Promise<{ full: Blob; thumb: Blob }> {
  const img = await load(file)
  const [fw, fh] = fit(img, 1600)
  const full = await toBlob(draw(img, fw, fh), 0.8)
  const tScale = Math.min(1, 400 / img.width)
  const thumb = await toBlob(draw(img, Math.round(img.width * tScale), Math.round(img.height * tScale)), 0.75)
  return { full, thumb }
}

export function newFileName() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
}
