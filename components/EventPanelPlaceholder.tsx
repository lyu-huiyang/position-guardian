import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export function EventPanelPlaceholder() {
  return (
    <Card className="lg:sticky lg:top-20">
      <CardHeader>
        <CardTitle className="text-base">风险事件</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        <p>AI Agent 已针对每个预定义风险事件，为该钱包预生成避险策略矩阵。</p>
        <p>事件触发面板即将上线 —— 一键模拟风险事件，即时呈现个性化简报与三套从稳健到激进的避险策略。</p>
      </CardContent>
    </Card>
  );
}
