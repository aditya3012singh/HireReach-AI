'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  OutreachMode,
  EmailTone,
  GenerateEmailResponse,
  TailorLatexResponse,
  ApplicationLog,
  ApplicationStatus,
  DiscoveredJob,
  ParsedHiringPost,
  FindEmailResponse,
  RecipientRoleType,
  BatchPostItem,
} from '@/types';
import { Header, ActiveTab } from '@/components/Header';
import { OutreachModeSelector } from '@/components/OutreachModeSelector';
import { ApiKeyModal, AutomationSettings } from '@/components/ApiKeyModal';
import { EmailFinderWidget } from '@/components/EmailFinderWidget';
import { UnifiedOutputPanel } from '@/components/UnifiedOutputPanel';
import { JobDiscoveryTab } from '@/components/JobDiscoveryTab';
import { MasterResumeTab } from '@/components/MasterResumeTab';
import { ApplicationsTrackerTab } from '@/components/ApplicationsTrackerTab';
import { AuthGate } from '@/components/AuthGate';
import { VerificationPreview } from '@/components/VerificationPreview';
import { BatchQueuePanel } from '@/components/BatchQueuePanel';
import {
  Sparkles,
  Upload,
  ArrowRight,
  CheckCircle,
  Trash2,
  FileCode2,
  Search,
  ChevronDown,
  ChevronUp,
  Phone,
  MessageCircle,
  AlertTriangle,
  Loader2,
} from 'lucide-react';

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');

  // Outreach options
  const [mode, setMode] = useState<OutreachMode>('recruiter');
  const [tone, setTone] = useState<EmailTone>('concise');

  // Target & Recruiter Info
  const [companyName, setCompanyName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientRole] = useState('');
  const [isInternPivot, setIsInternPivot] = useState(false);
  const [recipientRoleType, setRecipientRoleType] = useState<RecipientRoleType>('hr');
  const [connectionContext, setConnectionContext] = useState('');
  const [replyToMessageId, setReplyToMessageId] = useState<string | undefined>(undefined);
  const [followUpOfId, setFollowUpOfId] = useState<string | undefined>(undefined);
  const [batchQueueItems, setBatchQueueItems] = useState<BatchPostItem[]>([]);

  // Job Description
  const [jobDescription, setJobDescription] = useState('');

  // Candidate Info & Master LaTeX Resume
  const [senderName, setSenderName] = useState('Aditya Singh');
  const [senderEmail, setSenderEmail] = useState('aditya3012singh@gmail.com');
  const [resumeText, setResumeText] = useState('');
  const [resumeFileName, setResumeFileName] = useState('resume.tex');
  const [isParsingResume, setIsParsingResume] = useState(false);

  const [masterTex, setMasterTex] = useState('');
  const [masterPdfName, setMasterPdfName] = useState<string | null>(null);
  const [masterPdfUrl, setMasterPdfUrl] = useState<string | null>(null);
  const [localCompiler, setLocalCompiler] = useState<string | null>(null);
  const [autoTailorLatex, setAutoTailorLatex] = useState(true);

  // Progressive disclosure toggles to keep UI calm
  const [showEmailFinder, setShowEmailFinder] = useState(false);
  const [showResumeDetails, setShowResumeDetails] = useState(false);
  const [showContextInput, setShowContextInput] = useState(false);
  const [autoEmailFinderResult, setAutoEmailFinderResult] = useState<FindEmailResponse | null>(null);

  // Settings & Server status
  const [settings, setSettings] = useState<AutomationSettings>({
    apiKey: '',
    gmailUser: '',
    gmailAppPassword: '',
    hunterApiKey: '',
  });
  const [serverGmailConfigured, setServerGmailConfigured] = useState(false);
  const [serverGmailUser, setServerGmailUser] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Results & Loading
  const [isGenerating, setIsGenerating] = useState(false);
  const [isTailoring, setIsTailoring] = useState(false);
  const [emailResult, setEmailResult] = useState<GenerateEmailResponse | null>(null);
  const [generationId, setGenerationId] = useState(0);
  const [tailorResult, setTailorResult] = useState<TailorLatexResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [fetchWarning, setFetchWarning] = useState('');
  const [extractedPhones, setExtractedPhones] = useState<string[]>([]);
  const [isParsingPost, setIsParsingPost] = useState(false);
  const [pendingVerification, setPendingVerification] = useState<ParsedHiringPost | null>(null);

  // Applications Tracker & Auth
  const [applications, setApplications] = useState<ApplicationLog[]>([]);
  const [cooldownCutoffMs, setCooldownCutoffMs] = useState(0);
  const [authStatus, setAuthStatus] = useState<'checking' | 'locked' | 'unlocked'>('checking');
  const [authRequired, setAuthRequired] = useState(false);

  const loadApplications = useCallback(async () => {
    try {
      const res = await fetch('/api/applications');
      const data = await res.json();
      if (res.ok) {
        setCooldownCutoffMs(Date.now() - 30 * 24 * 60 * 60 * 1000);
        setApplications(data.applications || []);
      }
    } catch {
      // ignore
    }
  }, []);

  const findCooldownMatch = (email?: string, company?: string): ApplicationLog | null => {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanCompany = (company || '').trim().toLowerCase();
    const domain = cleanEmail.split('@')[1] || '';
    const genericDomains = new Set([
      'gmail.com',
      'yahoo.com',
      'outlook.com',
      'hotmail.com',
      'proton.me',
      'icloud.com',
    ]);
    return (
      applications.find((app) => {
        const ts = Date.parse(app.createdAt);
        if (cooldownCutoffMs && !Number.isNaN(ts) && ts < cooldownCutoffMs) {
          return false;
        }
        const appEmail = (app.recipientEmail || '').trim().toLowerCase();
        const appDomain = appEmail.split('@')[1] || '';
        const appCompany = (app.companyName || '').trim().toLowerCase();
        if (cleanEmail && appEmail && cleanEmail === appEmail) return true;
        if (domain && !genericDomains.has(domain) && appDomain === domain) return true;
        if (cleanCompany && cleanCompany.length >= 3 && appCompany && cleanCompany === appCompany) {
          return true;
        }
        return false;
      }) || null
    );
  };

  // Check auth status on mount
  useEffect(() => {
    fetch('/api/auth')
      .then((r) => r.json())
      .then((data) => {
        setAuthRequired(Boolean(data.authRequired));
        setAuthStatus(data.authRequired && !data.authenticated ? 'locked' : 'unlocked');
      })
      .catch(() => {
        setAuthStatus('unlocked');
      });
  }, []);

  // Load saved settings, master resume.tex, Gmail status, tracker, and optional Chrome extension intake once unlocked
  useEffect(() => {
    if (authStatus !== 'unlocked') return;

    let localApiKey = '';
    let localHunterKey = '';
    let parsedFromStorage: AutomationSettings | null = null;
    try {
      const savedApiKey = localStorage.getItem('hire_reach_gemini_key') || '';
      const savedRaw = localStorage.getItem('hire_reach_settings');
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as Partial<AutomationSettings>;
        localApiKey = parsed.apiKey || savedApiKey;
        localHunterKey = parsed.hunterApiKey || '';
        parsedFromStorage = {
          apiKey: localApiKey,
          gmailUser: parsed.gmailUser || '',
          gmailAppPassword: parsed.gmailAppPassword || '',
          hunterApiKey: localHunterKey,
        };
      } else if (savedApiKey) {
        localApiKey = savedApiKey;
        parsedFromStorage = {
          apiKey: savedApiKey,
          gmailUser: '',
          gmailAppPassword: '',
          hunterApiKey: '',
        };
      }
    } catch {
      // ignore
    }

    if (parsedFromStorage) {
      const nextSettings = parsedFromStorage;
      Promise.resolve().then(() => {
        setSettings(nextSettings);
      });
    }

    fetch('/api/resume')
      .then((r) => r.json())
      .then(async (data) => {
        const loadedMasterTex: string = data.masterTex || '';
        const loadedPlainText: string = data.profile?.plainText || '';
        const loadedName: string = data.profile?.name || 'Aditya Singh';
        const loadedEmail: string = data.profile?.email || 'aditya3012singh@gmail.com';

        if (loadedMasterTex) {
          setMasterTex(loadedMasterTex);
          if (loadedPlainText) setResumeText(loadedPlainText);
          setSenderName(loadedName);
          setSenderEmail(loadedEmail);
          setResumeFileName('resume.tex (Master)');
        }
        if (data.masterPdfName) setMasterPdfName(data.masterPdfName);
        if (data.masterPdfUrl) setMasterPdfUrl(data.masterPdfUrl);
        if (data.localCompiler) setLocalCompiler(data.localCompiler);

        const searchParams = new URLSearchParams(window.location.search);
        const intakeId = searchParams.get('intake');
        const intakeToken = searchParams.get('p');
        if (!intakeId && !intakeToken) return;

        window.history.replaceState({}, '', '/');
        try {
          const intakeQuery = new URLSearchParams();
          if (intakeId) intakeQuery.set('id', intakeId);
          if (intakeToken) intakeQuery.set('p', intakeToken);
          const intakeRes = await fetch(`/api/extension-intake?${intakeQuery.toString()}`);
          if (!intakeRes.ok) return;
          const intake = await intakeRes.json();

          if (intake.kind === 'batch' && Array.isArray(intake.batchItems)) {
            setActiveTab('studio');
            setBatchQueueItems(intake.batchItems);
            return;
          }

          const targetMode: OutreachMode = 'recruiter';
          const targetTitle = intake.jobTitle || '';
          const targetCompany = intake.companyName || '';
          const targetRecipient = intake.recruiterName || intake.authorName || '';
          let targetEmail = '';
          const targetContext = intake.justApplied
            ? `Just applied for the ${targetTitle || 'open'} position on LinkedIn`
            : '';
          const targetJD = intake.text || '';

          if (intake.kind === 'post') {
            setActiveTab('studio');
            setJobDescription(intake.text || '');
            setIsParsingPost(true);
            try {
              const parseRes = await fetch('/api/parse-post', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  postText: intake.text,
                  authorName: intake.authorName,
                  tone: 'concise',
                  apiKey: localApiKey,
                }),
              });
              if (parseRes.ok) {
                const parsed = (await parseRes.json()) as ParsedHiringPost;
                setJobDescription(parsed.jobDescription);
                setExtractedPhones(parsed.extractedPhones || []);
                setFetchWarning(parsed.fetchWarning || '');
                setPendingVerification(parsed);
                return;
              }
            } finally {
              setIsParsingPost(false);
            }
          }

          setActiveTab('studio');
          setMode(targetMode);
          setJobTitle(targetTitle);
          setCompanyName(targetCompany);
          setRecipientName(targetRecipient);
          setRecipientEmail(targetEmail);
          setConnectionContext(targetContext);
          if (targetContext) setShowContextInput(true);
          setJobDescription(targetJD);

          setIsGenerating(true);
          setIsTailoring(Boolean(loadedMasterTex));

          // Run email lookup automatically if we have company name and no email yet
          const findEmailReq =
            !targetEmail && targetCompany
              ? fetch('/api/find-email', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    companyName: targetCompany,
                    recipientName: targetRecipient,
                    hunterApiKey: localHunterKey,
                  }),
                }).then((r) => (r.ok ? (r.json() as Promise<FindEmailResponse>) : null))
              : Promise.resolve(null);

          const findEmailOut = await findEmailReq;
          if (findEmailOut) {
            setAutoEmailFinderResult(findEmailOut);
            setShowEmailFinder(true);
            const verified = findEmailOut.candidates.find(
              (c) => c.confidence === 'high' || c.confidence === 'medium'
            );
            if (verified) {
              targetEmail = verified.email;
              setRecipientEmail(verified.email);
            }
          }

          const emailReq = fetch('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: targetMode,
              tone: 'concise',
              companyName: targetCompany,
              jobTitle: targetTitle,
              recipientName: targetRecipient,
              recipientEmail: targetEmail,
              connectionContext: targetContext,
              jobDescription: targetJD,
              resumeText: loadedPlainText,
              senderName: loadedName,
              senderEmail: loadedEmail,
              apiKey: localApiKey,
            }),
          }).then((r) => (r.ok ? r.json() : null));

          const tailorReq = loadedMasterTex
            ? fetch('/api/resume', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'tailor',
                  masterTex: loadedMasterTex,
                  jobTitle: targetTitle,
                  companyName: targetCompany,
                  jobDescription: targetJD,
                  apiKey: localApiKey,
                  compilePdf: true,
                }),
              }).then((r) => (r.ok ? r.json() : null))
            : Promise.resolve(null);

          const [emailOut, tailorOut] = await Promise.all([emailReq, tailorReq]);
          if (emailOut) {
            setGenerationId((id) => id + 1);
            setEmailResult(emailOut);
          }
          if (tailorOut) setTailorResult(tailorOut);
        } catch (err) {
          console.error('Failed to process extension intake:', err);
        } finally {
          setIsGenerating(false);
          setIsTailoring(false);
        }
      })
      .catch(() => {});

    fetch('/api/send-email')
      .then((r) => r.json())
      .then((data) => {
        setServerGmailConfigured(Boolean(data.configured));
        setServerGmailUser(data.gmailUser || '');
      })
      .catch(() => {});

    fetch('/api/applications')
      .then((r) => r.json())
      .then((data) => {
        if (data.applications) setApplications(data.applications);
      })
      .catch(() => {});
  }, [authStatus]);

  const handleSaveSettings = (next: AutomationSettings) => {
    setSettings(next);
    try {
      localStorage.setItem('hire_reach_settings', JSON.stringify(next));
      if (next.apiKey) {
        localStorage.setItem('hire_reach_gemini_key', next.apiKey);
      } else {
        localStorage.removeItem('hire_reach_gemini_key');
      }
    } catch {
      // ignore
    }
  };

  const handleSaveMasterTex = async (nextTex: string) => {
    const res = await fetch('/api/resume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save-master', masterTex: nextTex }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save resume.tex');
    setMasterTex(nextTex);
    if (data.profile?.plainText) setResumeText(data.profile.plainText);
    if (data.profile?.name) setSenderName(data.profile.name);
    if (data.profile?.email) setSenderEmail(data.profile.email);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsParsingResume(true);
    setErrorMessage('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/parse-resume', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to parse resume');
      setResumeText(data.text);
      setResumeFileName(data.fileName);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error reading resume file');
    } finally {
      setIsParsingResume(false);
    }
  };

  const runTailorLatex = async (override?: {
    jobTitle?: string;
    companyName?: string;
    jobDescription?: string;
  }) => {
    setIsTailoring(true);
    try {
      const res = await fetch('/api/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'tailor',
          masterTex,
          jobTitle: (override?.jobTitle ?? jobTitle).trim(),
          companyName: (override?.companyName ?? companyName).trim(),
          jobDescription: (override?.jobDescription ?? jobDescription).trim(),
          apiKey: settings.apiKey.trim(),
          compilePdf: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to tailor LaTeX resume');
      setTailorResult(data);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to tailor resume.tex');
    } finally {
      setIsTailoring(false);
    }
  };

  const parseStudioInput = async (): Promise<ParsedHiringPost | null> => {
    if (!jobDescription.trim()) return null;
    setIsParsingPost(true);
    setErrorMessage('');
    setFetchWarning('');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    try {
      const res = await fetch('/api/parse-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postText: jobDescription.trim(),
          authorName: recipientName.trim(),
          tone,
          apiKey: settings.apiKey.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to extract from link/post');
      const parsed = data as ParsedHiringPost;
      setJobDescription(parsed.jobDescription);
      setExtractedPhones(parsed.extractedPhones || []);
      setFetchWarning(parsed.fetchWarning || '');
      setPendingVerification(parsed);
      return parsed;
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to extract from link/post');
      return null;
    } finally {
      setIsParsingPost(false);
    }
  };

  const handleApplyVerification = (verified: ParsedHiringPost, andGenerate: boolean) => {
    const hookWithJobId =
      verified.jobId && !verified.connectionContext.includes(verified.jobId)
        ? `${verified.connectionContext} (Job ID: ${verified.jobId})`.trim()
        : verified.connectionContext;

    setMode(verified.recommendedMode);
    setJobTitle(verified.jobTitle);
    setCompanyName(verified.companyName);
    setRecipientName(verified.recipientName);
    setRecipientEmail(verified.recipientEmail);
    setIsInternPivot(Boolean(verified.isInternPivot));
    setRecipientRoleType(verified.recipientRoleType || 'hr');
    setConnectionContext(hookWithJobId);
    if (hookWithJobId) setShowContextInput(true);
    setJobDescription(verified.jobDescription);
    setExtractedPhones(verified.extractedPhones || []);
    setFetchWarning(verified.fetchWarning || '');
    setPendingVerification(null);

    if (andGenerate) {
      runGenerateAll({
        mode: verified.recommendedMode,
        jobTitle: verified.jobTitle,
        companyName: verified.companyName,
        jobDescription: verified.jobDescription,
        recipientName: verified.recipientName,
        recipientEmail: verified.recipientEmail,
        connectionContext: hookWithJobId,
        isInternPivot: Boolean(verified.isInternPivot),
        recipientRoleType: verified.recipientRoleType || 'hr',
      });
    }
  };

  const runGenerateAll = async (override?: {
    mode?: OutreachMode;
    jobTitle?: string;
    companyName?: string;
    jobDescription?: string;
    recipientName?: string;
    recipientEmail?: string;
    connectionContext?: string;
    isInternPivot?: boolean;
    recipientRoleType?: RecipientRoleType;
  }) => {
    setErrorMessage('');
    const targetTitle = (override?.jobTitle ?? jobTitle).trim();
    const targetCompany = (override?.companyName ?? companyName).trim();
    const targetJD = (override?.jobDescription ?? jobDescription).trim();
    const targetMode = override?.mode ?? mode;
    const targetRecipient = (override?.recipientName ?? recipientName).trim();
    const targetEmail = (override?.recipientEmail ?? recipientEmail).trim();
    const targetContext = (override?.connectionContext ?? connectionContext).trim();
    const targetInternPivot = override?.isInternPivot ?? isInternPivot;
    const targetRecipientRoleType = override?.recipientRoleType ?? recipientRoleType;

    if (!targetTitle && !targetJD) {
      setErrorMessage('Please provide either a Job Title or Job Description.');
      return;
    }

    // If user pasted a single URL straight into the JD box and clicked Tailor & Draft Email, verify extracted fields first
    if (!override && /^https?:\/\/\S+$/i.test(targetJD)) {
      await parseStudioInput();
      return;
    }

    if (targetMode !== 'follow_up') {
      setReplyToMessageId(undefined);
      setFollowUpOfId(undefined);
    }

    setIsGenerating(true);
    try {
      const emailPromise = fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: targetMode,
          tone,
          companyName: targetCompany,
          jobTitle: targetTitle,
          recipientName: targetRecipient,
          recipientEmail: targetEmail,
          recipientRole: recipientRole.trim(),
          recipientRoleType: targetRecipientRoleType,
          isInternPivot: targetInternPivot,
          originalPostedRole: targetInternPivot ? targetTitle : undefined,
          connectionContext: targetContext,
          jobDescription: targetJD,
          resumeText: resumeText.trim(),
          senderName: senderName.trim(),
          senderEmail: senderEmail.trim(),
          apiKey: settings.apiKey.trim(),
        }),
      }).then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to generate email');
        return data as GenerateEmailResponse;
      });

      const tailorPromise =
        autoTailorLatex && masterTex
          ? runTailorLatex({
              jobTitle: targetTitle,
              companyName: targetCompany,
              jobDescription: targetJD,
            })
          : Promise.resolve();

      const [generated] = await Promise.all([emailPromise, tailorPromise]);
      setGenerationId((id) => id + 1);
      setEmailResult(generated);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error generating outreach');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLoadSample = () => {
    setCompanyName('Stripe');
    setJobTitle('Backend Software Engineer Intern');
    setRecipientName('Sarah Jenkins');
    setRecipientEmail('');
    setConnectionContext('');
    setJobDescription(
      `About the Role:
Join Stripe's Core Payments Infrastructure team to build reliable, low-latency distributed systems.
Requirements:
- Strong experience with TypeScript, Node.js, PostgreSQL, and Redis.
- Familiarity with event-driven architecture (Kafka, RabbitMQ, or BullMQ), idempotency, and distributed locking.
- Experience optimizing API latency, building React frontends, and Docker/CI-CD workflows.`
    );
  };

  const handleAutoPrepareJob = (job: DiscoveredJob) => {
    setMode('recruiter');
    setJobTitle(job.title);
    setCompanyName(job.company);
    setJobDescription(job.description);
    setRecipientName('');
    setRecipientEmail('');
    setActiveTab('studio');
    runGenerateAll({
      mode: 'recruiter',
      jobTitle: job.title,
      companyName: job.company,
      jobDescription: job.description,
      recipientName: '',
      recipientEmail: '',
    });
  };

  const handleAutoPrepareParsedPost = (parsed: ParsedHiringPost) => {
    setJobDescription(parsed.jobDescription);
    setExtractedPhones(parsed.extractedPhones || []);
    setFetchWarning(parsed.fetchWarning || '');
    setPendingVerification(parsed);
    setActiveTab('studio');
  };

  const handleTriggerFollowUp = (app: ApplicationLog) => {
    setMode('follow_up');
    setCompanyName(app.companyName);
    setJobTitle(app.jobTitle);
    setRecipientName(app.recipientName);
    setRecipientEmail(app.recipientEmail);
    setReplyToMessageId(app.messageId);
    setFollowUpOfId(app.id);
    if (app.jobDescription) setJobDescription(app.jobDescription);
    setActiveTab('studio');
    runGenerateAll({
      mode: 'follow_up',
      jobTitle: app.jobTitle,
      companyName: app.companyName,
      jobDescription: app.jobDescription || '',
      recipientName: app.recipientName,
      recipientEmail: app.recipientEmail,
    });
  };

  const handleUpdateApplicationStatus = async (id: string, status: ApplicationStatus) => {
    const res = await fetch('/api/applications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    const data = await res.json();
    if (res.ok) setApplications(data.applications || []);
  };

  const handleDeleteApplication = async (id: string) => {
    const res = await fetch(`/api/applications?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (res.ok) setApplications(data.applications || []);
  };

  const gmailConfigured =
    serverGmailConfigured || Boolean(settings.gmailUser && settings.gmailAppPassword);

  const handleLock = async () => {
    await fetch('/api/auth', { method: 'DELETE' }).catch(() => {});
    setAuthStatus('locked');
  };

  if (authStatus === 'checking') {
    return (
      <div className="min-h-screen bg-[#fafafa] flex items-center justify-center text-xs text-zinc-500">
        Loading HireReach AI...
      </div>
    );
  }

  if (authStatus === 'locked') {
    return <AuthGate onUnlocked={() => setAuthStatus('unlocked')} />;
  }

  const currentReferenceMs = cooldownCutoffMs ? cooldownCutoffMs + 30 * 24 * 60 * 60 * 1000 : 0;
  const dueFollowUpCount = currentReferenceMs
    ? applications.filter(
        (app) => app.status === 'sent' && new Date(app.followUpDueAt).getTime() <= currentReferenceMs
      ).length
    : 0;

  return (
    <div className="min-h-screen bg-[#fafafa] text-zinc-900 flex flex-col font-sans">
      <Header
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        apiKey={settings.apiKey}
        gmailConfigured={gmailConfigured}
        trackerCount={applications.length}
        dueFollowUpCount={dueFollowUpCount}
        authRequired={authRequired}
        onLock={handleLock}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <ApiKeyModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        serverGmailConfigured={serverGmailConfigured}
        serverGmailUser={serverGmailUser}
        onSaveSettings={handleSaveSettings}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-7">
        {errorMessage && (
          <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between">
            <span>{errorMessage}</span>
            <button
              onClick={() => setErrorMessage('')}
              className="text-xs text-rose-700 hover:text-rose-900 underline font-medium"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'jobs' && (
          <JobDiscoveryTab
            apiKey={settings.apiKey}
            onAutoPrepareJob={handleAutoPrepareJob}
            onAutoPrepareParsedPost={handleAutoPrepareParsedPost}
            onBatchLaunch={(items) => {
              setBatchQueueItems(items);
              setActiveTab('studio');
            }}
          />
        )}

        {activeTab === 'resume' && (
          <MasterResumeTab
            masterTex={masterTex}
            masterPdfUrl={masterPdfUrl}
            localCompiler={localCompiler}
            onSaveMasterTex={handleSaveMasterTex}
          />
        )}

        {activeTab === 'tracker' && (
          <ApplicationsTrackerTab
            applications={applications}
            apiKey={settings.apiKey}
            resumeText={resumeText}
            onUpdateStatus={handleUpdateApplicationStatus}
            onDelete={handleDeleteApplication}
            onTriggerFollowUp={handleTriggerFollowUp}
          />
        )}

        {activeTab === 'studio' && (
          <>
            {batchQueueItems.length > 0 && (
              <BatchQueuePanel
                items={batchQueueItems}
                masterTex={masterTex}
                masterPdfName={masterPdfName}
                resumeText={resumeText}
                senderName={senderName}
                senderEmail={senderEmail}
                tone={tone}
                apiKey={settings.apiKey}
                gmailUser={settings.gmailUser}
                gmailAppPassword={settings.gmailAppPassword}
                findCooldownMatch={findCooldownMatch}
                onEmailsSent={loadApplications}
                onClose={() => setBatchQueueItems([])}
              />
            )}
            {isParsingPost && (
              <div
                role="status"
                aria-live="polite"
                className="mb-5 bg-white border-2 border-zinc-900 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-200">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-zinc-900 text-white flex items-center justify-center shrink-0">
                      <Loader2 className="w-4 h-4 animate-spin" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-zinc-900">
                        Checking &amp; Verifying Post with AI…
                      </h3>
                      <p className="text-xs text-zinc-500 truncate">
                        Extracting exact job title, company, recruiter email, Job ID, and best outreach hook
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-zinc-100 text-zinc-700 border border-zinc-200 shrink-0 animate-pulse">
                    Parsing…
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 animate-pulse">
                  <div className="h-9 rounded-xl bg-zinc-100 border border-zinc-200" />
                  <div className="h-9 rounded-xl bg-zinc-100 border border-zinc-200" />
                  <div className="h-9 rounded-xl bg-zinc-100 border border-zinc-200" />
                </div>
              </div>
            )}

            {!isParsingPost && pendingVerification && (
              <VerificationPreview
                key={`${pendingVerification.jobTitle}-${pendingVerification.companyName}-${pendingVerification.recipientEmail}`}
                initialData={pendingVerification}
                cooldownMatch={findCooldownMatch(
                  pendingVerification.recipientEmail,
                  pendingVerification.companyName
                )}
                onApply={handleApplyVerification}
                onDismiss={() => setPendingVerification(null)}
              />
            )}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-7 items-start">
            {/* Left Unified Input Card (7 cols) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runGenerateAll();
              }}
              className="lg:col-span-7 min-w-0 bg-white border border-zinc-200 rounded-2xl shadow-xs divide-y divide-zinc-200"
            >
              {/* Section 1: Outreach Intent */}
              <div className="p-4 sm:p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-900 uppercase tracking-wider">
                    1. Outreach Intent
                  </span>
                  <span className="text-[11px] text-zinc-500 hidden sm:inline">
                    Choose who you are writing to
                  </span>
                </div>
                <OutreachModeSelector mode={mode} onChange={(m) => setMode(m)} />
              </div>

              {/* Section 2: Role, Company & Contact */}
              <div className="p-4 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-900 uppercase tracking-wider">
                    2. Role & Contact
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowEmailFinder(!showEmailFinder)}
                      className="text-xs font-medium text-zinc-700 hover:text-zinc-950 flex items-center gap-1 transition"
                    >
                      <Search className="w-3 h-3" />
                      <span>{showEmailFinder ? 'Hide Email Finder' : 'Find Email'}</span>
                    </button>
                    {mode !== 'referral' && (
                      <button
                        type="button"
                        onClick={() => setShowContextInput(!showContextInput)}
                        className="text-xs text-zinc-500 hover:text-zinc-900 transition"
                      >
                        {showContextInput ? 'Hide Context' : '+ Context'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Job Title <span className="text-zinc-400 font-normal">(or auto-detected from link/post)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Backend Engineer Intern"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
                      required={!jobDescription.trim()}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Company Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Stripe, Razorpay, Linear"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      {mode === 'referral' ? 'Contact / Employee Name' : 'Recruiter Name'}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Sarah Jenkins"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Recipient Email
                    </label>
                    <input
                      type="email"
                      placeholder="sarah@company.com"
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
                    />
                  </div>
                </div>

                {showEmailFinder && (
                  <EmailFinderWidget
                    companyName={companyName}
                    recipientName={recipientName}
                    hunterApiKey={settings.hunterApiKey}
                    initialResult={autoEmailFinderResult}
                    onSelectEmail={(email) => setRecipientEmail(email)}
                  />
                )}

                {(mode === 'referral' || showContextInput || Boolean(connectionContext)) && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      {mode === 'referral'
                        ? 'Mutual Connection / Hook'
                        : 'Role ID / Hook (Optional)'}
                    </label>
                    <input
                      type="text"
                      placeholder={
                        mode === 'referral'
                          ? 'e.g. Fellow KIET alumni, saw your post on distributed systems'
                          : 'e.g. Requisition #REQ-4091, Saw your LinkedIn hiring post'
                      }
                      value={connectionContext}
                      onChange={(e) => setConnectionContext(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
                    />
                  </div>
                )}

                {extractedPhones.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] font-medium text-zinc-500">
                      Detected Phone{extractedPhones.length > 1 ? 's' : ''}:
                    </span>
                    {extractedPhones.map((phone) => {
                      const digits = phone.replace(/[^\d]/g, '');
                      const waDigits = digits.length === 10 ? `91${digits}` : digits;
                      const waMessage =
                        emailResult?.whatsappPitch ||
                        `Hi${recipientName ? ` ${recipientName}` : ''}, I'm ${senderName || 'Aditya Singh'} — saw ${companyName || 'your'}'s post for ${jobTitle || 'SDE Intern'}. Sharing my resume PDF here—would love to connect!`;
                      return (
                        <div
                          key={phone}
                          className="inline-flex items-center gap-1.5 bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1 text-xs"
                        >
                          <span className="font-mono text-zinc-800">{phone}</span>
                          <a
                            href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                            className="text-[11px] text-zinc-600 hover:text-zinc-900 flex items-center gap-0.5 pl-1 border-l border-zinc-200"
                            title="Call"
                          >
                            <Phone className="w-3 h-3" /> Call
                          </a>
                          <a
                            href={`https://wa.me/${waDigits}?text=${encodeURIComponent(waMessage)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-emerald-700 hover:text-emerald-900 flex items-center gap-0.5 pl-1 border-l border-zinc-200 font-medium"
                            title="Open pre-filled pitch in WhatsApp"
                          >
                            <MessageCircle className="w-3 h-3" /> WhatsApp Pitch
                          </a>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isInternPivot}
                      onChange={(e) => setIsInternPivot(e.target.checked)}
                      className="w-3.5 h-3.5 rounded accent-zinc-900"
                    />
                    <span>
                      Pitch as <strong>SDE Intern / Intern-to-FTE</strong> (re: non-intern role)
                    </span>
                  </label>
                  {findCooldownMatch(recipientEmail, companyName) && (
                    <span className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2 py-0.5">
                      Already emailed this contact/company within 30 days
                    </span>
                  )}
                </div>
              </div>

              {/* Section 3: Job Description */}
              <div className="p-4 sm:p-6 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-900 uppercase tracking-wider">
                    3. Job Description / Hiring Link or Post
                  </span>
                  <div className="flex items-center gap-3">
                    {jobDescription.trim() && (
                      <button
                        type="button"
                        onClick={() => parseStudioInput()}
                        disabled={isParsingPost}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition disabled:opacity-60"
                      >
                        {isParsingPost ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Checking with AI…</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3 h-3" />
                            <span>Verify &amp; Extract</span>
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleLoadSample}
                      className="text-xs text-zinc-500 hover:text-zinc-900 transition"
                    >
                      Load sample
                    </button>
                    {jobDescription && (
                      <button
                        type="button"
                        onClick={() => {
                          setJobDescription('');
                          setFetchWarning('');
                          setExtractedPhones([]);
                        }}
                        className="text-xs text-zinc-500 hover:text-rose-600 flex items-center gap-1 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Clear
                      </button>
                    )}
                  </div>
                </div>

                {isParsingPost && (
                  <div className="p-2.5 rounded-xl bg-zinc-100 border border-zinc-300 text-zinc-800 text-xs flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-zinc-900 shrink-0" />
                    <span>Parsing &amp; verifying role, company, contacts, and opening hook with AI…</span>
                  </div>
                )}

                {fetchWarning && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>{fetchWarning}</span>
                  </div>
                )}

                <textarea
                  rows={5}
                  disabled={isParsingPost}
                  placeholder="Paste a hiring post link (https://...), raw hiring post (with email/phone), or full job description..."
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-3 text-xs sm:text-sm text-zinc-900 placeholder-zinc-400 focus:bg-white focus:outline-none focus:border-zinc-900 font-mono resize-y disabled:opacity-60"
                />
              </div>

              {/* Section 4: Compact Resume Status Bar (Expandable) */}
              <div className="p-4 sm:px-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-zinc-700">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      Using <strong className="text-zinc-900">{senderName}</strong> ·{' '}
                      <code className="bg-zinc-100 px-1.5 py-0.5 rounded text-zinc-800">
                        {resumeFileName}
                      </code>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('resume')}
                      className="text-xs text-zinc-600 hover:text-zinc-900 px-2.5 py-1 rounded-lg hover:bg-zinc-100 flex items-center gap-1 transition"
                    >
                      <FileCode2 className="w-3.5 h-3.5" />
                      <span>Edit .tex</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowResumeDetails(!showResumeDetails)}
                      className="text-xs font-medium text-zinc-700 hover:text-zinc-900 px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 flex items-center gap-1 transition"
                    >
                      <span>{showResumeDetails ? 'Hide' : 'Customize'}</span>
                      {showResumeDetails ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {showResumeDetails && (
                  <div className="pt-3 border-t border-zinc-200 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1">
                          Your Full Name
                        </label>
                        <input
                          type="text"
                          value={senderName}
                          onChange={(e) => setSenderName(e.target.value)}
                          className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-zinc-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1">
                          Your Email
                        </label>
                        <input
                          type="email"
                          value={senderEmail}
                          onChange={(e) => setSenderEmail(e.target.value)}
                          className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-zinc-900"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
                        <span className="font-medium text-zinc-700">Extracted Resume Text</span>
                        <label className="cursor-pointer text-xs text-zinc-700 hover:text-zinc-950 underline flex items-center gap-1">
                          <Upload className="w-3 h-3" />
                          <span>{isParsingResume ? 'Parsing...' : 'Override PDF'}</span>
                          <input
                            type="file"
                            accept=".pdf,.txt,.md,.tex"
                            onChange={handleFileUpload}
                            className="hidden"
                            disabled={isParsingResume}
                          />
                        </label>
                      </div>
                      <textarea
                        rows={4}
                        value={resumeText}
                        onChange={(e) => setResumeText(e.target.value)}
                        className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs text-zinc-800 focus:bg-white focus:outline-none focus:border-zinc-900 font-mono resize-y"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Section 5: Footer CTA */}
              <div className="p-4 sm:px-6 bg-zinc-50/80 rounded-b-2xl flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3.5 sm:gap-4">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
                  <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-zinc-100 p-1 rounded-xl border border-zinc-200 w-full sm:w-auto">
                    {(['concise', 'professional', 'conversational'] as EmailTone[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTone(t)}
                        className={`text-[11px] capitalize px-2.5 py-1 rounded-lg transition ${
                          tone === t
                            ? 'bg-zinc-900 text-white font-medium shadow-2xs'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  <label className="flex items-center gap-1.5 text-xs text-zinc-700 font-medium cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoTailorLatex}
                      onChange={(e) => setAutoTailorLatex(e.target.checked)}
                      className="rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                    />
                    <span>Tailor .tex PDF</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={isGenerating || isTailoring || isParsingPost}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xs transition disabled:opacity-50"
                >
                  {isGenerating || isTailoring || isParsingPost ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>{isParsingPost ? 'Extracting...' : 'Preparing...'}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Tailor & Draft Email</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Right Unified Output Panel (5 cols) */}
            <div className="lg:col-span-5 min-w-0 lg:sticky lg:top-20">
              <UnifiedOutputPanel
                emailResult={emailResult}
                generationId={generationId}
                tailorResult={tailorResult}
                isTailoring={isTailoring}
                onTailor={() => runTailorLatex()}
                masterPdfUrl={masterPdfUrl}
                masterPdfName={masterPdfName}
                recipientEmail={recipientEmail}
                recipientName={recipientName}
                companyName={companyName}
                jobTitle={jobTitle}
                jobDescription={jobDescription}
                mode={mode}
                replyToMessageId={replyToMessageId}
                followUpOfId={followUpOfId}
                extractedPhones={extractedPhones}
                gmailUser={settings.gmailUser}
                gmailAppPassword={settings.gmailAppPassword}
                onEmailSent={loadApplications}
                onLoadSample={handleLoadSample}
              />
            </div>
          </div>
          </>
        )}
      </main>
    </div>
  );
}
