import { InterviewPrepBrief, MatchedProject } from '@/types';
import { generateGeminiJsonText } from './gemini-client';
import { extractProfileFromLatex } from './latex';
import { rankMatchingProjects } from './project-matcher';
import { readMasterTex } from './storage';

export async function generateInterviewPrepBrief(params: {
  companyName: string;
  jobTitle: string;
  jobDescription?: string;
  resumeText?: string;
  apiKey?: string;
}): Promise<InterviewPrepBrief> {
  const company = params.companyName?.trim() || 'Target Company';
  const role = params.jobTitle?.trim() || 'SDE Intern';
  const jd = params.jobDescription?.trim() || '';

  const masterTex = await readMasterTex();
  const resumeSummary = params.resumeText?.trim() || extractProfileFromLatex(masterTex).plainText;
  const matchedProjects: MatchedProject[] = rankMatchingProjects(masterTex, jd, role).slice(0, 2);

  const apiKey = params.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();

  if (apiKey) {
    try {
      const { text: raw } = await generateGeminiJsonText({
        apiKey,
        systemInstruction:
          'You are a senior staff engineer preparing an SDE Intern candidate for an interview. Ground all talking points strictly in the candidate resume provided—never invent metrics or experience. Return valid JSON only.',
        contents: `Prepare a sharp interview prep brief for:
Company: ${company}
Role: ${role}

Job Description / Context:
"""
${jd || 'General SDE Intern / Full-Stack / Backend software engineering role.'}
"""

Candidate Resume:
"""
${resumeSummary}
"""

Return JSON with this exact schema:
{
  "overview": "2-sentence positioning strategy for an SDE Intern / Intern-to-FTE interview at ${company}",
  "talkingPoints": [
    "Concrete project/internship bullet to bring up first with metric/architecture",
    "Second talking point bridging resume experience to ${company}'s stack",
    "Third talking point showing ownership and shipping speed"
  ],
  "likelyQuestions": [
    { "question": "Technical or system-design question tied to the JD + candidate's projects", "angle": "How to answer using candidate's actual resume experience" }
  ],
  "questionsToAsk": [
    "Smart engineering question to ask the founder/interviewer about ${company}'s stack or 30-day intern onboarding"
  ]
}`,
        temperature: 0.4,
      });

      const cleanJson = raw.replace(/```json/g, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(cleanJson) as Partial<InterviewPrepBrief>;
      if (parsed.overview && Array.isArray(parsed.talkingPoints)) {
        return {
          companyName: company,
          jobTitle: role,
          overview: parsed.overview,
          talkingPoints: parsed.talkingPoints.slice(0, 5),
          likelyQuestions: (parsed.likelyQuestions || []).slice(0, 5),
          questionsToAsk: (parsed.questionsToAsk || []).slice(0, 4),
          matchedProjects,
          usedFallback: false,
        };
      }
    } catch (err) {
      console.warn('Gemini interview prep failed, using structured fallback:', err);
    }
  }

  const topProj = matchedProjects[0];
  return {
    companyName: company,
    jobTitle: role,
    overview: `Position yourself as an immediately productive SDE Intern for ${company} (${role}) by walking through ${topProj ? topProj.name : 'your production distributed systems projects'} first, emphasizing low-latency backend design and end-to-end ownership.`,
    talkingPoints: [
      topProj
        ? `Lead with ${topProj.name} (${topProj.url}) — walk through ${topProj.highlight}`
        : 'Lead with your distributed architecture work (BullMQ, Redis, PostgreSQL, Docker) and CreditSea SDE Intern React/Redux work.',
      'Highlight your frontend-to-backend debugging experience at CreditSea (deduplicating requests with React Query / Redux Toolkit).',
      'Propose a concrete first-week onboarding mindset: shipping small scoped PRs cleanly with observability and tests.',
    ],
    likelyQuestions: [
      {
        question: 'Walk me through the hardest scalability or concurrency challenge in your projects.',
        angle:
          'Walk through ChallengX (BullMQ + Redis Pub/Sub + isolated Docker judge) or Payment Engine (Transactional Outbox + idempotency + Kafka DLQs).',
      },
      {
        question: `Why are you interested in an SDE Intern role at ${company}?`,
        angle: `Reference their stack in the ${role} posting and explain how your existing projects overlap with what their engineers are shipping today.`,
      },
      {
        question: 'How do you handle failures, retries, and duplicate requests in production APIs?',
        angle:
          'Explain idempotency keys, Redis distributed locks, PostgreSQL transactions, and exponential backoff from Enterprise Payment Engine.',
      },
    ],
    questionsToAsk: [
      `What does a high-impact first 30 days look like for an SDE Intern joining ${company}'s team?`,
      'What is the biggest performance or reliability bottleneck the engineering team is tackling this quarter?',
      'How do interns typically collaborate with senior engineers on architecture reviews and production deployments?',
    ],
    matchedProjects,
    usedFallback: true,
  };
}
