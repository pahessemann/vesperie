// Valeurs de règles de Vespérie 4 (lots 1 à 4). Tout réglage du jeu vit ici, nulle part ailleurs.
export const VERSION_REGLES = 10;

// Le jeu avance en temps réel : un pas de simulation toutes les secondesParPas secondes, jeu ouvert ou fermé.
const MIN = 12, H = 60 * MIN, J = 24 * H;   // en pas
export const TEMPS = { secondesParPas: 5, pasParMinute: MIN, pasParHeure: H, pasParJour: J };

// Un chantier civil par territoire. Les effets de délai ne se cumulent pas.
export const TRAVAUX = {
  caserne:{nom:'Caserne',ingenieurs:50,pas:8*MIN,cout:{bois:200,fer:80}},
  aerodrome:{nom:'Aérodrome',ingenieurs:120,pas:25*MIN,cout:{bois:500,fer:350,or:100}},
  usine: { nom:'Usine', ingenieurs:100, pas:15*MIN, cout:{bois:450,fer:300}, delai:.75 },
  port: { nom:'Port', ingenieurs:100, pas:25*MIN, cout:{bois:650,fer:250}, revenu:{or:18} },
  mine: { nom:'Mine', ingenieurs:80, pas:12*MIN, cout:{bois:350,fer:120}, revenu:{fer:30,or:14} },
  ferme: { nom:'Zone agricole', ingenieurs:50, pas:8*MIN, cout:{bois:250,fer:50}, revenu:{ble:65} },
  rail: { nom:'Chemin de fer', ingenieurs:150, pas:30*MIN, cout:{bois:400,fer:500}, allure:2 },
  ecole: { nom:'École militaire', ingenieurs:100, pas:20*MIN, cout:{bois:350,fer:250,or:100}, delai:.8 },
};

// Terrain d'une case : cout pèse sur le choix de la route, vitesse multiplie l'allure de la marche.
export const TERRAINS = {
  m: { nom: 'mer', franchissable: false, cout: 0, vitesse: 0 },
  M: { nom: 'montagne', franchissable: false, cout: 0, vitesse: 0 },
  p: { nom: 'plaine', franchissable: true, cout: 1, vitesse: 1 },
  f: { nom: 'forêt', franchissable: true, cout: 1.6, vitesse: 0.65 },
  c: { nom: 'collines', franchissable: true, cout: 2, vitesse: 0.5 },
  r: { nom: 'rivière', franchissable: true, cout: 3, vitesse: 0.35 },
};

// Cible à vitesse normale : 5 à 10 minutes à pied vers les villes étrangères voisines.
// vitesse : unités de carte par pas. cout : par soldat. entretien : blé par soldat et par minute.
// pasPar100 : durée de formation de cent soldats. siege : dégâts aux remparts par soldat et par pas.
export const UNITES = {
  infanterie: { nom: 'Infanterie', attaque: 1, defense: 1.2, vitesse: 4.2, domine: 'cavalerie', siege: 0,
    cout: { ble: 1, fer: 0.3 }, entretien: 0.002, pasPar100: 2 * MIN },
  cavalerie: { nom: 'Semi-chenillés', attaque: 1.5, defense: 1, vitesse: 5.2, domine: 'artillerie', siege: 0,
    cout: { ble: 2, bois: 0.5, fer: 0.5 }, entretien: 0.004, pasPar100: 4 * MIN },
  artillerie: { nom: 'Chars lourds', attaque: 1.8, defense: 0.6, vitesse: 4, domine: 'infanterie', siege: 0.3,
    cout: { bois: 2, fer: 2, or: 0.5 }, entretien: 0.003, pasPar100: 6 * MIN },
  paras: {nom:'Parachutistes',attaque:1.28,defense:.93,vitesse:4.65,domine:'ingenieurs',siege:0,
    cout:{ble:1.4,bois:.6,fer:.65,or:.25},entretien:.004,pasPar100:5*MIN},
  // Ils bâtissent les ouvrages de campagne ; au combat ils ne valent presque rien.
  ingenieurs: { nom: 'Ingénieurs', attaque: 0.2, defense: 0.6, vitesse: 4.2, domine: null, siege: 0.05,
    cout: { ble: 1, bois: 1, fer: 1 }, entretien: 0.003, pasPar100: 5 * MIN },
};
export const TYPES = ['infanterie', 'cavalerie', 'artillerie', 'ingenieurs', 'paras'];
// Les identifiants cavalerie et artillerie restent ceux des sauvegardes des versions 5 à 7.
export const FORMATION = {infanterie:'caserne',ingenieurs:'caserne',cavalerie:'usine',artillerie:'usine',paras:'aerodrome'};
export const GENERAUX = {
  arden:{nom:'Iris Arden',role:'Attaque',bonus:.08},
  sorel:{nom:'Marc Sorel',role:'Pertes réduites',bonus:.08},
  vega:{nom:'Alma Vega',role:'Vitesse',bonus:.12},
};
export const COMMANDEMENT = {victoires:3, max:3, progression:.02};
export const SAUT = {portee:640, pas:90/5};

export const RESSOURCES = ['ble', 'bois', 'fer', 'or'];

export const COMBAT = {
  portee: 36,              // distance d'engagement, en unités de carte
  porteeGarde: 72,         // une marche à cette distance d'une place de son royaume est « aux portes » et la défend
  taux: 0.015,             // pertes infligées par point d'attaque et par pas
  alea: 0.15,              // les pertes infligées varient de ± 15 %
  avantage: 1.5,           // contre le type dominé
  pertesMin: 5,            // un camp encore debout inflige au moins cela par pas
  deroute: 0.15,           // sous cette part de l'effectif engagé, un camp de marches ou de barbares a perdu
  rescapes: 0.5,           // part des valides d'une marche en déroute qui regagne l'hôpital
  partMorts: 0.35, partLegers: 0.4,   // le reste : blessés graves
  pasPoursuite: 2,
};

// garnison et remparts de départ, à multiplier par le niveau de la place.
export const PLACES = {
  cite: { nom: 'Cité', garnison: { infanterie: 1000, cavalerie: 300, artillerie: 100 }, remparts: 1500 },
  ville: { nom: 'Ville', garnison: { infanterie: 500, cavalerie: 100, artillerie: 0 }, remparts: 500 },
  fort: { nom: 'Fort', garnison: { infanterie: 700, cavalerie: 0, artillerie: 100 }, remparts: 1200 },
  col: { nom: 'Col', garnison: { infanterie: 400, cavalerie: 0, artillerie: 50 }, remparts: 800 },
  abri: 0.35,              // part des pertes subies par une garnison derrière ses remparts
  sape: 0.004,             // dégâts aux remparts par soldat sans valeur de siège et par pas
  reparationParHeure: 60,  // remparts relevés par heure réelle, hors combat
  garnisonPrise: 0.10,     // part de l'armée victorieuse qui entre en garnison à la prise
  blocagePas: 120 * H,     // cette garnison reste bloquée 120 heures réelles pour rétablir l'ordre
  soinsParHeure: 120,      // blessés d'une garnison guéris par heure réelle et par niveau de la place
  travailMax: 1,         // part maximale de la garnison affectée à la production
  rappelPas: 2 * MIN,     // délai pour ramener des travailleurs à la défense
  travailleursMax: 1500,   // travailleurs utiles, par niveau de la place
  rendement: { ble: 0.04, bois: 0.03, fer: 0.02, or: 0.01 },   // par travailleur et par minute, dans la ressource du territoire
};

// Amélioration des défenses d'une place, niveau après niveau : court au début, long pour les grands ouvrages.
export const FORTIFICATIONS = [
  { nom: 'Palissades', cout: { bois: 300, fer: 100 }, pas: 2 * MIN, remparts: 300 },
  { nom: 'Fossés et redoutes', cout: { bois: 800, fer: 300 }, pas: 10 * MIN, remparts: 600 },
  { nom: 'Bastions', cout: { bois: 2000, fer: 800, or: 100 }, pas: 1 * H, remparts: 1200 },
  { nom: 'Enceinte bastionnée', cout: { bois: 5000, fer: 2000, or: 400 }, pas: 4 * H, remparts: 2500 },
  { nom: 'Citadelle', cout: { bois: 12000, fer: 5000, or: 1500 }, pas: 12 * H, remparts: 5000 },
];

// soinsParHeure : blessés graves de l'hôpital guéris par heure réelle. famine : part des soldats perdue par heure sans blé.
export const CITE = {
  soinsParHeure: 240, hopitalMax: 6000, famine: 0.003,
  // Palier de la cité : lot = soldats d'un même type formés en une levée. cout et pas : pour atteindre ce palier.
  paliers: [
    { nom: 'Bourg', lot: 5000 },
    { nom: 'Ville forte', lot: 10000, cout: { bois: 3000, fer: 1500, or: 300 }, pas: 30 * MIN },
    { nom: 'Grande cité', lot: 20000, cout: { bois: 9000, fer: 4500, or: 1200 }, pas: 3 * H },
    { nom: 'Capitale', lot: 35000, cout: { bois: 25000, fer: 12000, or: 4000 }, pas: 12 * H },
    { nom: 'Métropole', lot: 50000, cout: { bois: 60000, fer: 30000, or: 12000 }, pas: 36 * H },
  ],
};

// Production par minute. La capitale possède aussi une économie diversifiée.
export const REVENUS = { ble: 20, bois: 15, fer: 10, or: 5, cite: { ble: 60, bois: 40, fer: 25, or: 12 }, parPalier: .25 };

// Le fret payé réserve un créneau de même durée à chaque royaume, quelle que soit sa côte.
export const MER={
  ble:1000, rachat:2, places:5000, aller:5*MIN, port:4*MIN, transport:8*MIN, escorte:20, chasse:2*MIN, patrouille:10*MIN,
  marches:{l01:{cle:'bois',quantite:250},l04:{cle:'or',quantite:100},l07:{cle:'fer',quantite:200}},
  chantier:{
    croiseur:{nom:'Fer-de-Houle',cout:{bois:700,fer:500,or:200},pas:12*MIN},
    corsaire:{nom:'Noroît',cout:{bois:500,fer:200,or:100},pas:8*MIN},
  },
  ia:{reserve:6000, bois:2000, fer:1200, or:500, urgence:.25, debut:15*MIN, intervalle:30*MIN, expedition:6*H, contingent:2400},
};
export const ENTREPOTS={ble:40000,bois:18000,fer:12000,or:5000};

export const VILLAGES = {
  troupes: { infanterie: 500, cavalerie: 150, artillerie: 0 },
  taxer: { stock: 350, delai: 15 * MIN },
  piller: { stock: 1500, delai: 60 * MIN },
  parts: { ble: 4, bois: 3, fer: 2, or: 1 },
};

export const IA = {
  besoinVillage:.5, bleUrgent:6000,
  pas: 5 * MIN,            // une IA décide toutes les cinq minutes
  gardeCite: 0.4,          // part de sa puissance qu'elle garde dans sa cité
  marge: 1.3,              // rapport de forces qu'elle exige pour attaquer
  repli: 0.4,              // une marche tombée sous cette part de son effectif de départ rentre
  citeAvantJour: 3,        // elle n'assaille aucune cité rivale avant ce jour de la partie
};

export const REGLES = {
  marchesMax: 5,
  dansSonTerritoire: 1.2,  // allure d'une marche dans un territoire de son royaume
  depart: { ble: 3000, bois: 2000, fer: 1000, or: 500 },
  batailles: 30, journal: 400,
  absenceSeuilSecondes: 600,  // au-delà de ce délai sans jouer, le temps écoulé compte comme une absence
  treveAbsencePas: 10 * H,    // trêve : aucune place du joueur n'est attaquée pendant ses 10 premières heures d'absence
};

// Seul bonus des IA : leurs revenus. Il est affiché au joueur.
export const DIFFICULTES = {
  facile: { nom: 'Facile', revenusIA: 0.8 },
  normal: { nom: 'Normal', revenusIA: 1 },
  difficile: { nom: 'Difficile', revenusIA: 1.25 },
};

// ——— Lot 2 : logistique et ouvrages de campagne ———
export const LOGISTIQUE = {
  autonomiePas: 4 * H,       // vivres emportés : durée de marche hors ravitaillement
  rechargePas: 10 * MIN,     // pour refaire le plein une fois ravitaillée
  rationCampagne: 3,         // l'entretien en blé d'un soldat en campagne vaut tant de fois celui d'un soldat en garnison
  disette: { allure: 0.6, attaque: 0.6, pertesParHeure: 0.05 },   // à court de vivres
  // soldats : soldats portés par un camion. allure : allure d'une marche entièrement motorisée, dans son territoire.
  camion: { cout: { bois: 10, fer: 20 }, pasPar10: 1 * MIN, lot: 200, soldats: 20, allure: 2 },
};

// ingenieurs : ingénieurs valides requis sur place. pas : durée du chantier. max : nombre par royaume, chantiers compris.
export const OUVRAGES = {
  avantposte: { nom: 'Avant-poste', ingenieurs: 100, cout: { bois: 800, fer: 300 }, pas: 20 * MIN, solidite: 600, rayon: 160, max: 3 },
  bunker: { nom: 'Bunker', ingenieurs: 100, cout: { bois: 500, fer: 1200 }, pas: 45 * MIN, solidite: 1500, rayon: 72, pertes: 0.6, max: 6 },
  section: { nom: 'Section de frontière', ingenieurs: 500, cout: { bois: 4000, fer: 3000, or: 300 }, pas: 8 * H, solidite: 4000,
    longueur: 180, epaisseur: 45, ralentissement: 0.3, pertes: 0.5, max: 12 },
  ecart: 110,                // distance minimale à une place ou à un autre ouvrage
  alerte: 300,               // un ennemi à cette distance menace l'ouvrage
};
