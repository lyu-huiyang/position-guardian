import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export function WalletEmptyState() {
  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>连接钱包</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-muted-foreground">
        <p>连接钱包以查看你的 DeFi 仓位与风险敞口。</p>
        <p>
          请确保钱包已添加并切换到 Tenderly 网络（chain id <span className="font-mono">7357</span>）。
        </p>
      </CardContent>
    </Card>
  );
}
