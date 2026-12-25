//#inclure reglages
//#inclure metier
//#inclure commun
// Note chaque marché sur 100 (distance, délai, lot identifié) et prépare l'email.
const connus = new Set($input.all().map((i) => i.json.ref).filter(Boolean));
const marches = $('Trouver les lots').all().map((i) => i.json);
const lieux = $('Situer les marchés').all().map((i) => i.json);

const notes = marches.map((m, i) => {
  const g = ((lieux[i] || {}).features || [])[0];
  // Le géocodeur propose toujours une réponse : on la refuse si elle n'est pas dans le département de l'avis
  const fiable = g && m.cp && String(g.properties.postcode || '').slice(0, 2) === m.cp.slice(0, 2);
  const dist = fiable ? km(BASE, { lat: g.geometry.coordinates[1], lon: g.geometry.coordinates[0] }) : null;
  const points = {
    distance: dist === null ? 10 : dist <= 35 ? 45 : dist <= 60 ? 35 : dist <= 90 ? 22 : dist <= 120 ? 12 : 0,
    delai: m.jours >= 21 ? 30 : m.jours >= 14 ? 24 : m.jours >= 7 ? 12 : 4,
    lot: m.lots.length ? 25 : 8,
  };
  return { ...m, commune: fiable ? g.properties.city || g.properties.name : m.ville, km: dist, note: points.distance + points.delai + points.lot, nouveau: !connus.has(m.id) };
}).sort((a, b) => b.note - a.note);
const retenus = notes.filter((m) => m.km === null || m.km <= RAYON_KM).slice(0, MAXIMUM);
if (!retenus.length) return []; // rien à moins de RAYON_KM : pas d'email
const nouveaux = retenus.filter((m) => m.nouveau).length;
const caches = notes.filter((m) => !m.classe).length;
const lus = marches[0]?.lusTotal || 0;

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const lien = (url, texte) => /^https?:/.test(url) ? `<a href="${echap(url)}" style="color:#1c5f8a">${texte}</a>` : '';
const carte = (m) => `<div style="padding:16px 0;border-top:1px solid #e3e8ec">
<div style="font-size:13px;color:#5d6d79">${m.nouveau ? '<b style="color:#256b45">Nouveau</b> · ' : ''}${echap(m.commune || 'Lieu à vérifier')}${m.km !== null ? `, environ ${m.km} km` : ''} · note ${m.note}/100</div>
<div style="font-size:16px;font-weight:600;margin:4px 0;line-height:1.35">${echap(m.objet.length > 130 ? m.objet.slice(0, 127) + '…' : m.objet)}</div>
<div>${m.lots.length ? `Votre lot : <b>${m.lots.map(echap).join('</b> et <b>')}</b>` : `Classé ${METIER.libelle}, lot à vérifier dans le dossier`}</div>
<div style="margin-top:4px">${echap(m.acheteur)}</div>
<div style="margin-top:4px;color:${m.jours < 10 ? '#a8401f' : '#1f3a4d'}">Réponse avant le <b>${jourLong(m.limite)}</b>, dans ${pluriel(m.jours, 'jour')}</div>
${m.rectificatif ? `<div style="margin-top:4px;color:#a8401f">Avis rectifié depuis : la date a pu changer. ${lien(m.rectificatif, 'Lire le rectificatif')}</div>` : ''}
<div style="margin-top:8px">${[lien(m.url, "Lire l'avis officiel"), lien(m.dossier, 'Télécharger le dossier')].filter(Boolean).join(' &nbsp; ')}</div></div>`;

const intro = `<p style="margin:0 0 16px">${lus} avis de travaux en cours ${ZONE} ont été lus en entier. <b>${notes.length}</b> correspondent à votre métier${caches ? `, dont <b>${caches}</b> avec un lot ${METIER.libelle} alors qu'ils ne sont pas classés dans cette rubrique` : ''}. Voici les meilleurs à moins de ${RAYON_KM} km.</p>`;
const html = `<div style="margin:0;padding:24px 12px;background:#eef1f3;font-family:'Segoe UI',Arial,sans-serif;color:#1d2b36">
<div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden">
<div style="padding:22px 26px;background:#1f3a4d;color:#ffffff"><div style="font-size:13px;color:#c9d8e2">Marchés publics</div><div style="font-size:22px;font-weight:600;margin-top:4px;line-height:1.3">${pluriel(retenus.length, 'marché')} à regarder à moins de ${RAYON_KM} km</div></div>
<div style="padding:22px 26px;font-size:15px;line-height:1.55">${intro}${retenus.map(carte).join('')}</div>
<div style="padding:14px 26px;border-top:1px solid #e3e8ec;font-size:12px;color:#5d6d79">Démonstration pour ${echap(METIER.entreprise)}, entreprise fictive.</div></div></div>`;

return [{ json: {
  destinataire: EMAIL_ARTISAN,
  sujet: `Marchés publics : ${retenus.length} à regarder près de chez vous, dont ${nouveaux} jamais vu${nouveaux > 1 ? 's' : ''}`,
  html,
  bilan: { lus, trouves: notes.length, caches },
  retenus: retenus.map((m) => ({ ref: m.id, objet: m.objet, commune: m.commune || '', km: m.km ?? -1, limite: m.limite, note: m.note, lot: m.lots[0] || '', url: m.url })),
} }];
