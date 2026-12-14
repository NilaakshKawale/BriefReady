export type ProviderChoice = "auto" | "gemini" | "adaption" | "demo";
export type ProjectType = "general" | "marketing_site" | "ecommerce" | "saas_mvp" | "mobile_app";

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
  project_type?: ProjectType;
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
  models?: {
    gemini: string;
    adaption: string;
  };
}

export interface ShareCreateResponse {
  token: string;
  expires_at: string;
  share_path: string;
}

export interface ShareQuestion {
  priority: number;
  question: string;
  maps_to: string;
  answer: string;
}

export interface SharePublicView {
  token: string;
  expires_at: string;
  is_expired: boolean;
  freelancer_name: string;
  brief: EditableBrief;
  questions: ShareQuestion[];
  submitted_at: string | null;
  client_name: string;
}

export interface ShareStatusResponse {
  token: string;
  expires_at: string;
  submitted_at: string | null;
  client_name: string;
  answers: Record<number, string>;
  updated_brief: EditableBrief;
}

export interface HistoryEntrySummary {
  id: string;
  title: string;
  project_type: ProjectType;
  version: number;
  created_at: string;
  updated_at: string;
  provider_used: string;
}

export interface HistoryEntryDetail extends HistoryEntrySummary {
  raw_request: string;
  analysis: BriefAnalysis;
  brief: EditableBrief;
}
