import { canonicalizeLinkDestination } from '../model/links';
import { deduplicateSkills } from '../model/normalize';
import type { CVDraft } from '../model/types';
import type { ImportMergeMode } from './types';

function normKey(...parts: string[]): string {
  return parts
    .map((p) =>
      p
        .trim()
        .replace(/[’‘`]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/[–—]/g, '-')
        .toLowerCase()
        .replace(/\s+/g, ' '),
    )
    .join('||');
}

/**
 * Returns IDs of proposed entries that already exist in the current draft
 * so fill mode avoids automatically appending duplicates.
 */
export function findDuplicateEntryIds(existing: CVDraft, proposed: CVDraft): Set<string> {
  const dupes = new Set<string>();

  const existingEdu = new Set(
    existing.education.map((e) => normKey(e.degreeName, e.universityName)),
  );
  for (const e of proposed.education) {
    const key = normKey(e.degreeName, e.universityName);
    if (key !== '||' && existingEdu.has(key)) dupes.add(e.id);
  }

  const existingExp = new Set(
    existing.experience.map((e) => normKey(e.role, e.organization)),
  );
  for (const e of proposed.experience) {
    const key = normKey(e.role, e.organization);
    if (key !== '||' && existingExp.has(key)) dupes.add(e.id);
  }

  const existingProj = new Set(existing.projects.map((p) => normKey(p.title)));
  for (const p of proposed.projects) {
    const key = normKey(p.title);
    if (key !== '' && existingProj.has(key)) dupes.add(p.id);
  }

  const existingPub = new Set((existing.publications ?? []).map((p) => normKey(p.title)));
  for (const p of proposed.publications ?? []) {
    const key = normKey(p.title);
    if (key !== '' && existingPub.has(key)) dupes.add(p.id);
  }

  const existingCert = new Set(
    existing.certificates.map((c) => normKey(c.name, c.organization)),
  );
  for (const c of proposed.certificates) {
    const key = normKey(c.name, c.organization);
    if (key !== '||' && existingCert.has(key)) dupes.add(c.id);
  }

  const existingLang = new Set(existing.languages.map((l) => normKey(l.language)));
  for (const l of proposed.languages) {
    const key = normKey(l.language);
    if (key !== '' && existingLang.has(key)) dupes.add(l.id);
  }

  const existingExtra = new Set(
    existing.extracurriculars.map((ex) => normKey(ex.role, ex.organization)),
  );
  for (const ex of proposed.extracurriculars) {
    const key = normKey(ex.role, ex.organization);
    if (key !== '||' && existingExtra.has(key)) dupes.add(ex.id);
  }

  return dupes;
}

export function collectAllProposedEntryIds(proposed: CVDraft): string[] {
  return [
    ...proposed.education.map((e) => e.id),
    ...proposed.experience.map((e) => e.id),
    ...proposed.projects.map((p) => p.id),
    ...(proposed.publications ?? []).map((p) => p.id),
    ...proposed.certificates.map((c) => c.id),
    ...proposed.languages.map((l) => l.id),
    ...proposed.extracurriculars.map((ex) => ex.id),
  ];
}

export function applyImportedDraft(
  existing: CVDraft,
  reviewed: CVDraft,
  includedIds: Set<string>,
  mode: ImportMergeMode,
): CVDraft {
  const includedEdu = reviewed.education.filter((e) => includedIds.has(e.id));
  const includedExp = reviewed.experience.filter((e) => includedIds.has(e.id));
  const includedProj = reviewed.projects.filter((p) => includedIds.has(p.id));
  const includedPubs = (reviewed.publications ?? []).filter((p) => includedIds.has(p.id));
  const includedCert = reviewed.certificates.filter((c) => includedIds.has(c.id));
  const includedLang = reviewed.languages.filter((l) => includedIds.has(l.id));
  const includedExtra = reviewed.extracurriculars.filter((ex) => includedIds.has(ex.id));

  if (mode === 'replace') {
    return {
      ...reviewed,
      version: 1,
      cvMode: existing.cvMode ?? reviewed.cvMode ?? 'cads',
      typography: existing.typography ?? reviewed.typography,
      isExample: false,
      education: includedEdu,
      noExperienceYet: includedExp.length === 0 ? reviewed.noExperienceYet : false,
      experience: includedExp,
      noProjectsYet: includedProj.length === 0 ? Boolean(reviewed.noProjectsYet) : false,
      projects: includedProj,
      publications: includedPubs,
      publicationLinks: reviewed.publicationLinks ?? [],
      noCertificatesYet: includedCert.length === 0 ? reviewed.noCertificatesYet : false,
      certificates: includedCert,
      skills: {
        technical: deduplicateSkills(reviewed.skills.technical),
        categories: (reviewed.skills.categories ?? [])
          .map((cat) => ({
            ...cat,
            name: cat.name.trim(),
            items: deduplicateSkills(cat.items),
          }))
          .filter((cat) => cat.items.length > 0),
        personal: reviewed.skills.personal ?? [],
      },
      languages: includedLang,
      extracurriculars: includedExtra,
    };
  }

  // Fill empty fields mode: preserve populated scalar fields & existing entries, avoid duplicates
  const fillStr = (curr: string, next: string) => (curr.trim() ? curr : next);
  const dupes = findDuplicateEntryIds(existing, reviewed);

  const newEdu = includedEdu.filter((e) => !dupes.has(e.id));
  const newExp = includedExp.filter((e) => !dupes.has(e.id));
  const newProj = includedProj.filter((p) => !dupes.has(p.id));
  const newPubs = includedPubs.filter((p) => !dupes.has(p.id));
  const newCert = includedCert.filter((c) => !dupes.has(c.id));
  const newLang = includedLang.filter((l) => !dupes.has(l.id));
  const newExtra = includedExtra.filter((ex) => !dupes.has(ex.id));

  return {
    ...existing,
    version: 1,
    isExample: existing.isExample,
    contact: {
      fullName: fillStr(existing.contact.fullName, reviewed.contact.fullName),
      targetRole: fillStr(existing.contact.targetRole, reviewed.contact.targetRole),
      city: fillStr(existing.contact.city, reviewed.contact.city),
      country: fillStr(existing.contact.country, reviewed.contact.country),
      email: fillStr(existing.contact.email, reviewed.contact.email),
      phone: fillStr(existing.contact.phone, reviewed.contact.phone),
      linkedinUrl: fillStr(existing.contact.linkedinUrl, reviewed.contact.linkedinUrl),
      githubUrl: fillStr(existing.contact.githubUrl, reviewed.contact.githubUrl),
      portfolioUrl: fillStr(existing.contact.portfolioUrl, reviewed.contact.portfolioUrl),
      behanceUrl: fillStr(existing.contact.behanceUrl ?? '', reviewed.contact.behanceUrl ?? ''),
      otherLinks: (() => {
        const existingList = existing.contact.otherLinks ?? [];
        const seen = new Set(existingList.map((l) => canonicalizeLinkDestination(l.url)));
        return [
          ...existingList,
          ...(reviewed.contact.otherLinks ?? []).filter((l) => {
            const c = canonicalizeLinkDestination(l.url);
            if (!c || seen.has(c)) return false;
            seen.add(c);
            return true;
          }),
        ];
      })(),
      professionalLinks: (() => {
        const existingList = existing.contact.professionalLinks ?? [];
        const seen = new Set<string>(
          [
            existing.contact.linkedinUrl,
            existing.contact.githubUrl,
            existing.contact.portfolioUrl,
            existing.contact.behanceUrl ?? '',
            ...existingList.map((l) => l.url),
          ]
            .map((u) => canonicalizeLinkDestination(u))
            .filter(Boolean),
        );
        return [
          ...existingList,
          ...(reviewed.contact.professionalLinks ?? []).filter((l) => {
            const c = canonicalizeLinkDestination(l.url);
            if (!c || seen.has(c)) return false;
            seen.add(c);
            return true;
          }),
        ].map((l, idx) => ({ ...l, order: idx }));
      })(),
    },
    objective: existing.objective.text.trim()
      ? existing.objective
      : {
          ...existing.objective,
          mode: reviewed.objective.text.trim() ? 'manual' : existing.objective.mode,
          text: fillStr(existing.objective.text, reviewed.objective.text),
        },
    education: [...existing.education, ...newEdu],
    noExperienceYet: newExp.length > 0 ? false : existing.noExperienceYet,
    experience: [...existing.experience, ...newExp],
    projects: [...existing.projects, ...newProj],
    publications: [...(existing.publications ?? []), ...newPubs],
    publicationLinks: (() => {
      const existingList = existing.publicationLinks ?? [];
      const seen = new Set(existingList.map((l) => canonicalizeLinkDestination(l.url)));
      return [
        ...existingList,
        ...(reviewed.publicationLinks ?? []).filter((l) => {
          const c = canonicalizeLinkDestination(l.url);
          if (!c || seen.has(c)) return false;
          seen.add(c);
          return true;
        }),
      ].map((l, idx) => ({ ...l, order: idx }));
    })(),
    noCertificatesYet: newCert.length > 0 ? false : existing.noCertificatesYet,
    certificates: [...existing.certificates, ...newCert],
    skills: {
      technical: deduplicateSkills([...existing.skills.technical, ...reviewed.skills.technical]),
      categories: (() => {
        const merged = (existing.skills.categories ?? []).map((cat) => ({
          ...cat,
          items: deduplicateSkills(cat.items),
        }));
        for (const incoming of reviewed.skills.categories ?? []) {
          const cleanName = incoming.name.trim();
          const cleanItems = deduplicateSkills(incoming.items);
          if (cleanItems.length === 0) continue;
          const match = merged.find(
            (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase(),
          );
          if (match) {
            match.items = deduplicateSkills([...match.items, ...cleanItems]);
          } else {
            merged.push({ ...incoming, name: cleanName, items: cleanItems });
          }
        }
        return merged;
      })(),
      personal: [
        ...(existing.skills.personal ?? []),
        ...(reviewed.skills.personal ?? []).filter(
          (p) =>
            !(existing.skills.personal ?? []).some(
              (ex) => ex.name.trim().toLowerCase() === p.name.trim().toLowerCase(),
            ),
        ),
      ],
    },
    languages: [...existing.languages, ...newLang],
    extracurriculars: [...existing.extracurriculars, ...newExtra],
  };
}
