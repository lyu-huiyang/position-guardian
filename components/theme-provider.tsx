"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"

// Dark-locked: the app hard-codes RainbowKit's darkTheme() (see providers.tsx)
// to avoid a hydration/theme mismatch, so there is intentionally no theme
// toggle (a stray keypress must not flip to light and desync RainbowKit).
function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  )
}

export { ThemeProvider }
