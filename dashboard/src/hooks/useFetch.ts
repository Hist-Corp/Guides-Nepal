import { useCallback, useEffect, useRef, useState } from "react"
import axios from "axios"

function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail: unknown = error.response?.data?.detail
    if (typeof detail === "string") return detail
    if (!error.response) {
      return "Network error. Check your connection and try again."
    }
    return `Request failed (${error.response.status})`
  }
  if (error instanceof Error && error.message) return error.message
  return "Failed to load data"
}

export default function useFetch<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  // Keep the latest loader without making it an effect dependency, so an
  // inline function from the caller cannot trigger an endless refetch loop.
  const fnRef = useRef(fn)

  useEffect(() => {
    fnRef.current = fn
  }, [fn])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    fnRef
      .current()
      .then((d) => {
        if (active) setData(d)
      })
      .catch((e) => {
        if (active) setError(errorMessage(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [tick])

  const reload = useCallback(() => setTick((n) => n + 1), [])

  return { data, loading, error, reload }
}
