import { BULLET_VAGUE_PATTERNS, CADS_ACTION_VERBS } from './constants';

export interface BulletReviewResult {
  hasStrongActionVerb: boolean;
  hasSpecificContribution: boolean;
  hasToolOrMethod: boolean;
  hasObservableResult: boolean;
  hasQuantitativeEvidence: boolean;
  tenseMatchesRole: boolean;
  isConcise: boolean;
  weakPhraseMatches: Array<{ phrase: string; suggestion: string }>;
  suggestions: string[];
  level: 'strong' | 'good' | 'needs_work';
}

const STRONG_PAST_VERBS = new Set([
  'built', 'designed', 'tested', 'analyzed', 'analysed', 'installed', 'programmed',
  'maintained', 'improved', 'organized', 'organised', 'led', 'presented', 'trained',
  'reduced', 'increased', 'developed', 'implemented', 'created', 'automated',
  'evaluated', 'benchmarked', 'measured', 'configured', 'calibrated', 'resolved',
  'carried', 'performed', 'fabricated', 'modeled', 'modelled', 'simulated',
  'drafted', 'authored', 'coauthored', 'deployed', 'migrated', 'integrated',
  'refactored', 'validated', 'verified', 'documented', 'coordinated', 'delivered',
  'produced', 'inspected', 'diagnosed', 'troubleshot', 'machined', 'wired',
  'prototyped', 'compared', 'achieved', 'cut', 'streamlined', 'prepared', 'audited',
  'completed', 'used', 'applied', 'generated', 'reproduced', 'engineered', 'optimized',
  'optimised', 'launched', 'published', 'architected', 'selected', 'configured',
]);

const STRONG_PRESENT_VERBS = new Set([
  'build', 'design', 'test', 'analyze', 'analyse', 'install', 'program',
  'maintain', 'improve', 'organize', 'organise', 'lead', 'present', 'train',
  'reduce', 'increase', 'develop', 'implement', 'create', 'automate',
  'evaluate', 'benchmark', 'measure', 'configure', 'calibrate', 'resolve',
  'carry', 'perform', 'fabricate', 'model', 'simulate', 'draft', 'author',
  'deploy', 'migrate', 'integrate', 'refactor', 'validate', 'verify', 'document',
  'coordinate', 'deliver', 'produce', 'inspect', 'diagnose', 'troubleshoot',
  'prototype', 'compare', 'achieve', 'cut', 'streamline', 'prepare', 'audit',
  'complete', 'use', 'apply', 'generate', 'reproduce', 'engineer', 'optimize',
  'optimise', 'launch', 'publish', 'architect',
]);

const SPECIALIZED_TECH_RE =
  /\b(?:Python|SQL|C\+\+|C#|Java|JavaScript|TypeScript|Rust|Go|R\b|PyTorch|TensorFlow|Keras|scikit-learn|NumPy|pandas|SciPy|Hugging\s+Face|Transformers|DistilBERT|BERT|DINOv2|ResNet|YOLO|OpenCV|LangGraph|LangChain|FastMCP|MCP|Groq|OpenAI\s+Agents\s+SDK|OpenAI|Llama|Qwen|RAG|INT8|FP32|LoRA|PostgreSQL|pgvector|MySQL|MongoDB|Redis|ChromaDB|FAISS|Pinecone|SQLite|FastAPI|Django|Flask|React|Next\.js|Node\.js|Express|Tailwind|Vite|Docker|Kubernetes|Terraform|Ansible|AWS|Azure|GCP|Git|GitHub\s+Actions|CI\/CD|Linux|Bash|Streamlit|Gradio|Power\s+BI|Tableau|Excel|Oracle\s+Simphony|Simphony|POS\s+terminals?|SAP|Salesforce|MATLAB|Simulink|SolidWorks|AutoCAD|ANSYS|PLC|SCADA|Arduino|STM32|ESP32|FPGA|Verilog|VHDL|ROS2?|Illustrator|Photoshop|Figma|InDesign|Blender|Revit|pytest|Vitest|Playwright|Jest|Selenium|Spark|Airflow|Kafka|dbt|MLflow|Weights\s*&\s*Biases|CAD|CNC|oscilloscope|multimeter|helpdesk|selective\s+routing|hybrid\s+retrieval|quantization|quantisation|handcrafted\s+features|predictive\s+models?|regression|simulation|benchmark|checklist|maintenance\s+logs?)\b/i;

const METHOD_PHRASE_RE =
  /\b(?:using|with|via|through|in|by)\s+(?:[A-Z][A-Za-z0-9#+./-]{1,}|[a-z]+(?:-[a-z0-9]+)+|(?:a|an|the)\s+[A-Za-z0-9#+./-]+\s+(?:pipeline|framework|model|algorithm|script|tool|system|workflow|library|database|terminal|sensor|circuit|dashboard|checklist|routing|retrieval))\b/;

const QUALITATIVE_OUTCOME_RE =
  /\b(?:reducing|reduced|to\s+reduce|cutting|cut|increasing|increased|to\s+increase|improving|improved|to\s+improve|achieving|achieved|earning|earned|growing|grew|keeping|kept|enabling|enabled|to\s+enable|saving|saved|preventing|prevented|eliminating|eliminated|adopted|delivered|deployed|published|selected|ranked|resulting\s+in|so\s+that|allowing|streamlining|resolved\s+(?:hardware|software|system|network|production|customer|technical|recurring|integration|deployment)[\w\s]{0,24}(?:issues?|bugs?|faults?|errors?|incidents?)|generated\s+[\w\s]{0,24}(?:configurations?|plans?|reports?|dashboards?|deployments?|outputs?)|delivered\s+[\w\s]{0,24}(?:terminals?|systems?|pipelines?|applications?|models?|dashboards?|reports?)|maintained\s+[\w\s]{0,24}(?:accuracy|precision|recall|f1|rating|uptime|performance|throughput|reliability)|maintaining\s+[\w\s]{0,24}(?:accuracy|precision|recall|f1|rating|uptime|performance|throughput|reliability|\d)|passed\s+(?:all\s+)?(?:\d+\s+)?(?:unit|integration|end-to-end|regression|automated)?\s*tests?|produced\s+no\s+(?:fabricated|hallucinated|invalid|failed)|automated\s+[\w\s]{0,24}(?:workflows?|tasks?|processes?|monitoring|execution|testing|reporting)|reproduced\s+[\w\s]{0,24}(?:predictions?|results?|benchmarks?|baselines?)|completed\s+(?:\d+|two|three|four|five|six|seven|eight|nine|ten|\d+\+)\s+[\w\s]{0,24}(?:projects?|assignments?|programs?|deployments?|audits?|labs?)|while\s+(?:maintaining|training|preserving|ensuring|achieving)|versus\s+\d|out\s+of\s+\d|under\s+\d|within\s+\d|across\s+\d)\b/i;

/**
 * Strip digits that belong to years, course codes, software versions, or model/tech names
 * so they are NOT falsely counted as measurable results.
 */
function stripNonResultDigits(text: string): string {
  return text
    // Years (1980–2039)
    .replace(/\b(?:19[89]\d|20[0-3]\d)\b/g, ' ')
    // Version numbers (v2, v2.0.1, Python 3.12, Node 22)
    .replace(/\bv\d+(?:\.\d+)*\b/gi, ' ')
    .replace(/\b(?:Python|Node(?:\.js)?|React|PostgreSQL|Ubuntu|Windows|Java|C\+\+|HTTP|TLS|ROS|YOLOv?)\s*\d+(?:\.\d+)*\b/gi, ' ')
    // Known tech/model identifiers containing digits (DINOv2, INT8, FP32, GPT-4, Qwen3, S3, EC2, etc.)
    .replace(/\b(?:DINOv\d+|INT\d+|FP\d+|BF\d+|GPT-?\d+(?:\.\d+)?|Qwen\d+(?:\.\d+)?|Llama-?\d+(?:\.\d+)?|STM\d+|ESP\d+|C\+\+\d+|2D|3D|4G|5G|S3|EC2|B2B|B2C|CEFR\s*[A-C]\d)\b/gi, ' ')
    // Course codes (CS101, AI-302, EE 204)
    .replace(/\b[A-Z]{2,5}[- ]?\d{3,4}[A-Z]?\b/g, ' ');
}

const QUANT_RESULT_RE =
  /\b\d+(?:[.,]\d+)?\s*(?:%|×|x\b|ms\b|s\b|sec\b|min\b|hours?\b|hrs?\b|days?\b|weeks?\b|months?\b|star\b|stars?\b|cases?\b|queries\b|tests?\b|machines?\b|terminals?\b|tickets?\b|users?\b|clients?\b|students?\b|teams?\b|classes?\b|projects?\b|samples?\b|rows?\b|records?\b|disagreements?\b|f1\b|micro-f1\b|macro-f1\b|accuracy\b|hit@\d+\b|mrr@\d+\b|ndcg@\d+\b|fps\b|k\b|m\b)|\b(?:0\.\d{2,4}|\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?)\b/i;

export function reviewBulletHeuristic(
  rawBullet: string,
  options?: { isCurrentRole?: boolean },
): BulletReviewResult {
  const text = rawBullet.trim();
  if (!text) {
    return {
      hasStrongActionVerb: false,
      hasSpecificContribution: false,
      hasToolOrMethod: false,
      hasObservableResult: false,
      hasQuantitativeEvidence: false,
      tenseMatchesRole: true,
      isConcise: true,
      weakPhraseMatches: [],
      suggestions: [],
      level: 'needs_work',
    };
  }

  const words = text.split(/\s+/).filter(Boolean);
  const firstWord = (words[0] ?? '').replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '').toLowerCase();
  const isCurrent = Boolean(options?.isCurrentRole);

  const isPastVerb =
    STRONG_PAST_VERBS.has(firstWord) ||
    (/^[a-z]{3,}ed$/.test(firstWord) &&
      firstWord !== 'assisted' &&
      firstWord !== 'helped' &&
      firstWord !== 'worked' &&
      firstWord !== 'participated');
  const isPresentVerb = STRONG_PRESENT_VERBS.has(firstWord);
  const hasStrongActionVerb = isPastVerb || isPresentVerb;

  const weakPhraseMatches = BULLET_VAGUE_PATTERNS.filter((p) => p.pattern.test(text)).map((p) => ({
    phrase: p.phrase,
    suggestion: p.suggestion,
  }));

  const hasSpecificContribution = words.length >= 6 && weakPhraseMatches.length === 0;
  const hasToolOrMethod = SPECIALIZED_TECH_RE.test(text) || METHOD_PHRASE_RE.test(text);

  const strippedForQuant = stripNonResultDigits(text);
  const hasQuantitativeEvidence = QUANT_RESULT_RE.test(strippedForQuant);
  const hasObservableResult = QUALITATIVE_OUTCOME_RE.test(text) || hasQuantitativeEvidence;
  const isConcise = words.length <= 32 && text.length <= 220;

  let tenseMatchesRole = true;
  if (isCurrent && isPastVerb && !isPresentVerb) {
    tenseMatchesRole = false;
  } else if (!isCurrent && isPresentVerb && !isPastVerb) {
    tenseMatchesRole = false;
  }

  const suggestions: string[] = [];
  for (const m of weakPhraseMatches) {
    suggestions.push(`Avoid "${m.phrase}": ${m.suggestion}`);
  }
  if (!hasStrongActionVerb) {
    suggestions.push(
      `Start with a strong action verb (e.g., ${CADS_ACTION_VERBS.slice(0, 6).join(', ')}).`,
    );
  }
  if (!tenseMatchesRole) {
    suggestions.push(
      isCurrent
        ? 'This is a current role—CADS recommends present tense (e.g., "Build", "Maintain", "Analyze").'
        : 'This is a completed role or project—CADS recommends past tense (e.g., "Built", "Maintained", "Analyzed").',
    );
  }
  if (!hasToolOrMethod) {
    suggestions.push(
      'Name the specific tool, software, equipment, or method you used where relevant.',
    );
  }
  if (!hasObservableResult) {
    suggestions.push(
      'Add an observable result or concrete deliverable (qualitative outcomes are fine when numbers were not measured; never invent metrics).',
    );
  }
  if (!isConcise) {
    suggestions.push(
      `This bullet is ${words.length} words—consider tightening it to 1–2 crisp lines for faster scanning.`,
    );
  }

  let level: BulletReviewResult['level'] = 'needs_work';
  if (
    hasStrongActionVerb &&
    weakPhraseMatches.length === 0 &&
    hasToolOrMethod &&
    hasObservableResult &&
    tenseMatchesRole &&
    isConcise
  ) {
    level = 'strong';
  } else if (
    hasStrongActionVerb &&
    weakPhraseMatches.length === 0 &&
    (hasToolOrMethod || hasObservableResult)
  ) {
    level = 'good';
  }

  return {
    hasStrongActionVerb,
    hasSpecificContribution,
    hasToolOrMethod,
    hasObservableResult,
    hasQuantitativeEvidence,
    tenseMatchesRole,
    isConcise,
    weakPhraseMatches,
    suggestions,
    level,
  };
}
