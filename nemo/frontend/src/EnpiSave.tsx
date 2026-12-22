import { ModalForm, ProFormSelect, ProFormText } from "@ant-design/pro-components";
import { Alert, Button, Select, Space, message } from "antd";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { api } from "./api";

type Def = { id: number; code: string; name: string };
type Props = { file: File; target: string; drivers: string[]; accepted: boolean };
const CARRIERS = { electricity: "برق", gas: "گاز", water: "آب", oxygen: "اکسیژن", compressed_air: "هوای فشرده" };

const post = (path: string, fields: Record<string, string>, extra?: (b: FormData) => void) => {
  const body = new FormData();
  Object.entries(fields).forEach(([k, v]) => body.append(k, v));
  extra?.(body);
  return api(path, { method: "POST", body });
};

export function EnpiSave({ file, target, drivers, accepted }: Props) {
  const [defs, setDefs] = useState<Def[]>([]);
  const [enpi, setEnpi] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ version: number; status: string }>();
  const load = () => api("/v1/enpi/definitions").then((r) => (r.ok ? r.json() : [])).then(setDefs);
  useEffect(() => { void load(); }, []);

  const save = async () => {
    if (!enpi) return;
    setBusy(true);
    const res = await post("/v1/enpi/baselines", { enpi_id: String(enpi), target, drivers: drivers.join(","), granularity: "daily" },
      (b) => b.append("file", file));
    setBusy(false);
    if (res.status === 403) message.error("نقش شما اجازهٔ ذخیرهٔ خط مبنا را ندارد");
    else if (!res.ok) message.error("ذخیره نشد");
    else setSaved(await res.json());
  };

  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      <Space wrap>
        <Select placeholder="شاخص عملکرد انرژی (EnPI)" style={{ minWidth: 260 }} value={enpi} onChange={setEnpi}
          options={defs.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }))} />
        <ModalForm<{ code: string; name: string; carriers: string[]; expression_type: string; unit: string }>
          title="EnPI جدید" trigger={<Button>EnPI جدید</Button>} modalProps={{ destroyOnClose: true }}
          initialValues={{ expression_type: "statistical_model" }}
          onFinish={async (v) => {
            const b = await post("/v1/enpi/boundaries", { code: v.code, name: v.name, carriers: v.carriers.join(",") });
            if (b.status === 409) { message.error("این کد قبلاً استفاده شده"); return false; }
            if (!b.ok) { message.error("ساخته نشد"); return false; }
            const d = await post("/v1/enpi/definitions", { code: v.code, name: v.name, unit: v.unit ?? "",
              expression_type: v.expression_type, boundary_id: String((await b.json()).id) });
            if (!d.ok) { message.error(d.status === 409 ? "این کد قبلاً استفاده شده" : "ساخته نشد"); return false; }
            await load(); setEnpi((await d.json()).id); return true;
          }}>
          <ProFormText name="code" label="کد" fieldProps={{ dir: "ltr" }} rules={[{ required: true }]} />
          <ProFormText name="name" label="نام (مثلاً گاز کوره نورد)" rules={[{ required: true }]} />
          <ProFormSelect name="carriers" label="حامل‌های انرژی در مرز" mode="multiple" rules={[{ required: true }]}
            options={Object.entries(CARRIERS).map(([value, label]) => ({ value, label }))} />
          <ProFormSelect name="expression_type" label="نوع" rules={[{ required: true }]}
            options={[{ value: "statistical_model", label: "مدل آماری" }, { value: "ratio", label: "نسبت (مثل kWh/t)" }]} />
          <ProFormText name="unit" label="واحد" fieldProps={{ dir: "ltr" }} />
        </ModalForm>
        <Button type="primary" disabled={!enpi} loading={busy} onClick={save}>ذخیره به‌عنوان نسخهٔ جدید</Button>
      </Space>
      {!accepted && <Alert type="info" showIcon message="مدل ردشده هم ذخیره می‌شود تا سابقه بماند، ولی قابل تأیید نیست." />}
      {saved && <Alert type="success" showIcon message={`نسخهٔ ${saved.version.toLocaleString("fa-IR")} ذخیره شد`}
        description={<Link to="/org/baselines">مشاهده و تأیید در «نسخه‌های خط مبنا»</Link>} />}
    </Space>
  );
}
