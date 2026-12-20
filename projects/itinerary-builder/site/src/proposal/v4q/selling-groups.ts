import type { Service } from "../model";

export interface PackageLineDisplay {
  title: string;
  when: string;
  detail: string;
  coveredIds?: string[];
}

declare module "../model" {
  interface Service {
    /** Reviewed selling presentation for multi-service packages, separate from the service itself. */
    sellingPackage?: {
      sourceTitle: string;
      display?: Record<string, PackageLineDisplay>;
      coveredBy?: string;
    };
  }
}

export function sellingGroup(service: Service | undefined, optionId: string) {
  const group = service?.sellingPackage;
  if (service && group?.sourceTitle === service.title) {
    return { coveredBy: group.coveredBy, display: group.display?.[optionId] };
  }
}
