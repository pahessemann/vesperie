// Un pas de simulation : TEMPS.secondesParPas secondes réelles.
import { avancerMarine } from './marine.js';
import { atterrir } from './commandement.js';
import { MONDE } from './monde.js';
import { TEMPS, UNITES, TYPES, RESSOURCES, FORTIFICATIONS, CITE, IA } from './regles.js';
import { ROYAUMES, IDS_PLACES, IDS_ROYAUMES, troupesDuCamp, postes, travailleurs, combatDe, effectif, revenus, estIA, nomRoyaume, nomPlace, dePlace, majuscule, noter, verifierFin } from './etat.js';
import { limiterButin, avancerMarches, ravitailler, avancerChantiers, assaillirOuvrages, engager, resoudreCombats, soigner, prelever, perdreGarnison, retirerTroupes } from './marches.js';
import { avancerProjet } from './infrastructures.js';
import { jouerIA } from './ia.js';

// absent : le joueur n'était pas là pendant ce pas (jeu fermé ou en veille).
export function avancer(state, absent = false) {
  if (state.fin) return;
  state.pas += 1;
  state.veille = absent ? state.veille + 1 : 0;
  former(state);
  echoir(state);
  for (const camp of MONDE.camps) {
    const { retour } = state.camps[camp.id];
    if (retour !== null && retour <= state.pas) state.camps[camp.id] = { troupes: troupesDuCamp(camp), retour: null };
  }
  avancerChantiers(state);
  avancerMarine(state);
  if(state.vols)atterrir(state);
  avancerMarches(state);
  ravitailler(state);
  assaillirOuvrages(state);
  engager(state);
  resoudreCombats(state);
  if (state.pas % TEMPS.pasParMinute === 0) passerMinute(state);
  const rang = state.pas % IA.pas;
  if (rang < MONDE.royaumes.length) {
    const { id } = MONDE.royaumes[rang];
    if (estIA(state, id) && state.royaumes[id].vivant) jouerIA(state, id);
  }
  verifierFin(state);
}

function former(state) {
  for (const id of IDS_ROYAUMES) {
    const r = state.royaumes[id], { cite } = ROYAUMES[id];
    // Les levées et les chantiers des rivaux ne sont pas annoncés au joueur.
    if (r.elevation && r.elevation.fin <= state.pas) {
      r.elevation = null;
      r.palier += 1;
      if (!estIA(state, id)) noter(state, 'chantier', majuscule(nomPlace(cite)) + ' devient ' + CITE.paliers[r.palier - 1].nom.toLowerCase() + '.', [id]);
    }
    if (r.fabrication && r.fabrication.fin <= state.pas) {
      r.camions += r.fabrication.nombre;
      if (!estIA(state, id)) noter(state, 'chantier', r.fabrication.nombre + ' camions sortent des ateliers ' + dePlace(cite) + '.', [id]);
      r.fabrication = null;
    }
    if (!r.recrutements.some(l => l.fin <= state.pas)) continue;
    for (const { type, nombre, fin, place=cite } of r.recrutements) {
      if (fin > state.pas) continue;
      if(state.places[place].proprio!==id)continue;
      state.places[place].garnison[type] += nombre;
      if (!estIA(state, id)) noter(state, 'recrue', nombre + ' soldats (' + UNITES[type].nom.toLowerCase() + ') rejoignent ' + nomPlace(place) + '.', [id], {unite:type, nombre});
    }
    r.recrutements = r.recrutements.filter(l => l.fin > state.pas);
  }
}

// Chantiers achevés et travailleurs revenus à la défense.
function echoir(state) {
  for (const id of IDS_PLACES) {
    const place = state.places[id];
    if (place.projet) avancerProjet(state,id,place);
    if (place.chantier && place.chantier.fin <= state.pas) {
      place.chantier = null;
      place.fortification += 1;
      if (place.proprio === state.joueur) noter(state, 'chantier', majuscule(nomPlace(id)) + ' : ' + FORTIFICATIONS[place.fortification - 1].nom.toLowerCase() + ' en place.', [place.proprio]);
    }
    if (place.rappel && place.rappel.fin <= state.pas) rappeler(state, id);
  }
}

function rappeler(state, id) {
  const place = state.places[id], avant = travailleurs(state, id);
  place.travail = place.rappel.part;
  place.rappel = null;
  delete place.postes;
  if (!place.auTravail) return;
  const fixes=postes(place.garnison,place.travail);
  // En plein combat, seuls les travailleurs rappelés prennent les armes.
  let revenus = 0;
  for (const t of TYPES) {
    const restent = Math.min(avant[t], fixes[t]);
    revenus += avant[t] - restent;
    place.auTravail[t] = restent;
  }
  const combat = combatDe(state, 'place', id);
  combat.engages[combat.camps.findIndex(c => c.some(p => p.genre === 'place' && p.id === id))] += revenus;
}

function passerMinute(state) {
  for (const id of IDS_ROYAUMES) if (state.royaumes[id].vivant) percevoir(state, id);
  soigner(state);

}

function percevoir(state, id) {
  const r = state.royaumes[id], gains = revenus(state, id);
  for (const cle of RESSOURCES) r.ressources[cle] += gains[cle];
  if (r.ressources.ble >= 0) { r.faim = 0; return; }
  r.ressources.ble = 0;
  if (++r.faim % 60) return;
  const pertes = troupes => prelever(troupes, Math.round(effectif(troupes) * CITE.famine));
  for (const p of IDS_PLACES) if (state.places[p].proprio === id) perdreGarnison(state.places[p], pertes(state.places[p].garnison));
  for (const k in state.marches) if (state.marches[k].royaume === id) {
    retirerTroupes(state.marches[k].troupes, pertes(state.marches[k].troupes));
    limiterButin(state.marches[k]);
  }
  noter(state, 'famine', 'La famine éclaircit les rangs de ' + nomRoyaume(id) + '.', [id]);
}
