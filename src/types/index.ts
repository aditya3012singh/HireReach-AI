export type OutreachMode = 'recruiter' | 'referral' | 'hiring_manager' | 'follow_up';

export type EmailTone = 'concise' | 'professional' | 'conversational';

export type InternFitCategory =
  | 'direct_intern'
  | 'convertible_sde'
  | 'senior_low_odds'
  | 'spam_warning';

export type RecipientRoleType = 'hr' | 'founder_cto' | 'hiring_manager' | 'peer';

export interface MatchedProject {
  name: string;
  url: string;
  matchedSkills: string[];
  highlight: string;
}

export interface GenerateEmailRequest {
  mode: OutreachMode;
  jobTitle: string;
  companyName: string;
  jobDescription: string;
  resumeText: string;
  recipientName?: string;
  recipientEmail?: string;
  recipientRole?: string;
  recipientRoleType?: RecipientRoleType;
  connectionContext?: string;
  senderName?: string;
  senderEmail?: string;
  tone?: EmailTone;
  customNotes?: string;
  isInternPivot?: boolean;
  originalPostedRole?: string;
  matchedProject?: MatchedProject;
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
  whatsappPitch?: string;
  linkedinNote?: string;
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
  jobDescription?: string;
  recipientName?: string;
  mode?: OutreachMode;
  replyToMessageId?: string;
  followUpOfId?: string;
}

export type ApplicationStatus = 'sent' | 'follow_up_sent' | 'replied' | 'interview' | 'rejected';

export interface ApplicationLog {
  id: string;
  createdAt: string;
  followUpDueAt: string;
  companyName: string;
  jobTitle: string;
  jobDescription?: string;
  mode: OutreachMode;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  body: string;
  attachmentFileName?: string;
  status: ApplicationStatus;
  messageId?: string;
  followUpOfId?: string;
}

export interface InterviewPrepBrief {
  companyName: string;
  jobTitle: string;
  overview: string;
  talkingPoints: string[];
  likelyQuestions: { question: string; angle: string }[];
  questionsToAsk: string[];
  matchedProjects: MatchedProject[];
  usedFallback?: boolean;
}

export interface BatchPostItem {
  id?: string;
  url: string;
  authorName?: string;
  email?: string;
  category?: InternFitCategory;
  text: string;
}

export interface ScannedFeedPost {
  id: string;
  urn?: string;
  url: string;
  authorName: string;
  email: string;
  category: InternFitCategory | 'unrelated_track';
  fitScore?: number;
  snippet: string;
  text: string;
  scannedAt: string;
}

export interface FeedScanState {
  queue: ScannedFeedPost[];
  dismissedIds: string[];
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
  recipientRoleType?: RecipientRoleType;
  internFitCategory?: InternFitCategory;
  internFitReason?: string;
  yearsRequired?: string;
  isInternPivot?: boolean;
  originalPostedRole?: string;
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
