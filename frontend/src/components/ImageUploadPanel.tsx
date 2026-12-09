import {
  FileImage,
  ImagePlus,
  LoaderCircle,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react'
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import type { UploadedImage } from '../hooks/useImageUpload'

interface ImageUploadPanelProps {
  image: UploadedImage | null
  error: string | null
  isLoading: boolean
  onSelect: (file: File) => Promise<void>
  onRemove: () => void
  minHeightClass?: string
  compact?: boolean
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function ImageUploadPanel({
  image,
  error,
  isLoading,
  onSelect,
  onRemove,
  minHeightClass = 'min-h-[480px]',
  compact = false,
}: ImageUploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)

  const chooseFile = () => inputRef.current?.click()

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    if (file) void onSelect(file)
    event.currentTarget.value = ''
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) void onSelect(file)
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        className="sr-only"
        onChange={handleChange}
      />

      {image ? (
        <div
          className={`group relative flex ${compact ? 'min-h-24' : minHeightClass} overflow-hidden rounded-2xl border border-line bg-[#0b0c0e]`}
        >
          {!compact && <img
            src={image.previewUrl}
            alt={`Preview of ${image.file.name}`}
            className="h-full max-h-[680px] w-full object-contain"
          />}

          <div className="absolute right-3 top-3 flex gap-2 opacity-100 transition"
            style={compact ? { opacity: 1 } : undefined}>
            <button
              type="button"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/15 bg-black/65 px-3 text-xs font-medium text-white backdrop-blur transition hover:bg-black/85"
              onClick={chooseFile}
            >
              <RefreshCw size={14} />
              Replace
            </button>
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/65 text-white backdrop-blur transition hover:border-rose-400/50 hover:bg-rose-950/80"
              aria-label="Remove image"
              onClick={onRemove}
            >
              <Trash2 size={15} />
            </button>
          </div>

          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 border-t border-white/10 bg-black/70 px-4 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-2.5">
              <FileImage size={15} className="shrink-0 text-accent-hover" />
              <span className="truncate text-xs font-medium text-white">
                {image.file.name}
              </span>
            </div>
            <span className="text-[11px] text-[#b7b8bd]">
              {image.width} × {image.height} · {formatFileSize(image.file.size)}
            </span>
          </div>
        </div>
      ) : (
        <div
          className={`flex ${minHeightClass} flex-col items-center justify-center rounded-2xl border border-dashed px-6 text-center transition duration-200 ${
            isDragging
              ? 'border-accent bg-accent-soft/60'
              : 'border-[#3a3c43] bg-[#151619] hover:border-[#4a4c55]'
          }`}
          onDragEnter={(event) => {
            event.preventDefault()
            setIsDragging(true)
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          {isLoading ? (
            <LoaderCircle className="animate-spin text-accent-hover" size={30} />
          ) : (
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-panel text-accent-hover">
              <ImagePlus size={25} strokeWidth={1.6} />
            </span>
          )}
          <h3 className="mt-5 text-base font-semibold text-[#ededee]">
            {isLoading ? 'Preparing preview…' : 'Drop a photo into the workspace'}
          </h3>
          <p className="mt-2 text-sm text-muted">
            JPG, JPEG, PNG, or WEBP · processed locally for preview
          </p>
          <button
            type="button"
            className="pm-button-secondary mt-6"
            disabled={isLoading}
            onClick={chooseFile}
          >
            <Upload size={16} />
            Choose Photo
          </button>
        </div>
      )}

      {error && (
        <p className="mt-3 text-sm text-rose-300" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
