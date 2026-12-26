import type { CVDraft } from './types';

export function createExampleDraft(): CVDraft {
  return {
    version: 1,
    isExample: true,
    contact: {
      fullName: 'Bakhom Ramzy',
      targetRole: 'Junior AI Engineer',
      city: 'Luxor',
      country: 'Egypt',
      email: 'bakhom.ramzy@example.com',
      phone: '+20 10-0000-0000',
      linkedinUrl: 'https://www.linkedin.com/in/bakhom-ramzy-demo',
      githubUrl: 'https://github.com/bakhom-ramzy-demo',
      portfolioUrl: '',
    },
    objective: {
      mode: 'manual',
      text: 'I’m a final-year AI and Data Science student at Elsewedy University of Technology, applying for Junior AI Engineer roles. While benchmarking DistilBERT, I enjoyed investigating why INT8 improved throughput at one batch size and lost its advantage at another. I want to bring that habit of measuring trade-offs to a team building and deploying machine-learning models.',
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
        gpaEarned: '4.00',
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
      technical: [
        'Python',
        'PyTorch',
        'scikit-learn',
        'SQL',
        'Git',
        'model evaluation',
        'inference benchmarking',
      ],
      interpersonal: [],
    },
    languages: [],
    extracurriculars: [],
  };
}
