export type OutreachMode = 'recruiter' | 'referral' | 'hiring_manager' | 'follow_up';

export type EmailTone = 'concise' | 'professional' | 'conversational';

export interface GenerateEmailRequest {
  mode: OutreachMode;
  jobTitle: string;
  companyName: string;
  jobDescription: string;
  resumeText: string;
  recipientName?: string;
  recipientEmail?: string;
  recipientRole?: string;
  connectionContext?: string;
  senderName?: string;
  senderEmail?: string;
  tone?: EmailTone;
  customNotes?: string;
  apiKey?: string;
}

export interface GenerateEmailResponse {
  subject: string;
  body: string;
  matchHighlights: string[];
  matchScore: number;
  missingSkills?: string[];
  suggestedSubjectAlternatives: string[];
  followUpPreview?: string;
  isMockFallback?: boolean;
  fallbackReason?: string;
}

export interface TailorLatexRequest {
  masterTex?: string;
  jobTitle: string;
  companyName: string;
  jobDescription: string;
  apiKey?: string;
  compilePdf?: boolean;
}

export interface TailorLatexResponse {
  tailoredTex: string;
  changesSummary: string[];
  matchedKeywords: string[];
  pdfFileName?: string;
  pdfUrl?: string;
  pdfBase64?: string;
  pageCount?: number;
  compilerUsed?: 'pdflatex' | 'tectonic' | 'remote-texlive' | 'none';
  compileError?: string;
  usedFallback?: boolean;
}

export interface SendEmailRequest {
  to: string;
  subject: string;
  body: string;
  attachmentFileName?: string; // e.g., tailored PDF in generated-resumes/ or ADITYA_SINGH_RESUME.pdf
  attachmentBase64?: string; // stateless fallback when serverless container rotates
  gmailUser?: string;
  gmailAppPassword?: string;
  companyName?: string;
  jobTitle?: string;
  recipientName?: string;
  mode?: OutreachMode;
}

export type ApplicationStatus = 'sent' | 'follow_up_sent' | 'replied' | 'interview' | 'rejected';

export interface ApplicationLog {
  id: string;
  createdAt: string;
  followUpDueAt: string;
  companyName: string;
  jobTitle: string;
  mode: OutreachMode;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  body: string;
  attachmentFileName?: string;
  status: ApplicationStatus;
  messageId?: string;
}

export interface EmailCandidate {
  email: string;
  label: string;
  confidence: 'high' | 'medium' | 'pattern';
  source: string;
}

export interface FindEmailResponse {
  domain: string;
  mxValid: boolean;
  mxRecords: string[];
  candidates: EmailCandidate[];
  note: string;
}

export interface DiscoveredJob {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  source: 'greenhouse' | 'lever' | 'remotive' | 'arbeitnow' | 'manual';
  description: string;
  postedAt?: string;
  tags?: string[];
  companyDomain?: string;
  queued?: boolean;
}

export interface ParsedHiringPost {
  jobTitle: string;
  companyName: string;
  recipientName: string;
  recipientEmail: string;
  jobId?: string;
  location?: string;
  recommendedMode: OutreachMode;
  toneUsed?: EmailTone;
  connectionContext: string;
  jobDescription: string;
  extractedEmails: string[];
  extractedPhones: string[];
  extractedLinks: string[];
  sourceUrl?: string;
  fetchWarning?: string;
  aiError?: string;
  usedFallback?: boolean;
}
