import type { CVDraft } from './types';

export type ExamplePresetId = 'mohamed-ai' | 'sara-swe' | 'omar-analytics';

export interface ExamplePresetMeta {
  id: ExamplePresetId;
  label: string;
  studentName: string;
  targetRole: string;
}

export const EXAMPLE_PRESETS: ReadonlyArray<ExamplePresetMeta> = [
  {
    id: 'mohamed-ai',
    label: 'Mohamed Ahmed — Junior AI Engineer',
    studentName: 'Mohamed Ahmed',
    targetRole: 'Junior AI Engineer',
  },
  {
    id: 'sara-swe',
    label: 'Sara Mahmoud — Junior Software Engineer',
    studentName: 'Sara Mahmoud',
    targetRole: 'Junior Software Engineer',
  },
  {
    id: 'omar-analytics',
    label: 'Omar Khaled — Junior Data Analyst (No experience yet)',
    studentName: 'Omar Khaled',
    targetRole: 'Junior Data Analyst',
  },
];

export function createExampleDraft(presetId: ExamplePresetId = 'mohamed-ai'): CVDraft {
  if (presetId === 'sara-swe') {
    return {
      version: 1,
      isExample: true,
      contact: {
        fullName: 'Sara Mahmoud',
        targetRole: 'Junior Software Engineer',
        city: 'Giza',
        country: 'Egypt',
        email: 'sara.mahmoud@example.com',
        phone: '+20 11-0000-0000',
        linkedinUrl: 'https://www.linkedin.com/in/sara-mahmoud-demo',
        githubUrl: 'https://github.com/sara-mahmoud-demo',
        portfolioUrl: 'https://sara-mahmoud-demo.example.com',
        otherLinks: [],
      },
      objective: {
        mode: 'manual',
        text: 'I am a final-year Software Engineering student at Elsewedy University of Technology, applying for Junior Software Engineer roles. During my backend internship, I enjoyed tracing slow SQL queries and writing automated API contract tests that prevented regressions before release. I want to bring that engineering discipline to a product team building dependable web services.',
        builder: {
          targetRole: 'Junior Software Engineer',
          degreeField: 'Software Engineering',
          universityName: 'Elsewedy University of Technology',
          graduationStatus: 'expected',
          graduationDateLabel: 'Jun 2027 (demo)',
          selectedSourceId: 'example-sara-exp-1',
          entryType: 'internship',
          entryTitle: 'Backend Engineering Intern',
          personalContribution: 'traced slow SQL queries and wrote automated API contract tests',
          whatInterestedMe: 'preventing schema regressions before staging deployments',
          measuredResult: '',
          nextRoleContribution: 'building dependable web services',
        },
      },
      education: [
        {
          id: 'example-sara-edu-1',
          degreeName: 'B.Tech in Software Engineering',
          universityName: 'Elsewedy University of Technology (SUTECH)',
          graduationMonth: '06',
          graduationYear: '2027',
          isExpectedGraduation: true,
          gpaStatus: 'above_or_equal_3',
          gpaEarned: '3.72',
          gpaScale: '4.00',
          relevantCoursework: 'Software Architecture, Database Systems, Operating Systems',
          academicActivities: '',
        },
      ],
      noExperienceYet: false,
      experience: [
        {
          id: 'example-sara-exp-1',
          role: 'Backend Engineering Intern',
          organization: 'Nile Tech Solutions (Demo)',
          location: 'Cairo, Egypt',
          startMonth: '07',
          startYear: '2026',
          endMonth: '09',
          endYear: '2026',
          isPresent: false,
          priority: 'key',
          bullets: [
            'Implemented REST endpoints in Node.js and PostgreSQL for student invoice tracking, adding input validation schemas shared across frontend and backend.',
            'Indexed three frequently queried reporting tables and documented execution-plan improvements for the engineering team.',
            'Added automated integration tests covering authentication and pagination edge cases, catching two regression bugs before staging release.',
          ],
        },
      ],
      projects: [
        {
          id: 'example-sara-proj-1',
          title: 'University Lab Equipment Booking System',
          projectType: 'Graduation project',
          completionMonth: '04',
          completionYear: '2026',
          isInProgress: false,
          technologies: 'TypeScript, React, Node.js, PostgreSQL',
          url: 'https://github.com/sara-mahmoud-demo/lab-booking',
          bullets: [
            'Designed the relational schema and booking-conflict transaction checks used to prevent overlapping reservations.',
            'Built an accessible calendar view and role-based approval workflow tested with 20 student volunteers.',
          ],
        },
      ],
      noCertificatesYet: false,
      certificates: [
        {
          id: 'example-sara-cert-1',
          category: 'Hackathon / competition placement',
          name: 'Second place, SUTECH Web Engineering Hackathon',
          organization: 'Elsewedy University of Technology',
          year: '2025',
          credentialUrl: '',
          detail: 'Demo sample year — 2nd of 28 teams',
        },
      ],
      skills: {
        technical: [],
        categories: [
          {
            id: 'example-sara-skill-1',
            name: 'Languages & Web',
            items: ['TypeScript', 'JavaScript', 'React', 'Node.js', 'REST APIs'],
          },
          {
            id: 'example-sara-skill-2',
            name: 'Databases & Tooling',
            items: ['PostgreSQL', 'SQL', 'Git', 'automated API testing'],
          },
        ],
      },
      languages: [
        { id: 'example-sara-lang-1', language: 'Arabic', proficiency: 'Native' },
        { id: 'example-sara-lang-2', language: 'English', proficiency: 'Fluent' },
      ],
      extracurriculars: [
        {
          id: 'example-sara-extra-1',
          role: 'Technical Workshop Lead',
          organization: 'SUTECH Developer Student Club',
          startMonth: '10',
          startYear: '2025',
          endMonth: '05',
          endYear: '2026',
          isPresent: false,
          priority: 'supporting',
          bullets: [
            'Led four hands-on Git and TypeScript workshops for 50+ first-year students with reusable starter repositories.',
          ],
        },
      ],
    };
  }

  if (presetId === 'omar-analytics') {
    return {
      version: 1,
      isExample: true,
      contact: {
        fullName: 'Omar Khaled',
        targetRole: 'Junior Data Analyst',
        city: 'Alexandria',
        country: 'Egypt',
        email: 'omar.khaled@example.com',
        phone: '+20 12-0000-0000',
        linkedinUrl: 'https://www.linkedin.com/in/omar-khaled-demo',
        githubUrl: '',
        portfolioUrl: '',
        otherLinks: [],
      },
      objective: {
        mode: 'manual',
        text: 'I am a final-year Data Science student at Elsewedy University of Technology, applying for Junior Data Analyst roles. While analyzing a multi-year retail sales dataset, I enjoyed cleaning inconsistent SKU records and building cohort retention views that surfaced seasonal drop-offs. I want to contribute to clear, decision-ready reporting and analytics workflows in my first full-time role.',
        builder: {
          targetRole: 'Junior Data Analyst',
          degreeField: 'Data Science',
          universityName: 'Elsewedy University of Technology',
          graduationStatus: 'expected',
          graduationDateLabel: 'Jun 2027 (demo)',
          selectedSourceId: 'example-omar-proj-1',
          entryType: 'project',
          entryTitle: 'Retail Cohort & Inventory Dashboard',
          personalContribution: 'cleaned inconsistent SKU records and built SQL cohort retention queries',
          whatInterestedMe: 'surfacing seasonal drop-offs in a clear dashboard',
          measuredResult: '',
          nextRoleContribution: 'building clear, decision-ready reporting and analytics workflows',
        },
      },
      education: [
        {
          id: 'example-omar-edu-1',
          degreeName: 'B.Tech in Data Science',
          universityName: 'Elsewedy University of Technology (SUTECH)',
          graduationMonth: '06',
          graduationYear: '2027',
          isExpectedGraduation: true,
          gpaStatus: 'above_or_equal_3',
          gpaEarned: '3.45',
          gpaScale: '4.00',
          relevantCoursework: 'Applied Statistics, SQL Databases, Data Visualization',
          academicActivities: '',
        },
      ],
      noExperienceYet: true,
      experience: [],
      projects: [
        {
          id: 'example-omar-proj-1',
          title: 'Retail Cohort & Inventory Dashboard',
          projectType: 'Coursework',
          completionMonth: '02',
          completionYear: '2026',
          isInProgress: false,
          technologies: 'SQL, Python (pandas), Power BI, Excel',
          url: '',
          bullets: [
            'Audited 85,000 synthetic order rows in Python and documented data-cleaning rules for duplicate invoices and missing region codes.',
            'Built SQL cohort-retention views and a Power BI dashboard comparing monthly repeat-purchase rates across product categories.',
          ],
        },
      ],
      noCertificatesYet: true,
      certificates: [],
      skills: {
        technical: [],
        categories: [
          {
            id: 'example-omar-skill-1',
            name: 'Programming & Data',
            items: ['SQL', 'Python', 'pandas', 'Data Cleaning', 'Statistical Analysis'],
          },
          {
            id: 'example-omar-skill-2',
            name: 'BI & Reporting',
            items: ['Power BI', 'Excel'],
          },
        ],
      },
      languages: [
        { id: 'example-omar-lang-1', language: 'Arabic', proficiency: 'Native' },
        { id: 'example-omar-lang-2', language: 'English', proficiency: 'CEFR B2' },
      ],
      extracurriculars: [],
    };
  }

  // Default: Mohamed Ahmed (AI & Data Science)
  return {
    version: 1,
    isExample: true,
    contact: {
      fullName: 'Mohamed Ahmed',
      targetRole: 'Junior AI Engineer',
      city: 'Cairo',
      country: 'Egypt',
      email: 'mohamed.ahmed@example.com',
      phone: '+20 10-0000-0000',
      linkedinUrl: 'https://www.linkedin.com/in/mohamed-ahmed-demo',
      githubUrl: 'https://github.com/mohamed-ahmed-demo',
      portfolioUrl: '',
      otherLinks: [],
    },
    objective: {
      mode: 'manual',
      text: 'I am a final-year AI and Data Science student at Elsewedy University of Technology, applying for Junior AI Engineer roles. While benchmarking DistilBERT, I enjoyed investigating why INT8 improved throughput at one batch size and lost its advantage at another. I want to bring that habit of measuring trade-offs to a team building and deploying machine-learning models.',
      builder: {
        targetRole: 'Junior AI Engineer',
        degreeField: 'AI and Data Science',
        universityName: 'Elsewedy University of Technology',
        graduationStatus: 'expected',
        graduationDateLabel: 'Jun 2027 (demo)',
        selectedSourceId: 'example-proj-distilbert',
        entryType: 'project',
        entryTitle: 'DistilBERT Inference Benchmark',
        personalContribution: 'benchmarked dynamic INT8 against FP32 across batch sizes',
        whatInterestedMe:
          'investigating why INT8 improved throughput at one batch size and lost its advantage at another',
        measuredResult:
          'INT8 reached 5.04× FP32 throughput at batch size 1 and 86% of FP32 throughput at batch size 64',
        nextRoleContribution: 'building and deploying machine-learning models',
      },
    },
    education: [
      {
        id: 'example-edu-1',
        degreeName: 'B.Tech in AI and Data Science',
        universityName: 'Elsewedy University of Technology (SUTECH)',
        graduationMonth: '06',
        graduationYear: '2027',
        isExpectedGraduation: true,
        gpaStatus: 'above_or_equal_3',
        gpaEarned: '3.85',
        gpaScale: '4.30',
        relevantCoursework: '',
        academicActivities: '',
      },
    ],
    noExperienceYet: false,
    experience: [
      {
        id: 'example-exp-1',
        role: 'Freelance Data Science and AI Engineer',
        organization: 'Self-employed',
        location: 'Remote (Demo)',
        startMonth: '01',
        startYear: '2025',
        endMonth: '',
        endYear: '',
        isPresent: true,
        priority: 'supporting',
        bullets: [
          'Built Python data-cleaning and automation scripts for client datasets to streamline recurring reporting workflows.',
          'Prototyped and evaluated machine-learning models for small-scale client AI tasks, documenting trade-offs and setup steps for handover.',
        ],
      },
    ],
    projects: [
      {
        id: 'example-proj-distilbert',
        title: 'DistilBERT Inference Benchmark',
        projectType: 'Independent',
        completionMonth: '03',
        completionYear: '2026',
        isInProgress: false,
        technologies: 'Python, PyTorch, Dynamic INT8 Quantization',
        url: '',
        bullets: [
          'Compared dynamic INT8 and FP32 inference across batch sizes for DistilBERT.',
          'Measured 5.04× FP32 throughput with INT8 at batch size 1 and 86% of FP32 throughput at batch size 64.',
        ],
      },
      {
        id: 'example-proj-eurosat',
        title: 'EuroSAT Land-Cover Classification',
        projectType: 'Research',
        completionMonth: '11',
        completionYear: '2025',
        isInProgress: false,
        technologies: 'Python, PyTorch, DINOv2, scikit-learn',
        url: '',
        bullets: [
          'Compared feature representations across four EuroSAT land-cover classes.',
          'Achieved 0.9613 macro-F1 with DINOv2 features in the project evaluation.',
        ],
      },
    ],
    noCertificatesYet: false,
    certificates: [
      {
        id: 'example-cert-1',
        category: 'Scholarship',
        name: 'Full merit tuition scholarship',
        organization: 'Elsewedy University of Technology',
        year: '2024',
        credentialUrl: '',
        detail: 'Demo sample year',
      },
    ],
    skills: {
      technical: [],
      categories: [
        {
          id: 'example-mohamed-skill-1',
          name: 'Programming and data',
          items: ['Python', 'SQL', 'pandas', 'NumPy', 'PostgreSQL'],
        },
        {
          id: 'example-mohamed-skill-2',
          name: 'Machine learning',
          items: ['PyTorch', 'scikit-learn', 'model evaluation', 'inference benchmarking'],
        },
        {
          id: 'example-mohamed-skill-3',
          name: 'Development and tooling',
          items: ['Git', 'Linux', 'pytest'],
        },
      ],
    },
    languages: [],
    extracurriculars: [],
  };
}
