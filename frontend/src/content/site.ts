/**
 * Single source of truth for every piece of copy on the site.
 *
 * Anything marked TODO is a placeholder I could not verify — I seeded the
 * skills list from the actual codebases in this workspace, but personal
 * details, employers, dates and project write-ups need your input.
 * Grep for "TODO" to find everything that still needs a pass.
 */

export type Project = {
  slug: string;
  title: string;
  blurb: string;
  /** Short outcome-focused line. Recruiters scan these first. */
  impact: string;
  stack: string[];
  href?: string;
  repo?: string;
  /** Renders a "Live" pill and pins the card to the top of the grid. */
  featured?: boolean;
};

export type SkillGroup = {
  label: string;
  items: string[];
};

export const identity = {
  // TODO: confirm spelling — inferred from your git email + GitHub handle.
  name: "Dhruv Kotegaonkar",
  // TODO: replace with how you actually want to be introduced.
  role: "Full-stack engineer, real-time AI systems",
  tagline:
    "I build conversational AI that runs in production — low-latency voice agents, streaming audio pipelines, and the products around them.",
  location: "India", // TODO: city
  email: "dhruvpkotegaonkar@gmail.com",
  github: "https://github.com/dkotegaonkar",
  linkedin: "", // TODO
  resumeUrl: "", // TODO: drop a PDF in /public and point here
} as const;

export const nav = [
  { label: "Work", href: "#work" },
  { label: "About", href: "#about" },
  { label: "Contact", href: "#contact" },
] as const;

/**
 * Seeded from the stacks actually present in your workspace repos, so this
 * section is accurate as-is. Trim anything you'd rather not be asked about in
 * an interview — a shorter honest list beats a long one.
 */
export const skills: SkillGroup[] = [
  {
    label: "Languages",
    items: ["TypeScript", "JavaScript", "Python", "SQL"],
  },
  {
    label: "Backend",
    items: ["NestJS", "Node.js", "FastAPI", "WebSockets", "REST", "Redis"],
  },
  {
    label: "Frontend",
    items: ["React", "Next.js", "Tailwind CSS", "Material UI"],
  },
  {
    label: "AI / Realtime",
    items: [
      "Gemini Live API",
      "Vertex AI",
      "Streaming audio pipelines",
      "Function calling",
      "RAG",
    ],
  },
  {
    label: "Infrastructure",
    items: ["Docker", "MongoDB", "AWS S3", "Twilio", "Plivo"],
  },
];

export const projects: Project[] = [
  {
    slug: "ai-portfolio-agent",
    title: "This site's voice agent",
    blurb:
      "A real-time conversational agent embedded in this page. Speak to it and it answers as me — streaming audio both directions over a single WebSocket, with barge-in so you can interrupt mid-sentence.",
    impact:
      "Sub-second time-to-first-audio by pre-warming the model session before the connection opens.",
    stack: ["NestJS", "Gemini Live API", "WebSockets", "Twilio", "Next.js"],
    featured: true,
  },
  {
    // TODO: rewrite in your own words, and check what you're allowed to say
    // publicly about employer work before this goes live.
    slug: "voice-agent-platform",
    title: "Production voice-agent platform",
    blurb:
      "Telephony-grade AI calling: bidirectional μ-law audio bridged to a live multimodal model, with interruption handling, session resumption, transcript capture and post-call analysis.",
    impact: "TODO: add a concrete number — call volume, latency, or accuracy.",
    stack: ["NestJS", "Vertex AI", "Plivo", "Twilio", "MongoDB", "Redis"],
  },
  {
    // TODO: replace with a real third project, or delete this entry.
    slug: "placeholder",
    title: "TODO: third project",
    blurb:
      "Pick something you can demo live and talk about in depth. Depth on three projects reads far better than nine thin ones.",
    impact: "TODO",
    stack: ["TODO"],
  },
];

/**
 * Two or three short paragraphs. Written in first person, no corporate voice.
 * TODO: rewrite entirely — this is scaffolding, not your story.
 */
export const about = {
  heading: "About",
  paragraphs: [
    "I work on the unglamorous parts of real-time AI: audio transcoding, interruption handling, session lifecycles, and everything that has to hold together before a voice agent feels like a conversation rather than a demo.",
    "TODO: how you got here — what you studied, what pulled you toward this work.",
    "TODO: what you're looking for next.",
  ],
  /** TODO: swap for a real photo at /public/portrait.jpg */
  portrait: "",
} as const;

export const contact = {
  heading: "Let's talk",
  body: "Open to full-time roles and interesting problems in real-time AI. The fastest way to reach me is the button below — or just talk to the agent on this page.",
} as const;
