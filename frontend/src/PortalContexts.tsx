import { createContext, useContext, type ReactNode } from "react";
import { PORTAL_REGISTRY, type PortalDefinition } from "./PortalRegistry";

interface PortalContextValue {
  portal: PortalDefinition;
  settingsKey: string;
  basePath: string;
}
const CenterPortalContext = createContext<PortalContextValue | null>(null);
const ClubPortalContext = createContext<PortalContextValue | null>(null);

export function CenterPortalProvider({ children }: { children: ReactNode }) {
  const portal = PORTAL_REGISTRY.center;
  return <CenterPortalContext.Provider value={{ portal, settingsKey: portal.settingsKey, basePath: portal.basePath }}>{children}</CenterPortalContext.Provider>;
}
export function ClubPortalProvider({ children }: { children: ReactNode }) {
  const portal = PORTAL_REGISTRY.club;
  return <ClubPortalContext.Provider value={{ portal, settingsKey: portal.settingsKey, basePath: portal.basePath }}>{children}</ClubPortalContext.Provider>;
}
export function useCenterPortal() {
  const value = useContext(CenterPortalContext);
  if (!value) throw new Error("useCenterPortal must be used inside CenterPortalProvider");
  return value;
}
export function useClubPortal() {
  const value = useContext(ClubPortalContext);
  if (!value) throw new Error("useClubPortal must be used inside ClubPortalProvider");
  return value;
}
