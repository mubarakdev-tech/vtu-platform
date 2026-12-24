
import { vtpassProvider } from "./vtpass/vtpass.provider";
import { bigisubProvider } from "./bigisub/bigisub.provider";
import { vtuagentProvider } from "./vtuagent/vtuagent.provider";
import type { VTUProvider } from "./provider.interface";

export type ProviderName = "vtpass" | "bigisub" | "vtuagent";

const providers: Record<ProviderName, VTUProvider> = {
  vtpass: vtpassProvider,
  bigisub: bigisubProvider,
  vtuagent: vtuagentProvider,
};

export const getProvider = (name?: string): VTUProvider | undefined => {
  const provider = (name || "vtpass").trim().toLowerCase();

  if (!Object.prototype.hasOwnProperty.call(providers, provider)) {
    return undefined;
  }

  return providers[provider as ProviderName];
};
