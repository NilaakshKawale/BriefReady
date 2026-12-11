export type ProviderChoice = "auto" | "gemini" | "adaption" | "demo";

export interface ConfirmedItem {
  category: string;
  detail: string;
  source_quote: string;
}

export interface UnclearItem {
  phrase: string;
  reason: string;
  suggested_clarification: string;
}

export interface MissingItem {
  field: string;
  impact: string;
}

export interface PrioritizedQuestion {
  priority: number;
  question: string;
  maps_to: string;
}

export interface EditableBrief {
  project_summary: string;
  confirmed_scope: string[];
  deliverables: string[];
  timeline: string;
  budget: string;
  content_and_responsibilities: string;
  assumptions: string[];
}

export interface BriefAnalysis {
  confirmed: ConfirmedItem[];
  unclear: UnclearItem[];
  missing: MissingItem[];
  brief: EditableBrief;
  questions: PrioritizedQuestion[];
}

export interface AnalyzeResponse {
  provider_used: string;
  analysis: BriefAnalysis;
}

export interface HealthStatus {
  status: string;
  providers: {
    gemini: boolean;
    adaption: boolean;
  };
}
