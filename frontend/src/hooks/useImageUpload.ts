import { useCallback, useEffect, useRef, useState } from 'react'

const SUPPORTED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

export interface UploadedImage {
  file: File
  previewUrl: string
  width: number
  height: number
}

interface ImageUploadState {
  image: UploadedImage | null
  error: string | null
  isLoading: boolean
  selectImage: (file: File) => Promise<void>
  removeImage: () => void
}

function readImageDimensions(
  previewUrl: string,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image()

    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight })
    }
    image.onerror = () => reject(new Error('Unable to read image dimensions'))
    image.src = previewUrl
  })
}

export function useImageUpload(): ImageUploadState {
  const [image, setImage] = useState<UploadedImage | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const activeUrlRef = useRef<string | null>(null)
  const requestIdRef = useRef(0)

  const removeImage = useCallback(() => {
    requestIdRef.current += 1
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current)
      activeUrlRef.current = null
    }
    setImage(null)
    setError(null)
    setIsLoading(false)
  }, [])

  const selectImage = useCallback(async (file: File) => {
    if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
      setError('Choose a JPG, JPEG, PNG, or WEBP image.')
      return
    }

    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    setError(null)
    setIsLoading(true)

    const previewUrl = URL.createObjectURL(file)

    try {
      const dimensions = await readImageDimensions(previewUrl)

      if (requestId !== requestIdRef.current) {
        URL.revokeObjectURL(previewUrl)
        return
      }

      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current)
      }

      activeUrlRef.current = previewUrl
      setImage({ file, previewUrl, ...dimensions })
    } catch {
      URL.revokeObjectURL(previewUrl)
      if (requestId === requestIdRef.current) {
        setError('This image could not be opened. Try another file.')
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    return () => {
      requestIdRef.current += 1
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current)
      }
    }
  }, [])

  return { image, error, isLoading, selectImage, removeImage }
}
