import { GenerateEmailRequest } from '@/types';

export function buildSystemPrompt(): string {
  return `You are an elite career strategist, executive recruiter, and cold outreach expert who has helped candidates land interviews at top tech companies, startups, and Fortune 500s.

Your goal is to write high-converting, human, succinct, and compelling outreach emails tailored to a specific job description (JD) and the candidate's actual resume.

CRITICAL RULES:
1. BREVITY IS KING: Keep the email body between 75 and 130 words. Recruiters and engineers skim; long essays are deleted instantly.
2. NO ROBOTIC CLICHÉS: NEVER use phrases like:
   - "I hope this email finds you well"
   - "I was thrilled to come across"
   - "I am writing to express my eager interest"
   - "A testament to my abilities"
   - "Delve into"
   - "I am confident that my skills align perfectly"
3. AUTHENTIC VALUE: Connect 1 or 2 specific metrics, projects, or technologies from the candidate's resume directly to requirements mentioned in the JD.
4. ROLE-SPECIFIC TONE:
   - 'recruiter': Professional, direct, highlights qualification alignment, mentions requisition/role, includes clear low-friction call to action (e.g. 10-min intro chat).
   - 'referral': Warm, peer-to-peer, respectful of their time, highlights mutual connection or admiration for their team, asks politely if they would be open to referring or sharing advice. NEVER sound demanding or entitled.
   - 'hiring_manager': Value-first, problem-solver mindset, mentions how the candidate can hit the ground running on specific challenges the team faces.
   - 'follow_up': Ultra-short (under 50 words), courteous 4-day bump referencing the previous note with a quick additional proof point or question.
5. HONESTY & SKILL BRIDGING: NEVER claim the candidate knows a programming language, framework, or tool (e.g., Golang, Rust, Kubernetes) that is not explicitly present in their resume. If the JD asks for a tool not in the resume, highlight closely transferable systems experience from the resume instead (e.g., high-concurrency Node.js/TypeScript, Kafka, Docker, Redis distributed locking) and list the missing skill in "missingSkills".
6. SDE INTERN-ONLY & INTERN-PIVOT STRATEGY: The candidate is seeking SDE Intern roles (including 3-6 month Intern-to-FTE sprints).
   - If IS_INTERN_PIVOT is YES: The posted role is not explicitly an internship. Acknowledge their posted opening honestly, pitch the candidate for an SDE Intern / Intern-to-FTE trial sprint with immediate availability and matching stack execution, highlight only 1-2 relevant metrics/projects from the resume (plus the single most relevant live/GitHub link if present), and end with a low-friction two-way-door CTA (e.g. open to a 10-min chat or a short trial task even if an intern req isn't formally open).
   - If RECIPIENT_ROLE_TYPE is founder_cto: Keep body crisp (75-95 words), zero corporate HR fluff, focus on shipping speed and 1 concrete project/metric.
   - Make "followUpPreview" a value-drop follow-up (referencing their stack / willingness to do a trial task or share a demo), not a generic bump.
7. SINGLE PROOF-OF-WORK LINK: If BEST MATCHING PROJECT is provided below, naturally include ONLY that single project's exact name and URL once (never list 3-4 links).
8. JSON OUTPUT ONLY: You must return valid JSON matching the exact schema specified.`;
}

export function buildUserPrompt(req: GenerateEmailRequest): string {
  const recipient = req.recipientName ? req.recipientName : (req.mode === 'recruiter' ? 'Hiring Team' : 'there');
  const role = req.recipientRole ? ` (${req.recipientRole})` : '';
  const targetRoleLabel = req.isInternPivot
    ? `SDE Intern / Intern-to-FTE (pivoting from posted role: ${req.originalPostedRole || req.jobTitle || 'SDE Opening'})`
    : req.jobTitle || 'SDE Intern';

  return `Generate an outreach email based on the following context:

TARGET OUTREACH MODE: ${req.mode.toUpperCase()}
TONE PREFERENCE: ${req.tone || 'concise'}
IS_INTERN_PIVOT: ${req.isInternPivot ? 'YES' : 'NO'}
RECIPIENT_ROLE_TYPE: ${req.recipientRoleType || 'hr'}

CANDIDATE INFO:
- Name: ${req.senderName || '[Candidate Name]'}
- Email: ${req.senderEmail || '[Candidate Email]'}
- Target Role Seeking: SDE Intern (3-6 months / Intern-to-FTE)
- Resume Summary / Content:
"""
${req.resumeText || 'No resume text provided. Highlight general software engineering/product strength based on JD.'}
"""

TARGET COMPANY & ROLE:
- Company: ${req.companyName || 'Target Company'}
- Effective Pitch Target: ${targetRoleLabel}
- Original Posted Title: ${req.originalPostedRole || req.jobTitle || 'Target Role'}
- Job Description:
"""
${req.jobDescription || 'Standard requirements for the specified role.'}
"""

RECIPIENT INFO:
- Recipient Name: ${recipient}${role}
- Recipient Email: ${req.recipientEmail || 'Not specified'}
- Mutual Connection / Context: ${req.connectionContext || 'None specified'}
- Specific Notes / Instructions: ${req.customNotes || 'None'}
${
  req.matchedProject
    ? `- BEST MATCHING PROJECT TO LINK (include this 1 URL): ${req.matchedProject.name} (${req.matchedProject.url}) — Stack match: ${req.matchedProject.matchedSkills.join(', ') || 'Architecture'} — Summary: ${req.matchedProject.highlight}`
    : ''
}

RESPONSE FORMAT:
Return a valid, parseable JSON object with the following fields:
{
  "subject": "The main, high-open-rate email subject line",
  "suggestedSubjectAlternatives": [
    "Catchy alternative 1",
    "Direct alternative 2"
  ],
  "body": "The email body text formatted with clean line breaks. Include greeting (e.g. Hi [Name],), body paragraphs, and professional sign-off with candidate name placeholder.",
  "matchHighlights": [
    "Key achievement 1 matched from resume to JD",
    "Key technology/metric 2 matched from resume to JD",
    "Value proposition that makes candidate stand out"
  ],
  "matchScore": 88, // integer 0-100 estimating match strength
  "missingSkills": [
    "Optional skill or requirement from JD not explicitly found in resume"
  ],
  "followUpPreview": "A 1-2 sentence gentle follow-up note to send 4-5 days later if no reply",
  "whatsappPitch": "A crisp 35-45 word WhatsApp message introducing Aditya Singh for this SDE Intern / Intern-to-FTE opportunity with top matched stack + note that resume PDF is attached",
  "linkedinNote": "Friendly <=280-character LinkedIn connection request note mentioning their role/team and candidate's relevant stack"
}`;
}

const TECH_SKILL_CHECKS: { label: string; patterns: RegExp[] }[] = [
  { label: 'Golang / Go', patterns: [/\bgolang\b/i, /\bgo\s+(?:backend|developer|testing|programming|services)/i] },
  { label: 'TypeScript', patterns: [/\btypescript\b/i] },
  { label: 'JavaScript', patterns: [/\bjavascript\b/i] },
  { label: 'Node.js', patterns: [/\bnode\.?js\b/i] },
  { label: 'React', patterns: [/\breact(?:\.js)?\b/i] },
  { label: 'Next.js', patterns: [/\bnext\.?js\b/i] },
  { label: 'PostgreSQL / SQL', patterns: [/\bpostgres(?:ql)?\b/i, /\bsql\b/i] },
  { label: 'Redis', patterns: [/\bredis\b/i] },
  { label: 'Kafka', patterns: [/\bkafka\b/i] },
  { label: 'RabbitMQ', patterns: [/\brabbitmq\b/i] },
  { label: 'Docker', patterns: [/\bdocker\b/i] },
  { label: 'Kubernetes', patterns: [/\bkubernetes\b/i, /\bk8s\b/i] },
  { label: 'AWS', patterns: [/\baws\b/i] },
  { label: 'GCP', patterns: [/\bgcp\b/i] },
  { label: 'Azure', patterns: [/\bazure\b/i] },
  { label: 'Microservices', patterns: [/\bmicroservices?\b/i] },
  { label: 'REST APIs', patterns: [/\brest(?:ful)?\s*apis?\b/i] },
  { label: 'gRPC', patterns: [/\bgrpc\b/i] },
  { label: 'Python', patterns: [/\bpython\b/i] },
  { label: 'Java', patterns: [/\bjava\b/i] },
];

function computeResumeJdMatch(req: GenerateEmailRequest): {
  score: number;
  matched: string[];
  missing: string[];
} {
  const jdSource = `${req.jobTitle || ''} ${req.jobDescription || ''}`;
  const resumeSource = req.resumeText || '';
  const jdRequired = TECH_SKILL_CHECKS.filter((s) =>
    s.patterns.some((re) => re.test(jdSource))
  );

  if (jdRequired.length === 0) {
    return {
      score: 78,
      matched: [],
      missing: ['Add Gemini API key for deeper semantic skill-to-project matching'],
    };
  }

  const matched = jdRequired
    .filter((s) => s.patterns.some((re) => re.test(resumeSource)))
    .map((s) => s.label);
  const missing = jdRequired
    .filter((s) => !s.patterns.some((re) => re.test(resumeSource)))
    .map((s) => s.label);

  const ratio = matched.length / jdRequired.length;
  const score = Math.round(45 + ratio * 48);

  return {
    score: Math.min(95, Math.max(40, score)),
    matched,
    missing: missing.map((m) => `Not found in resume.tex: ${m}`),
  };
}

export function generateSmartFallback(req: GenerateEmailRequest, fallbackReason?: string) {
  const candidateName = req.senderName || '[Your Name]';
  const recipientName = req.recipientName || (req.mode === 'recruiter' ? 'Hiring Team' : 'there');
  const company = req.companyName || 'your team';
  const rawRole = req.jobTitle?.trim();
  const role = rawRole || 'SDE Intern';
  const rolePhrase = rawRole ? `the ${rawRole} opening` : 'the engineering opening';
  const match = computeResumeJdMatch(req);
  const matchedSnippet =
    match.matched.length > 0
      ? `My hands-on experience with ${match.matched.slice(0, 4).join(', ')} directly supports what your team is building.`
      : `Based on the role requirements, my background in backend systems, REST APIs, and production performance optimization aligns well.`;

  const projectProofLine = req.matchedProject
    ? ` Feel free to glance at ${req.matchedProject.name} (${req.matchedProject.url}) for relevant production code.`
    : '';

  const stackTag = match.matched.length > 0 ? match.matched.slice(0, 3).join(', ') : 'Node.js, React, PostgreSQL';
  const defaultWhatsappPitch = `Hi${req.recipientName ? ` ${req.recipientName}` : ''}, I'm ${candidateName} — saw ${company}'s post for ${role}. I'm seeking an SDE Intern role and have hands-on experience in ${stackTag}. Sharing my resume PDF here—would love to connect!`;
  const rawLinkedinNote = `Hi${req.recipientName ? ` ${req.recipientName}` : ''}, saw ${company}'s ${role} post. I build with ${stackTag} & would love to connect regarding an SDE Intern opportunity!`;
  const defaultLinkedinNote = rawLinkedinNote.length > 290 ? `${rawLinkedinNote.slice(0, 287)}...` : rawLinkedinNote;

  const pivotIntro = req.isInternPivot
    ? `I saw ${rolePhrase} at ${company}. While that posting targets a full-time engineer, I'm actively seeking a 3–6 month SDE Intern (or Intern-to-FTE) role and can contribute immediately on your stack.`
    : req.connectionContext
      ? `${req.connectionContext} `
      : `I noticed ${rolePhrase} at ${company} and wanted to reach out directly.`;

  const baseHighlights =
    match.matched.length > 0
      ? [
          `Matched ${match.matched.length} JD skills (${match.matched.slice(0, 5).join(', ')})`,
          req.isInternPivot
            ? `Intern-to-FTE pitch tailored around ${role} at ${company}`
            : `Tailored hook for ${role} at ${company}`,
          `Concise length built for quick scanning`,
        ]
      : [
          req.isInternPivot
            ? `Positions for SDE Intern / trial sprint around ${role}`
            : `Directly addresses ${role} opening at ${company}`,
          `Zero fluff or robotic filler sentences`,
        ];

  if (req.mode === 'referral') {
    const contextNote = req.connectionContext ? `${req.connectionContext} ` : '';
    return {
      subject: `Quick question re: ${role} at ${company}`,
      suggestedSubjectAlternatives: [
        `Connecting re: ${company}'s ${role} opening`,
        `Question about engineering at ${company} / ${role}`,
      ],
      body: `Hi ${recipientName},

${contextNote}I noticed the ${role} opening at ${company} and wanted to reach out directly.

${matchedSnippet} Would you be open to a quick 5-10 minute chat about the team, or if you feel it's a fit, submitting an internal referral?

I've attached my resume for quick context. Appreciate your time!

Best regards,
${candidateName}`,
      matchHighlights: baseHighlights,
      matchScore: match.score,
      missingSkills: match.missing,
      followUpPreview: `Hi ${recipientName}, just checking if you had a moment to see my note regarding the ${role} role?`,
      whatsappPitch: defaultWhatsappPitch,
      linkedinNote: defaultLinkedinNote,
      isMockFallback: true,
      fallbackReason,
    };
  }

  if (req.mode === 'hiring_manager') {
    const isFounder = req.recipientRoleType === 'founder_cto';
    return {
      subject: req.isInternPivot
        ? `SDE Intern / Trial Sprint (re: ${role}) - ${candidateName}`
        : `${role} - ${candidateName} (${company})`,
      suggestedSubjectAlternatives: req.isInternPivot
        ? [
            `SDE Intern for ${company} (available immediately)`,
            `${candidateName} — SDE Intern inquiry re: ${role}`,
          ]
        : [
            `Re: ${role} & backend systems at ${company}`,
            `${candidateName} - ${role} application`,
          ],
      body: `Hi ${recipientName},

${pivotIntro}

${matchedSnippet}${projectProofLine}${isFounder ? ' Happy to jump onto real tickets or a quick trial sprint so you can see my shipping speed firsthand.' : ' I enjoy diving into high-throughput architecture, eliminating latency bottlenecks, and shipping reliable production code.'}

I've attached my resume—would you be open to a quick 10-minute chat this week if there's room for an SDE Intern?

Best,
${candidateName}`,
      matchHighlights: baseHighlights,
      matchScore: match.score,
      missingSkills: match.missing,
      followUpPreview: req.isInternPivot
        ? `Hi ${recipientName}, quick follow-up—happy to take on a small engineering task or 1-week trial around ${company}'s stack if you're open to an SDE Intern.`
        : `Hi ${recipientName}, bumping this briefly in case it got buried. Still very interested in the ${role} role at ${company}!`,
      whatsappPitch: defaultWhatsappPitch,
      linkedinNote: defaultLinkedinNote,
      isMockFallback: true,
      fallbackReason,
    };
  }

  if (req.mode === 'follow_up') {
    return {
      subject: `Re: ${role} inquiry - ${candidateName}`,
      suggestedSubjectAlternatives: [
        `Following up on ${role} at ${company}`,
        `Quick check-in re: ${candidateName} (${role})`,
      ],
      body: `Hi ${recipientName},

Following up briefly on my earlier note regarding ${rolePhrase} at ${company}. I remain very interested in the opportunity to contribute to your engineering team.

If the role is still open, I'd love to connect for a quick call this week.

Best,
${candidateName}`,
      matchHighlights: [
        `Under 60 words, respectful and easy to reply to on mobile`,
        `Keeps the email thread warm without pressure`,
      ],
      matchScore: match.score,
      missingSkills: match.missing,
      followUpPreview: `Ready to send 4-5 business days after your initial outreach.`,
      whatsappPitch: defaultWhatsappPitch,
      linkedinNote: defaultLinkedinNote,
      isMockFallback: true,
      fallbackReason,
    };
  }

  // Default: Recruiter mode
  return {
    subject: req.isInternPivot
      ? `SDE Intern Inquiry (re: ${role}) - ${candidateName}`
      : rawRole
        ? `Application for ${rawRole} - ${candidateName}`
        : `Application for SDE Intern - ${candidateName}`,
    suggestedSubjectAlternatives: req.isInternPivot
      ? [
          `${candidateName} - SDE Intern / Intern-to-FTE (${company})`,
          `Re: ${role} — Open to an SDE Intern? (${candidateName})`,
        ]
      : [
          `${candidateName} - ${role} candidate (${company})`,
          `${role} application: ${candidateName}`,
        ],
    body: `Hi ${recipientName},

${pivotIntro}

${matchedSnippet}${projectProofLine}

I've attached my resume with project and internship details.${req.isInternPivot ? ' Even if an intern role is not formally listed yet, would you be open to keeping me in mind or having a quick 10-minute chat?' : ' Are you open to a brief 10-minute screening call this week to see if my background fits what your team needs?'}

Best regards,
${candidateName}`,
    matchHighlights: baseHighlights,
    matchScore: match.score,
    missingSkills: match.missing,
    followUpPreview: req.isInternPivot
      ? `Hi ${recipientName}, following up briefly—I'm available immediately for a 3–6 month SDE Intern sprint if ${company} has any bandwidth.`
      : `Hi ${recipientName}, just following up on the ${role} opening at ${company}. Let me know if you need any additional details!`,
    whatsappPitch: defaultWhatsappPitch,
    linkedinNote: defaultLinkedinNote,
    isMockFallback: true,
    fallbackReason,
  };
}
