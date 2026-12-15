/* eslint-disable react-hooks/set-state-in-effect */
"use client"

import { useEffect, useState } from "react"

export function useTypewriter(text: string, speedMs = 16) {
  const [value, setValue] = useState(text)
  useEffect(() => {
    if (!text) {
      setValue("")
      return
    }
    if (speedMs <= 0) {
      setValue(text)
      return
    }
    setValue("")
    let i = 0
    const id = setInterval(() => {
      i++
      setValue(text.slice(0, i))
      if (i >= text.length) clearInterval(id)
    }, speedMs)
    return () => clearInterval(id)
  }, [text, speedMs])
  return value
}
