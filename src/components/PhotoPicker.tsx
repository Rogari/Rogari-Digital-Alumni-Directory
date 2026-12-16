import { useEffect, useState } from 'react'

/** 글에 붙일 사진 고르기 (최대 개수 제한, 미리보기) */
export function PhotoPicker({ files, onChange, max }: { files: File[]; onChange: (f: File[]) => void; max: number }) {
  const [previews, setPreviews] = useState<string[]>([])
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f))
    setPreviews(urls)
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [files])
  return (
    <div className="flex flex-wrap gap-2">
      {previews.map((u, i) => (
        <div key={u} className="relative">
          <img src={u} alt="" className="w-20 h-20 rounded-[12px] object-cover" />
          <button type="button" aria-label="사진 빼기" onClick={() => onChange(files.filter((_, j) => j !== i))}
            className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-ink text-cream text-sm cursor-pointer">×</button>
        </div>
      ))}
      {files.length < max && (
        <label className="w-20 h-20 rounded-[12px] border border-dashed border-line-strong flex items-center justify-center text-muted text-sm cursor-pointer hover:bg-sand">
          <input type="file" accept="image/*" multiple className="hidden"
            onChange={(e) => onChange([...files, ...Array.from(e.target.files ?? [])].slice(0, max))} />
          + 사진
        </label>
      )}
    </div>
  )
}
