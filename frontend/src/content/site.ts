/**
 * Every piece of copy on the site, taken from Dhruv's resume
 * (public/Dhruv_Kotegaonkar_CV.pdf). Edit here, not in the components.
 *
 * The voice agent has its own copy of these facts in
 * backend/src/agent/agent.config.ts: keep the two in step.
 */

export const identity = {
  name: "Dhruv Kotegaonkar",
  handle: "dhruv",
  role: "Full-Stack Software Engineer",
  focus: "real-time voice AI",
  location: "Thane, Mumbai, India",
  timeZone: "Asia/Kolkata",
  email: "dhruvpkotegaonkar@gmail.com",
  github: "https://github.com/dkotegaonkar",
  linkedin: "https://www.linkedin.com/in/dhruv-kotegaonkar-56369a22b/",
  resumeUrl: "/Dhruv_Kotegaonkar_CV.pdf",
  summary:
    "Full-stack software engineer with 1+ year of experience shipping production AI platforms for enterprise clients. Core contributor to mple.ai, an AI sales-training and learning platform, building across its Next.js learner app, React admin console and NestJS backend. I work on real-time voice AI, WebSocket audio streaming, messaging and telephony integrations, and GCP/AWS infrastructure, with hands-on ISO 27001, ISO 27017 and SOC 2 compliance work.",
} as const;

/** The editor tabs at the top double as the site's navigation. */
export const nav = [
  { id: "top", file: "README.md", label: "Home" },
  { id: "experience", file: "experience.log", label: "Experience" },
  { id: "projects", file: "projects/", label: "Projects" },
  { id: "skills", file: "skills.json", label: "Skills" },
  { id: "contact", file: "contact.sh", label: "Contact" },
] as const;

/** Headline numbers, each straight from a resume bullet. */
export const metrics = [
  {
    value: "3s → <400ms",
    label: "AI call setup time",
    note: "parallel Gemini Live session pre-warming",
  },
  {
    value: "<500ms",
    label: "voice round trip",
    note: "browser audio pipeline, no mic/playback conflicts",
  },
  {
    value: "2 products",
    label: "on one session service",
    note: "auth, VAD, audio streaming, tool calling",
  },
  {
    value: "6 services",
    label: "moved to GitHub Actions",
    note: "keyless deploys via Workload Identity Federation",
  },
] as const;

export type Role = {
  company: string;
  title: string;
  place: string;
  start: string;
  end: string;
  current?: boolean;
  points: string[];
};

export const experience: Role[] = [
  {
    company: "Mple.AI",
    title: "Software Engineer",
    place: "Mumbai, India",
    start: "Sep 2025",
    end: "Present",
    current: true,
    points: [
      "Designed and built an outbound AI voice calling platform by integrating Google Vertex AI Gemini Live with cloud telephony, cutting average call setup from about 3 seconds to under 400 milliseconds with parallel session pre-warming.",
      "Built a reusable Node.js Gemini Live session service (authentication, voice activity detection, audio streaming, tool calling) adopted by two products, plus a browser audio pipeline with sub-500ms round trip that eliminated mic/playback conflicts.",
      "Led VAPT remediation: Redis-backed rate limiting on OTP and sign-in, MFA via SMS/WhatsApp OTP, password expiry and keyless Cloud Run service identities. Migrated CI/CD for six services to GitHub Actions with Workload Identity Federation.",
      "Contributed to ISO 27001:2022, ISO 27017 and SOC 2 audits, managing evidence in Scrut; ran vendor risk assessments for AWS, GCP and MongoDB Atlas and answered enterprise security questionnaires.",
    ],
  },
  {
    company: "Benchmark IT Solutions",
    title: "DevOps Trainee",
    place: "Pune, India",
    start: "Jan 2025",
    end: "May 2025",
    points: [
      "Built and maintained CI/CD pipelines in GitHub Actions to automate testing and deployment; containerized applications with Docker and deployed them to Google Cloud Run in an enterprise environment.",
    ],
  },
  {
    company: "Digilytics Systems LLP",
    title: "Full-Stack Development Intern",
    place: "Pune, India (Remote)",
    start: "Jul 2024",
    end: "Jan 2025",
    points: [
      "Developed a scheduling web app with appointment booking and calendar integration in React, Firebase Firestore and Material-UI, working in agile sprints over a 6-month engagement.",
    ],
  },
];

export type Project = {
  slug: string;
  /** Developer view: written like a directory name. */
  title: string;
  /** Professional view: the plain name. */
  name: string;
  kind: string;
  period: string;
  blurb: string;
  stack: string[];
  /** Feature list, rendered as the project's "files". */
  features?: { name: string; title: string; text: string }[];
  href?: string;
  repo?: string;
  live?: boolean;
};

export const projects: Project[] = [
  {
    slug: "mple-ai",
    title: "mple.ai",
    name: "mple.ai",
    kind: "AI sales training & learning platform",
    period: "Sep 2025 – Present",
    blurb:
      "Enterprise platform that companies use to train sales teams with AI role-play, AI-made courses and WhatsApp learning.",
    stack: ["Next.js", "NestJS", "MongoDB", "Redis", "GCP", "AWS"],
    live: true,
    href: "https://mple.ai",
    features: [
      {
        name: "ai-roleplay",
        title: "AI sales role-play",
        text: "Sales reps talk live with an AI customer shown as a real-time video avatar (Gemini Live, Azure speech, open-source avatar model on serverless GPUs) in 15+ Indian and global languages.",
      },
      {
        name: "presentation-generator",
        title: "AI presentation generator",
        text: "Turns a topic or document into a narrated training presentation (Claude for content, Gemini TTS for voice-over) with translation and a built-in Q&A assistant; long video renders run as background jobs on Cloud Run.",
      },
      {
        name: "whatsapp-learning",
        title: "WhatsApp learning & messaging",
        text: "Quizzes inside the chat; all WhatsApp messaging unified into one service on the latest Meta API, with opt-in/opt-out compliance, QR codes that start an AI call, bulk sending and a delivery dashboard.",
      },
      {
        name: "enterprise-sso",
        title: "Login & enterprise single sign-on",
        text: "AWS Cognito as the identity provider, including SAML single sign-on for client companies, with JWT verification and token refresh in the NestJS backend.",
      },
      {
        name: "admin-dashboards",
        title: "Admin dashboards & reporting",
        text: "Team progress and adoption reports, an AI usage and billing dashboard, an admin audit log, SCORM course support, and bulk onboarding and assignment tools.",
      },
      {
        name: "ai-reporting-assistant",
        title: "AI reporting assistant",
        text: "Team project: set up the deployment pipeline and product analytics for an AI assistant that turns plain-English questions into Excel reports, charts and slide decks.",
      },
    ],
  },
  {
    slug: "portfolio-agent",
    title: "this site's voice agent",
    name: "This site's AI avatar",
    kind: "Real-time talking avatar",
    period: "2026",
    blurb:
      "The avatar at the top of this page. Speak to it and it answers as me: Gemini Live for the conversation, Ditto lip-syncing a single photo on a serverless GPU, and a NestJS gateway on Cloud Run streaming audio and video over one WebSocket, with barge-in.",
    stack: ["Next.js", "NestJS", "Gemini Live", "Ditto", "Modal", "Cloud Run"],
    repo: "https://github.com/dkotegaonkar/portfolio",
    live: true,
  },
  {
    slug: "movie-booking",
    title: "movie-booking-system",
    name: "Movie Booking System",
    kind: "Full-stack cinema ticketing",
    period: "Aug 2023 – Dec 2023",
    blurb:
      "Cinema ticket booking with authentication, seat selection and booking history, deployed on a Linux/Nginx production server.",
    stack: ["React", "Node.js", "Express", "MongoDB", "Nginx"],
    repo: "https://github.com/dkotegaonkar/FSD-Miniproject",
  },
];

/** Rendered as a JSON file, so keys are written the way they'd appear in one. */
export const skills: Record<string, string[]> = {
  languages: ["JavaScript (ES2022+)", "TypeScript", "Python", "C++", "SQL"],
  frontend: [
    "React.js",
    "Next.js",
    "Vite",
    "Redux Toolkit",
    "Zustand",
    "TanStack Query",
    "Tailwind CSS",
    "Material-UI",
    "Three.js / R3F",
    "Web Audio API",
    "AudioWorklet",
    "Socket.IO",
    "PWA",
    "i18next",
  ],
  backend: [
    "Node.js",
    "NestJS",
    "Express.js",
    "FastAPI",
    "Flask",
    "REST APIs",
    "WebSocket (WSS)",
    "Socket.IO Gateway",
    "Swagger",
    "Pino",
  ],
  ai_ml: [
    "LangChain",
    "LangGraph",
    "Vertex AI (Gemini Live, Gemini TTS)",
    "Anthropic Claude",
    "OpenAI GPT-4 / Realtime",
    "Google Chirp STT",
    "Azure Speech",
    "HeyGen Live Avatars",
    "Pipecat",
    "RAG",
    "Vector Embeddings",
  ],
  messaging_telephony: [
    "WhatsApp Business Cloud API",
    "Plivo",
    "Twilio",
    "Firebase Cloud Messaging",
    "Web Push",
    "AWS SES",
    "SMS OTP",
  ],
  cloud_devops: [
    "GCP (Cloud Run, Jobs, Pub/Sub, Cloud Tasks, Scheduler, Storage, Armor)",
    "AWS (S3, CloudFront, Cognito, SQS, Lambda, CloudWatch)",
    "Docker",
    "Kubernetes",
    "GitHub Actions + WIF",
    "Jenkins",
    "Firebase Hosting",
    "PostHog",
  ],
  databases: [
    "MongoDB (Mongoose)",
    "Redis (ioredis)",
    "PostgreSQL",
    "MySQL",
    "Firestore",
  ],
  security: [
    "ISO 27001:2022",
    "ISO 27017",
    "SOC 2 readiness (Scrut)",
    "VAPT remediation",
    "Vendor risk assessment",
    "Security questionnaires",
    "Rate limiting",
    "MFA",
  ],
};

export const education = {
  degree: "B.Tech, Computer Engineering",
  school: "MIT World Peace University (AICTE), Pune",
  period: "Aug 2021 – Aug 2025",
  gpa: "8.89 / 10",
};

export const awards = [
  "Dr. Vishwanath Karad 100% Merit Scholarship: ₹3,10,000 for academic excellence",
  "97.2 percentile in the MHT-CET Engineering Entrance Examination",
];
