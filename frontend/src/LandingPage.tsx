import { Button, Card, Flex } from "antd";
import { useNavigate } from "react-router";

export function LandingPage() {
  const navigate = useNavigate();
  return (
    <main className="nemo-portal-landing">
      <div className="nemo-portal-landing__overlay" />
      <section className="nemo-portal-landing__content">
        <img src={`${import.meta.env.BASE_URL}nemo-logo.png`} alt="نمو" className="nemo-portal-landing__logo" />
        <p className="nemo-portal-landing__eyebrow">SMART ENERGY MANAGEMENT</p>
        <h1>نمو | مدیریت انرژی</h1>
        <p className="nemo-portal-landing__intro">یکپارچه‌سازی داده، استاندارد و عملکرد انرژی در زنجیره تأمین فولاد</p>
        <Flex gap={20} justify="center" wrap="wrap">
          <Card className="nemo-portal-card nemo-portal-card--center">
            <h2>مرکز انرژی</h2>
            <p>ارزیابی استانداردهای انرژی و بررسی اظهارنامه و مستندات سازمان تحت ارزیابی</p>
            <Button type="primary" size="large" block onClick={() => navigate("/center")}>ورود به مرکز انرژی</Button>
          </Card>
          <Card className="nemo-portal-card nemo-portal-card--club">
            <h2>باشگاه انرژی</h2>
            <p>محیط پیاده‌سازی و مدیریت استانداردهای انرژی در سازمان</p>
            <Button type="primary" size="large" block onClick={() => navigate("/club")}>ورود به باشگاه انرژی</Button>
          </Card>
        </Flex>
      </section>
    </main>
  );
}
