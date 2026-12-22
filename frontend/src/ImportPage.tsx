import { InboxOutlined } from "@ant-design/icons";
import { PageContainer, ProCard, ProTable, StatisticCard } from "@ant-design/pro-components";
import { Alert, Button, Upload } from "antd";
import { useState } from "react";
import { type ImportResult, type Issue, validateDaily } from "./api";

const jalali = (iso: string) =>
  new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "UTC" }).format(new Date(iso));

export function ImportPage() {
  const [result, setResult] = useState<ImportResult>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const check = async (file: File) => {
    setBusy(true); setError(undefined); setResult(undefined);
    try { setResult(await validateDaily(file)); }
    catch (e) { setError(`فایل بررسی نشد. اتصال به سرور و قالب فایل را کنترل کنید. (${(e as Error).message})`); }
    finally { setBusy(false); }
  };

  return (
    <PageContainer title="ورود دادهٔ روزانه"
      extra={<Button href="/v1/enpi/templates/daily">دریافت قالب اکسل</Button>}>
      <ProCard direction="column" gutter={[0, 16]} ghost>
        <Upload.Dragger accept=".xlsx" showUploadList={false} disabled={busy}
          beforeUpload={(f) => { void check(f); return false; }}>
          <p><InboxOutlined style={{ fontSize: 36 }} /></p>
          <p>{busy ? "در حال بررسی…" : "فایل تکمیل‌شده را اینجا رها کنید"}</p>
          <p>فقط بررسی می‌شود و چیزی ذخیره نمی‌شود.</p>
        </Upload.Dragger>
        {error && <Alert type="error" showIcon message={error} />}
        {result && (
          <>
            <StatisticCard.Group>
              <StatisticCard statistic={{ title: "ردیف معتبر", value: result.rows.toLocaleString("fa-IR") }} />
              <StatisticCard statistic={{ title: "ایراد", value: result.issues.length.toLocaleString("fa-IR") }} />
              <StatisticCard statistic={{ title: "دوره", value: result.period ? result.period.map(jalali).join(" تا ") : "—" }} />
            </StatisticCard.Group>
            <ProTable<Issue> search={false} options={false} dataSource={result.issues}
              rowKey={(i) => `${i.row}-${i.column}-${i.code}`} scroll={{ x: true }}
              columns={[
                { title: "ردیف", dataIndex: "row" }, { title: "ستون", dataIndex: "column" },
                { title: "کد", dataIndex: "code" }, { title: "شرح", dataIndex: "message" },
              ]} />
          </>
        )}
      </ProCard>
    </PageContainer>
  );
}
