import { useRef } from "react";
import { Alert, Button, Card, Space, Typography, message } from "antd";
import { exportLocalBackup, importLocalBackup } from "./localFirst";

export function LocalBackupPanel({ portal }: { portal: "center" | "club" }) {
  const input = useRef<HTMLInputElement>(null);
  const download = () => {
    const payload = exportLocalBackup(portal);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `nemo-${portal}-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    message.success("نسخه پشتیبان این پورتال دریافت شد.");
  };
  const restore = async (file?: File) => {
    if (!file) return;
    try {
      const payload: unknown = JSON.parse(await file.text());
      importLocalBackup(portal, payload);
      message.success("بازیابی اطلاعات انجام شد؛ صفحه را تازه‌سازی کنید.");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "بازیابی پشتیبان ناموفق بود.");
    } finally {
      if (input.current) input.current.value = "";
    }
  };
  return <Card size="small" title="پشتیبان محلی داده‌ها">
    <Space direction="vertical" style={{ width: "100%" }}>
      <Alert type="warning" showIcon message="داده‌ها فقط در همین مرورگر و دستگاه ذخیره می‌شوند."
        description="نسخه پشتیبان هر پورتال مستقل است. فایل مرکز انرژی را نمی‌توان در باشگاه انرژی بازیابی کرد و بالعکس. فایل پشتیبان را در محل امن نگهداری کنید." />
      <Typography.Text type="secondary">محیط فعلی: {portal === "center" ? "مرکز انرژی" : "باشگاه انرژی"}</Typography.Text>
      <Space wrap>
        <Button type="primary" onClick={download}>دریافت نسخه پشتیبان</Button>
        <Button onClick={() => input.current?.click()}>بازیابی از فایل</Button>
        <input ref={input} hidden type="file" accept="application/json,.json" onChange={e => void restore(e.target.files?.[0])} />
      </Space>
    </Space>
  </Card>;
}
