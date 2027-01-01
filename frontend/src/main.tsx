import { unstableSetRender, ConfigProvider } from "antd";
import { Refine } from "@refinedev/core";
import routerProvider from "@refinedev/react-router";
import { QueryClient } from "@tanstack/react-query";
import { createRoot, type Root } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import faIR from "antd/locale/fa_IR";
import { authProvider } from "./auth";
import dataProvider from "./dataProvider";
import { resources } from "./resources";
import { LandingPage } from "./LandingPage";
import { ResetPasswordPage } from "./ResetPasswordPage";
import { PortalAuthGate } from "./PortalAuthGate";
import { CenterPortalProvider, ClubPortalProvider } from "./PortalContexts";
import { CenterEnergyShell, EnergyClubShell } from "./PortalShells";
import "./portal-landing.css";

// Bridge Ant Design 5 static APIs to React 19's createRoot renderer.
type ManagedContainer = Element & { __nemoReactRoot?: Root };
unstableSetRender((node, container) => {
  const managed = container as ManagedContainer;
  const root = managed.__nemoReactRoot ?? createRoot(container);
  managed.__nemoReactRoot = root;
  root.render(node);
  return async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    root.unmount();
    delete managed.__nemoReactRoot;
  };
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, gcTime: 5 * 60_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: 0 },
  },
});

function CenterPortalRoot() {
  return <PortalAuthGate portal="center"><CenterPortalProvider><CenterEnergyShell /></CenterPortalProvider></PortalAuthGate>;
}
function ClubPortalRoot() {
  return <PortalAuthGate portal="club"><ClubPortalProvider><EnergyClubShell /></ClubPortalProvider></PortalAuthGate>;
}

createRoot(document.getElementById("root")!).render(
  <BrowserRouter basename={import.meta.env.BASE_URL}>
    <ConfigProvider direction="rtl" locale={faIR}
      theme={{ token: { colorPrimary: "#2f4a63", borderRadius: 4, fontFamily: "Vazirmatn, Tahoma, sans-serif" } }}>
      <Refine
        routerProvider={routerProvider}
        authProvider={authProvider}
        dataProvider={dataProvider}
        resources={resources}
        options={{ reactQuery: { clientConfig: queryClient } }}
      >
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/center/*" element={<CenterPortalRoot />} />
          <Route path="/provider/*" element={<CenterPortalRoot />} />
          <Route path="/club/*" element={<ClubPortalRoot />} />
          <Route path="/org/*" element={<ClubPortalRoot />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Refine>
    </ConfigProvider>
  </BrowserRouter>,
);
