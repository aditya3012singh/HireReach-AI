import { MatchedProject } from '@/types';

interface ParsedLatexProject {
  name: string;
  url: string;
  bullets: string[];
  rawBlock: string;
}

const KNOWN_STACK_TERMS = [
  'TypeScript',
  'JavaScript',
  'React',
  'Next.js',
  'Node.js',
  'PostgreSQL',
  'SQL',
  'Redis',
  'Kafka',
  'RabbitMQ',
  'BullMQ',
  'Docker',
  'gRPC',
  'Socket.IO',
  'Prisma',
  'MongoDB',
  'Express',
  'Microservices',
  'Pub/Sub',
  'Idempotency',
  'Prometheus',
  'OAuth',
  'JWT',
];

function stripLatexFormatting(text: string): string {
  return text
    .replace(/\\href\{[^}]+\}\{([^}]+)\}/g, '$1')
    .replace(/\\(?:textbf|textit|texttt|emph)\{([^}]+)\}/g, '$1')
    .replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractProjectsFromLatex(tex: string): ParsedLatexProject[] {
  if (!tex) return [];
  const sectionMatch = tex.match(/\\section\{Projects\}([\s\S]*?)(?:\\section\{|\\end\{document\})/i);
  const block = sectionMatch?.[1] || tex;

  const projectChunks = block.split(/(?=\\textbf\{[^}]+\}\s*(?:\\hfill|\n))/g);
  const projects: ParsedLatexProject[] = [];

  for (const chunk of projectChunks) {
    const titleMatch = chunk.match(/\\textbf\{([^}]+)\}/);
    const urlMatch = chunk.match(/\\href\{(https?:\/\/[^}]+)\}/);
    if (!titleMatch?.[1] || !urlMatch?.[1]) continue;

    const bulletMatches = Array.from(chunk.matchAll(/\\item\s+([^\n]+)/g)).map((m) =>
      stripLatexFormatting(m[1] || '')
    );

    if (bulletMatches.length === 0) continue;

    projects.push({
      name: stripLatexFormatting(titleMatch[1]).replace(/--/g, '—'),
      url: urlMatch[1].trim(),
      bullets: bulletMatches,
      rawBlock: stripLatexFormatting(chunk),
    });
  }

  return projects;
}

export function rankMatchingProjects(
  masterTex: string,
  jobDescription: string,
  jobTitle = ''
): MatchedProject[] {
  const projects = extractProjectsFromLatex(masterTex);
  if (projects.length === 0) return [];

  const jdLower = `${jobTitle} ${jobDescription}`.toLowerCase();

  const scored = projects.map((proj) => {
    const projLower = `${proj.name} ${proj.bullets.join(' ')}`.toLowerCase();
    const matchedSkills: string[] = [];

    for (const term of KNOWN_STACK_TERMS) {
      const normalized = term.toLowerCase();
      const alt = normalized.replace(/\./g, '');
      const inJd = jdLower.includes(normalized) || jdLower.includes(alt);
      const inProj = projLower.includes(normalized) || projLower.includes(alt);
      if (inJd && inProj) {
        matchedSkills.push(term);
      }
    }

    // Also reward backend/realtime/frontend track affinity
    let bonus = 0;
    if (/(backend|distributed|system|api|payment|queue|async)/i.test(jdLower) && /(outbox|kafka|grpc|docker|bullmq|cli)/i.test(projLower)) {
      bonus += 1;
    }
    if (/(react|frontend|full[\s-]?stack|socket|real[\s-]?time)/i.test(jdLower) && /(react|socket|challengx)/i.test(projLower)) {
      bonus += 1;
    }

    return {
      project: proj,
      matchedSkills,
      score: matchedSkills.length * 3 + bonus,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored.map(({ project, matchedSkills }) => ({
    name: project.name,
    url: project.url,
    matchedSkills,
    highlight: project.bullets[0] || project.name,
  }));
}

export function findBestMatchingProject(
  masterTex: string,
  jobDescription: string,
  jobTitle = ''
): MatchedProject | undefined {
  const ranked = rankMatchingProjects(masterTex, jobDescription, jobTitle);
  return ranked[0];
}
