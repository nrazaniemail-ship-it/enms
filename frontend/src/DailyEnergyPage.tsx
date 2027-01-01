import { useEffect, useState } from "react";
import { Alert, Button, Card, Col, Divider, Form, Input, InputNumber, Row, Select, Space, Table, Tabs, Tag, Typography, message } from "antd";
import { PageContainer } from "@ant-design/pro-components";
import { api } from "./api";

type Meter = { id:number; boundary_id:number; code:string; name:string; carrier:string; unit:string; active:boolean; schedules:Array<{id:number;shift_code:string;due_time:string;due_after_days:number;timezone:string;weekdays:number[];active:boolean}> };
type DataAlert = {id:number;meter_id:number;meter_code:string;meter_name:string;reading_date:string;shift_code:string;code:string;severity:string;status:string;due_at:string;created_at:string;note:string|null};
type Boundary = {id:number;code:string;name:string;carriers:string[]};
type Reading = {id:number;meter_id:number;reading_date:string;shift_code:string;value:string;unit:string;source:string;submitted_by:string;submitted_at:string};
const fa=(v:unknown)=>String(v??"").replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[+d]);

export function DailyEnergyPage(){
 const [meters,setMeters]=useState<Meter[]>([]),[boundaries,setBoundaries]=useState<Boundary[]>([]);
 const [alerts,setAlerts]=useState<DataAlert[]>([]),[readings,setReadings]=useState<Reading[]>([]);
 const [busy,setBusy]=useState(false);
 const [meterForm]=Form.useForm(),[scheduleForm]=Form.useForm(),[readingForm]=Form.useForm();
 const [apiMsg,holder]=message.useMessage();
 const load=async()=>{
  const [m,b,a,r]=await Promise.all([api("/v1/daily-energy/meters"),api("/v1/enpi/boundaries"),api("/v1/daily-energy/alerts"),api("/v1/daily-energy/readings")]);
  if(m.ok)setMeters(await m.json()); if(b.ok)setBoundaries(await b.json()); if(a.ok)setAlerts(await a.json()); if(r.ok)setReadings(await r.json());
 };
 useEffect(()=>{void load();},[]);
 const submit=async(path:string,method:string,values:unknown)=>{
  setBusy(true);try{const res=await api(path,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(values)});
   if(!res.ok){const body=await res.json().catch(()=>({}));throw new Error(typeof body.detail==="string"?body.detail:body.detail?.message??"ثبت اطلاعات ناموفق بود");}
   apiMsg.success("اطلاعات ثبت شد");await load();return true;
  }catch(e){apiMsg.error(e instanceof Error?e.message:"خطا");return false;}finally{setBusy(false);}
 };
 const evaluate=async()=>{setBusy(true);try{const res=await api("/v1/daily-energy/alerts/evaluate",{method:"POST"});if(!res.ok)throw new Error("اجرای ارزیابی هشدار ناموفق بود");const d=await res.json();apiMsg.success(`${fa(d.created)} هشدار جدید ایجاد شد`);await load();}catch(e){apiMsg.error(e instanceof Error?e.message:"خطا");}finally{setBusy(false);}};
 const ack=async(id:number,status:"acknowledged"|"resolved"|"dismissed")=>{await submit(`/v1/daily-energy/alerts/${id}`,"PATCH",{status});};
 return <PageContainer title="ثبت روزانه انرژی" subTitle="ثبت قرائت کنتورها، موعدهای هر شیفت و پیگیری هشدارهای داده">
  {holder}
  <Alert type="info" showIcon message="مبنای هشدار" description="هشدار فقدان داده بر اساس کنتور فعال و برنامه ثبت همان شیفت ساخته می‌شود. در حالت محلی، بررسی هشدارها با دکمه «اجرای بررسی موعدها» و هنگام حضور کاربر انجام می‌شود؛ اجرای پس‌زمینه بدون سرویس میزبان فعال نیست." style={{marginBottom:16}}/>
  <Row gutter={[12,12]}>
   <Col xs={24} sm={8}><Card size="small"><Typography.Text type="secondary">کنتورهای فعال</Typography.Text><Typography.Title level={3}>{fa(meters.filter(x=>x.active).length)}</Typography.Title></Card></Col>
   <Col xs={24} sm={8}><Card size="small"><Typography.Text type="secondary">هشدارهای باز</Typography.Text><Typography.Title level={3} type="danger">{fa(alerts.filter(x=>x.status==="open").length)}</Typography.Title></Card></Col>
   <Col xs={24} sm={8}><Card size="small"><Typography.Text type="secondary">قرائت‌های ثبت‌شده</Typography.Text><Typography.Title level={3}>{fa(readings.length)}</Typography.Title></Card></Col>
  </Row>
  <Tabs items={[
   {key:"meters",label:"کنتورها و موعد ثبت",children:<Space direction="vertical" style={{width:"100%"}} size={16}>
    <Card size="small" title="تعریف کنتور">
     <Form form={meterForm} layout="vertical" onFinish={async v=>{if(await submit("/v1/daily-energy/meters","POST",v))meterForm.resetFields();}}>
      <Row gutter={12}>
       <Col xs={24} md={6}><Form.Item name="boundary_id" label="سایت / مرز انرژی" rules={[{required:true}]}><Select options={boundaries.map(b=>({value:b.id,label:`${b.code} — ${b.name}`}))}/></Form.Item></Col>
       <Col xs={24} md={5}><Form.Item name="code" label="کد کنتور" rules={[{required:true}]}><Input/></Form.Item></Col>
       <Col xs={24} md={5}><Form.Item name="name" label="نام کنتور" rules={[{required:true}]}><Input/></Form.Item></Col>
       <Col xs={24} md={4}><Form.Item name="carrier" label="حامل انرژی" rules={[{required:true}]}><Select options={["electricity","natural_gas","diesel","coal","steam","compressed_air","oxygen","other"].map(v=>({value:v,label:v}))}/></Form.Item></Col>
       <Col xs={24} md={4}><Form.Item name="unit" label="واحد" rules={[{required:true}]}><Select options={["kWh","MWh","Nm3","m3","GJ","ton","kg"].map(v=>({value:v,label:v}))}/></Form.Item></Col>
       <Col xs={12} md={4}><Form.Item name="min_daily_value" label="حد پایین (اختیاری)"><InputNumber min={0} style={{width:"100%"}}/></Form.Item></Col>
       <Col xs={12} md={4}><Form.Item name="max_daily_value" label="حد بالای هشدار"><InputNumber min={0} style={{width:"100%"}}/></Form.Item></Col>
      </Row><Button type="primary" htmlType="submit" loading={busy}>ثبت کنتور</Button>
     </Form>
    </Card>
    <Card size="small" title="تنظیم موعد ثبت برای هر شیفت">
     <Form form={scheduleForm} layout="vertical" onFinish={v=>submit(`/v1/daily-energy/meters/${v.meter_id}/schedules/${v.shift_code}`,"PUT",{shift_code:v.shift_code,due_time:v.due_time,due_after_days:v.due_after_days,timezone:v.timezone,weekdays:v.weekdays})}>
      <Row gutter={12}>
       <Col xs={24} md={5}><Form.Item name="meter_id" label="کنتور" rules={[{required:true}]}><Select options={meters.map(m=>({value:m.id,label:`${m.code} — ${m.name}`}))}/></Form.Item></Col>
       <Col xs={12} md={4}><Form.Item name="shift_code" label="کد شیفت" initialValue="day" rules={[{required:true}]}><Select options={[{value:"day",label:"روزکار"},{value:"evening",label:"عصرکار"},{value:"night",label:"شب‌کار"},{value:"all_day",label:"کل روز"}]}/></Form.Item></Col>
       <Col xs={12} md={3}><Form.Item name="due_time" label="ساعت موعد" initialValue="10:00" rules={[{required:true}]}><Input placeholder="10:00"/></Form.Item></Col>
       <Col xs={12} md={3}><Form.Item name="due_after_days" label="روز پس از قرائت" initialValue={1}><InputNumber min={0} max={7} style={{width:"100%"}}/></Form.Item></Col>
       <Col xs={12} md={5}><Form.Item name="timezone" label="منطقه زمانی" initialValue="Asia/Tehran"><Select options={[{value:"Asia/Tehran",label:"تهران"},{value:"Asia/Baku",label:"باکو"},{value:"UTC",label:"UTC"}]}/></Form.Item></Col>
       <Col xs={24} md={4}><Form.Item name="weekdays" label="روزهای فعالیت" initialValue={[1,2,3,4,5,6,7]}><Select mode="multiple" options={["دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه","شنبه","یکشنبه"].map((v,i)=>({value:i+1,label:v}))}/></Form.Item></Col>
      </Row><Button type="primary" htmlType="submit" loading={busy}>ذخیره موعد</Button>
     </Form>
    </Card>
    <Table rowKey="id" dataSource={meters} pagination={false} scroll={{x:true}} columns={[
     {title:"کد",dataIndex:"code"},{title:"کنتور",dataIndex:"name"},{title:"حامل",dataIndex:"carrier"},{title:"واحد",dataIndex:"unit"},
     {title:"موعدها",render:(_,m)=>m.schedules.map(s=><Tag key={s.id}>{s.shift_code} · {s.due_time} · {s.timezone}</Tag>)}
    ]}/>
   </Space>},
   {key:"readings",label:"ثبت قرائت",children:<Card size="small" title="ثبت داده روزانه کنتور">
    <Form form={readingForm} layout="vertical" onFinish={async v=>{const ok=await submit("/v1/daily-energy/readings","POST",{...v,reading_date:v.reading_date,source:"manual"});if(ok)readingForm.resetFields();}}>
     <Row gutter={12}>
      <Col xs={24} md={6}><Form.Item name="meter_id" label="کنتور" rules={[{required:true}]}><Select options={meters.map(m=>({value:m.id,label:`${m.code} — ${m.name}`}))}/></Form.Item></Col>
      <Col xs={12} md={5}><Form.Item name="reading_date" label="تاریخ قرائت (میلادی)" rules={[{required:true}]}><Input placeholder="2027-01-01"/></Form.Item></Col>
      <Col xs={12} md={4}><Form.Item name="shift_code" label="شیفت" rules={[{required:true}]}><Select options={[{value:"day",label:"روزکار"},{value:"evening",label:"عصرکار"},{value:"night",label:"شب‌کار"},{value:"all_day",label:"کل روز"}]}/></Form.Item></Col>
      <Col xs={12} md={4}><Form.Item name="value" label="مقدار مصرف" rules={[{required:true}]}><InputNumber min={0} precision={4} style={{width:"100%"}}/></Form.Item></Col>
      <Col xs={12} md={3}><Form.Item name="unit" label="واحد" rules={[{required:true}]}><Select options={["kWh","MWh","Nm3","m3","GJ","ton","kg"].map(v=>({value:v,label:v}))}/></Form.Item></Col>
      <Col xs={24} md={2}><Form.Item name="note" label="توضیح"><Input/></Form.Item></Col>
     </Row><Button type="primary" htmlType="submit" loading={busy}>ثبت قرائت</Button>
    </Form>
    <Divider/>
    <Table rowKey="id" dataSource={readings} pagination={{pageSize:10}} scroll={{x:true}} columns={[
     {title:"تاریخ",dataIndex:"reading_date"},{title:"کنتور",render:(_,r)=>meters.find(m=>m.id===r.meter_id)?.name??r.meter_id},
     {title:"شیفت",dataIndex:"shift_code"},{title:"مقدار",render:(_,r)=>`${fa(r.value)} ${r.unit}`},{title:"ثبت‌کننده",dataIndex:"submitted_by"}
    ]}/>
   </Card>},
   {key:"alerts",label:"هشدارها",children:<Space direction="vertical" style={{width:"100%"}}>
    <Space wrap><Button type="primary" onClick={evaluate} loading={busy}>اجرای بررسی موعدها</Button><Button onClick={()=>void load()}>تازه‌سازی</Button></Space>
    <Alert type="warning" showIcon message="اجرای دستی یا زمان‌بندی بیرونی" description="این دکمه موعدهای ثبت را در داده‌های همین مرورگر بررسی می‌کند. برای بررسی پس‌زمینه و اعلان در زمان بسته بودن مرورگر، به سرویس میزبان نیاز است."/>
    <Table rowKey="id" dataSource={alerts} pagination={{pageSize:10}} scroll={{x:true}} columns={[
     {title:"تاریخ داده",dataIndex:"reading_date"},{title:"کنتور",dataIndex:"meter_name"},{title:"شیفت",dataIndex:"shift_code"},
     {title:"نوع",render:(_,a)=><Tag color="warning">{a.code==="DAILY_MISSING"?"ثبت‌نشدن داده":a.code}</Tag>},
     {title:"وضعیت",render:(_,a)=><Tag color={a.status==="open"?"red":a.status==="resolved"?"green":"blue"}>{a.status}</Tag>},
     {title:"موعد",dataIndex:"due_at"},{title:"اقدام",render:(_,a)=><Space><Button size="small" onClick={()=>ack(a.id,"acknowledged")} disabled={a.status!=="open"}>مشاهده شد</Button><Button size="small" onClick={()=>ack(a.id,"resolved")} disabled={a.status==="resolved"}>رفع</Button><Button size="small" danger onClick={()=>ack(a.id,"dismissed")} disabled={a.status==="dismissed"}>رد هشدار</Button></Space>}
    ]}/>
   </Space>}
  ]}/>
 </PageContainer>;
}
