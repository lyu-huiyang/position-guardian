'use client';

import { ConnectButton } from '@rainbow-me/rainbowkit';

export function AppHeader() {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
        <div className="flex items-baseline gap-3">
          <span className="text-lg font-semibold tracking-tight">Position Guardian</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            DeFi 风险预警 · 一键链上避险
          </span>
        </div>
        <ConnectButton />
      </div>
    </header>
  );
}
