'use strict';

function canonicalReference(value) {
  return typeof value === 'string'
    ? value.match(/(?:^|\/)([A-Z][A-Za-z]+\/[A-Za-z0-9.-]+)(?:\/_history\/[A-Za-z0-9.-]+)?$/)?.[1]
    : undefined;
}

function nameVariants(resource) {
  return (resource.name || []).flatMap(name => [
    name.text,
    [...(name.given || []), name.family].filter(Boolean).join(' '),
    name.family
  ]).filter(Boolean);
}

function normalizeName(value) {
  return value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function matchesName(display, target) {
  const words = new Set(normalizeName(display).split(' '));
  const wanted = normalizeName(target).split(' ').filter(Boolean);
  return wanted.length > 0 && wanted.every(word => words.has(word));
}

const cooperDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'
});

function recordDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d/.test(value)) return undefined;
  const date = new Date(value);
  return /(?:Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(+date)
    ? cooperDay.format(date)
    : value.slice(0, 10);
}

function buildTeamReview(resources, targets, date, csns) {
  const byReference = new Map(resources.map(record => [refKey(record), record]));
  const encounters = new Map();
  for (const record of resources) {
    if (record.resourceType !== 'Encounter') continue;
    const identifiers = (record.identifier || []).filter(identifier => csns.includes(identifier.value));
    if (identifiers.length) encounters.set(refKey(record), identifiers);
  }

  const team = targets.map(target => {
    const exact = canonicalReference(target);
    const practitioners = resources.filter(record => record.resourceType === 'Practitioner' &&
      (exact ? refKey(record) === exact : nameVariants(record).some(name => matchesName(name, target))));
    const references = new Set(practitioners.map(refKey));
    if (exact?.startsWith('Practitioner/')) references.add(exact);
    return {
      target, references,
      practitioners: practitioners.map(record => ({
        reference: refKey(record), name: record.name || [], identifier: record.identifier || []
      })),
      records: []
    };
  });

  for (const record of resources) {
    if (['Patient', 'Practitioner', 'Binary'].includes(record.resourceType)) continue;
    const reference = refKey(record);
    const times = Object.fromEntries(Object.entries({
      authoredOn: record.authoredOn, date: record.date, created: record.created, indexed: record.indexed,
      issued: record.issued, recorded: record.recorded, performedDateTime: record.performedDateTime,
      performedStart: record.performedPeriod?.start, effectiveDateTime: record.effectiveDateTime,
      effectiveStart: record.effectivePeriod?.start, encounterStart: record.period?.start,
      documentPeriodStart: record.context?.period?.start, collectedDateTime: record.collection?.collectedDateTime,
      collectedStart: record.collection?.collectedPeriod?.start, lastUpdated: record.meta?.lastUpdated
    }).filter(([, value]) => typeof value === 'string'));
    const links = [
      ...(record.resourceType === 'Encounter' ? [reference] : []),
      ...[record.encounter, record.context, record.context?.encounter, record.partOf]
        .flat().map(item => canonicalReference(item?.reference))
    ].filter(link => link?.startsWith('Encounter/'));
    const linked = [...new Set(links)].map(link => ({
      reference: link, matchingIdentifiers: encounters.get(link) || []
    }));
    const dateMatch = date && (
      Object.values(times).some(value => recordDay(value) === date) ||
      links.some(link => recordDay(byReference.get(link)?.period?.start) === date)
    );
    if ((date || csns.length) && !dateMatch && !linked.some(link => link.matchingIdentifiers.length)) continue;

    walk(record, (value, path) => {
      const actor = canonicalReference(value.reference);
      if (!actor?.startsWith('Practitioner/') && (actor || !/author|performer|participant|requester|attester|agent/i.test(path))) return;
      for (const person of team) {
        const match = person.references.has(actor) ? 'Practitioner reference' :
          !canonicalReference(person.target) && typeof value.display === 'string' && matchesName(value.display, person.target)
            ? 'display text' : undefined;
        if (!match) continue;
        const parent = path.split('.').slice(1, -1).reduce((item, key) => item?.[key], record);
        person.records.push({
          reference, match, path, actor: value,
          role: parent?.role || parent?.type || value.role,
          status: record.status, times, encounters: linked
        });
      }
    });
  }

  for (const person of team) {
    person.records.sort((a, b) => (Object.values(a.times)[0] || '').localeCompare(Object.values(b.times)[0] || ''));
    person.references = [...person.references];
  }
  return {
    date, encounterCsns: csns, team,
    patients: resources.filter(record => record.resourceType === 'Patient').map(record => ({
      reference: refKey(record), name: record.name || [], identifier: record.identifier || [], link: record.link || []
    }))
  };
}

function reviewSavedTeam() {
  const lines = id => $(id).value.split(/\n/).map(value => value.trim()).filter(Boolean);
  const targets = [...new Set(lines('teamTargets'))];
  const review = buildTeamReview(
    [...all().values()], targets, $('teamDate').value, lines('teamCsns')
  );
  review.source = session?.base || importedBase || null;
  $('teamResult').textContent = JSON.stringify(review, null, 2);
  const hits = review.team.reduce((total, person) => total + person.records.length, 0);
  $('teamStatus').textContent = `${review.patients.length} patient records · ${hits} staff reference matches`;
  queueCheckpoint();
  return review;
}

$('teamRun').onclick = reviewSavedTeam;
$('teamSave').onclick = () => save('surgical-team-review.json', reviewSavedTeam());
