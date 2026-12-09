/**
 * APEX HORIZON 2.4 — Clean Forza Horizon 4 Festival (FH4F) UI Controller
 * Manages the entire clean menu experience over the Open-Air 3D Festival Pavilion:
 * - Top FH4 Navigation Bar (incl. restored WIKI Encyclopedia) & Custom Driver Avatar/Name Profile Modal
 * - Full-Height-Icon Bento Home Hub + Showroom Forzavista Rev/Headlight trigger
 * - 2-Column Photo-Rich Events Hub with Right-Side Detailed Inspector, Photo Gallery & GP Mode Grid
 * - Horizontal Garage & Autoshow Carousel (w/ Wheelspin-Exclusive Koenigsegg Jesko)
 * - Live 3D Upgrade Workshop (visible 3D Carbon Spoilers, Splitters, Burnt-Titanium Exhausts!)
 * - Restored WIKI Encyclopedia (Horizon Valley + F1 Academy with illustrated SVG diagrams)
 * - Granular Graphics Settings + Interactive Visual QWERTY Keyboard Map + 4 Selectable HUD Presets
 * - Reusable renderSettingsInto() for instant In-Game Pause Settings without exiting the drive!
 */
import { QUALITY_CONFIG, TEAMS, TRACKS } from '../core/config';
import { TRANSLATIONS, type WikiCategory } from '../core/i18n';
import type {
  GameMode,
  GameSettings,
  PaintFinishType,
  PIClass,
  QualityPreset,
  SeasonType,
  TeamConfig,
  TimeOfDayType,
  WeatherType
} from '../core/types';
import {
  CAR_MASTERY_NODES,
  CareerManager,
  computeDifficultyCreditBonus,
  computeEffectiveCarSpec,
  FESTIVAL_PLAYLIST,
  getCarCatalogMeta,
  PLAYER_HOUSES,
  UPGRADE_CATALOG,
  xpRequiredForLevel
} from '../core/progression';
import type { MultiplayerRoomManager } from '../net/multiplayer';
import type { HorizonWorldNetwork, WorldEventDef } from '../world/roadNetwork';
import type { ShowroomCamPreset } from '../render/showroom';
import {
  AVATAR_COLORS,
  AVATAR_PRESETS,
  getCarThumbUrl,
  renderAvatarSvg,
  seasonIcon,
  uiIcon
} from './icons';

export type HorizonTabId =
  | 'home'
  | 'events'
  | 'garage'
  | 'autoshow'
  | 'upgrade'
  | 'festival'
  | 'online'
  | 'wiki'
  | 'settings';

export type SettingsCategoryId = 'graphics' | 'difficulty' | 'audio' | 'controls' | 'career';

export interface GpuDiagnosticInfo {
  name: string;
  isSoftware: boolean;
}

export interface HorizonUICallbacks {
  onSelectCarPreview: (team: TeamConfig) => void;
  onCameraPreset: (preset: ShowroomCamPreset) => void;
  onSeasonChange: (season: SeasonType) => void;
  onSettingsChanged: () => void;
  onLaunchOpenWorld: (opts: { online: boolean; eventId?: string; roomCode?: string }) => void;
  onLaunchClassicCircuit: (trackId: string, mode: GameMode) => void;
  onOpenWheelspin: (mode: 'single' | 'super') => void;
  onRadioChange?: (station: 'pulse' | 'bass' | 'synth' | 'off') => void;
  onRequestWebHID?: () => Promise<string>;
  onShowroomRev?: () => void;
}

const PI_COLORS: Record<PIClass, string> = {
  D: '#38bdf8',
  C: '#f59e0b',
  B: '#f97316',
  A: '#ef4444',
  S1: '#a855f7',
  S2: '#3b82f6',
  X: '#10b981'
};

const PAINT_SWATCHES = [
  '#dc2626', '#ff1464', '#f97316', '#ffb703', '#22c55e', '#00d4ff',
  '#2563eb', '#6366f1', '#9333ea', '#f8fafc', '#94a3b8', '#111827'
];

const FINISH_OPTIONS: Array<{ id: PaintFinishType; label: string }> = [
  { id: 'default', label: 'Originale' },
  { id: 'metallic', label: 'Metallizzato' },
  { id: 'matte', label: 'Opaco' },
  { id: 'chrome', label: 'Cromo' },
  { id: 'pearl', label: 'Perla' },
  { id: 'chameleon', label: 'Camaleonte' },
  { id: 'carbon', label: 'Carbonio' }
];

const SEASON_LABELS: Record<SeasonType, string> = {
  spring: 'PRIMAVERA',
  summer: 'ESTATE',
  autumn: 'AUTUNNO',
  winter: 'INVERNO'
};

interface EventRichMeta {
  evId: string;
  badge: string;
  accent: string;
  photo: string;
  gallery: string[];
  location: string;
  routeDesc: string;
  howToWin: string;
}

const FEATURED_OW_EVENTS: EventRichMeta[] = [
  {
    evId: 'race_goliath',
    badge: 'THE GOLIATH · 18 KM',
    accent: '#ffb703',
    photo: './assets/events/goliath_v30.webp',
    gallery: ['./assets/events/goliath_v30.webp', './assets/events/downtown_v30.webp', './assets/events/canyon_v30.webp'],
    location: 'Giro Completo Horizon Valley (Tutti i 10 Biomi · 28 Checkpoint)',
    routeDesc: 'L’endurance leggendaria da oltre 18 km che attraversa il Ponte Sospeso 800m, Costa Azzurra, Neon Downtown, Horizon Stunt Stadium, Passo Alpino, Red Canyon e Lago Smeraldo!',
    howToWin: 'Taglia tutti i 28 checkpoint senza errori per incassare +85.000 CR, +2 Horizon Wheelspin e completare la sfida Leggenda della Playlist!'
  },
  {
    evId: 'forzathon_live_hub',
    badge: 'FORZATHON LIVE · 3 ROUND',
    accent: '#ff1464',
    photo: './assets/events/stadium_v30.webp',
    gallery: ['./assets/events/stadium_v30.webp', './assets/events/roof_v30.webp', './assets/events/festival.webp'],
    location: 'Horizon Festival Arena · Evento a Tempo 3 Round',
    routeDesc: 'Sfida continua in 3 round consecutivi (Sprint >180 km/h → Drift 25.000 pts → Salti & Alta Velocità) con timer globale da 4 minuti.',
    howToWin: 'Supera tutti e 3 i round prima dello scadere del tempo per vincere subito +150 Forzathon Points, +35.000 CR e 1 Super Wheelspin!'
  },
  {
    evId: 'ds_downtown_roof',
    badge: 'SALTO TETTO DOWNTOWN',
    accent: '#00d4ff',
    photo: './assets/events/roof_v30.webp',
    gallery: ['./assets/events/roof_v30.webp', './assets/events/downtown_v30.webp', './assets/events/downtown_night_v30.webp'],
    location: 'Coastal City · Parcheggio Multipiano Gymkhana (Quota 10.4m)',
    routeDesc: 'Sali sulla rampa del parcheggio multipiano di Downtown, attraversa il tetto Neon Gymkhana e lanciati nel vuoto sopra il Boulevard tra i grattacieli!',
    howToWin: 'Sfrutta tutta la lunghezza del tetto per lanciarti oltre i 200 km/h e superare i 240 metri per le 3 stelle.'
  },
  {
    evId: 'race_baja_canyon',
    badge: 'RED CANYON BAJA 500',
    accent: '#f97316',
    photo: './assets/events/canyon_v30.webp',
    gallery: ['./assets/events/canyon_v30.webp', './assets/events/goliath_v30.webp', './assets/events/alpine.webp'],
    location: 'Red Canyon & Baja Desert · Arco Naturale & Parco Eolico',
    routeDesc: 'Rally ad alta velocità sulla sabbia rossa del Canyon passando sotto l’Arco Naturale in roccia e sotto le 18 turbine eoliche giganti.',
    howToWin: 'Usa AWD, Gomme Rally e Sospensioni Offroad per mantenere massima trazione su sabbia e sterrato.'
  },
  {
    evId: 'race_stadium_gp',
    badge: 'AUTODROMO HORIZON CUP',
    accent: '#10b981',
    photo: './assets/events/stadium_v30.webp',
    gallery: ['./assets/events/stadium_v30.webp', './assets/events/monza.webp', './assets/events/festival.webp'],
    location: 'Horizon Stunt Stadium · Circuito Permanente Nord-Est',
    routeDesc: 'Circuito asfaltato velocissimo con cordoli racing che circonda la colossale Arena Stunt illuminata da 8 torri faro.',
    howToWin: 'Sfrutta l’aerodinamica in curva veloce e stacca al limite sui cordoli rosso-bianchi per scendere sotto i 50 secondi.'
  },
  {
    evId: 'drag_quarter',
    badge: 'DRAG 1/4 MIGLIO',
    accent: '#f97316',
    photo: './assets/events/drag.webp',
    gallery: ['./assets/events/drag.webp', './assets/events/festival.webp', './assets/events/sprint.webp'],
    location: 'Aeroporto Horizon · Pista Principale 402m',
    routeDesc: 'Sfida pura di accelerazione da fermo sulla pista in cemento dell’Aeroporto Horizon con semaforo NHRA Christmas Tree reale.',
    howToWin: 'Scatta appena si accende la luce VERDE senza anticipare. Usa trazione AWD e gomme Slick in Officina per scendere sotto i 9.5 secondi!'
  },
  {
    evId: 'dz_port_park',
    badge: 'DRIFT ZONE',
    accent: '#ff1464',
    photo: './assets/events/drift.webp',
    gallery: ['./assets/events/drift.webp', './assets/events/rain.webp', './assets/events/festival.webp'],
    location: 'Porto Industriale & Piazzale Container',
    routeDesc: 'Percorso tecnico tra container e gru portuali disegnato per concatenare derapate lunghe e cambi di direzione fluidi.',
    howToWin: 'Mantieni un angolo di sbandata tra 20° e 55° usando [SPAZIO] per iniziare il traverso e dosando gas e controsterzo.'
  },
  {
    evId: 'hillclimb_alpine',
    badge: 'SCALATA 12 TORNANTI',
    accent: '#22c55e',
    photo: './assets/events/tunnel_v30.webp',
    gallery: ['./assets/events/tunnel_v30.webp', './assets/events/alpine.webp', './assets/events/winter.webp'],
    location: 'Passo Alpino · 12 Tornanti · 2 Tunnel 3D · Quota 140m',
    routeDesc: 'Salita mozzafiato stile Passo dello Stelvio con 12 tornanti, Borgo Alpino San Marco e 2 nuovi tunnel 3D con eco reale dello scarico!',
    howToWin: 'Frena dritto prima di ogni tornante, sfiora l’Apex interno e goditi il rombo nei tunnel alpini.'
  },
  {
    evId: 'race_street_scene',
    badge: 'MIDNIGHT NEON DOWNTOWN',
    accent: '#a855f7',
    photo: './assets/events/downtown_night_v30.webp',
    gallery: ['./assets/events/downtown_night_v30.webp', './assets/events/downtown_v30.webp', './assets/events/roof_v30.webp'],
    location: 'Coastal City & Grattacieli Neon',
    routeDesc: 'Gara clandestina notturna ad alta tensione tra i grattacieli illuminati di Coastal City, gli skybridge neon e il traffico aperto.',
    howToWin: 'Attenzione agli incroci a 90° e alle volanti Interceptor: traiettorie pulite e gas spalancato sui rettilinei.'
  },
  {
    evId: 'race_dirt_rally',
    badge: 'DIRT RALLY',
    accent: '#eab308',
    photo: './assets/events/winter.webp',
    gallery: ['./assets/events/winter.webp', './assets/events/alpine.webp', './assets/events/desert_gp.webp'],
    location: 'Sentieri Sterrati del Lago Smeraldo',
    routeDesc: 'Speciale Rally mista su sterrato, fango e ghiaia attorno al Lago Smeraldo.',
    howToWin: 'Monta Pneumatici Rally e Sospensioni Offroad + Trazione AWD in Officina per avere trazione totale.'
  }
];

const GP_TRACK_RICH: Record<string, { photo: string; gallery: string[]; desc: string; tip: string }> = {
  monza: {
    photo: './assets/events/monza.webp',
    gallery: ['./assets/events/monza.webp', './assets/events/sprint.webp', './assets/events/festival.webp'],
    desc: 'Il Tempio della Velocità immerso nel parco alberato: staccate violente da 340 km/h, chicane tecniche e la mitica Curva Parabolica.',
    tip: 'Sulle monoposto F1 usa il DRS [SHIFT] nei rettilinei principali per guadagnare +18 km/h in sorpasso.'
  },
  alpine: {
    photo: './assets/events/alpine_gp.webp',
    gallery: ['./assets/events/alpine_gp.webp', './assets/events/alpine.webp', './assets/events/winter.webp'],
    desc: 'Circuito montano veloce con saliscendi naturali, curve in appoggio ad alta velocità e foreste di conifere.',
    tip: 'Carica bene l’aerodinamica e sfrutta tutti i cordoli rosso-bianchi per mantenere velocità di percorrenza.'
  },
  desert: {
    photo: './assets/events/desert_gp.webp',
    gallery: ['./assets/events/desert_gp.webp', './assets/events/drag.webp', './assets/events/monza.webp'],
    desc: 'Tracciato moderno nel deserto al tramonto con curve a raggio variabile e lunghe zone di frenata in appoggio.',
    tip: 'Gestisci bene il surriscaldamento gomme nelle curve lunghe ed evita di finire sulla sabbia esterna.'
  },
  city: {
    photo: './assets/events/city_gp.webp',
    gallery: ['./assets/events/city_gp.webp', './assets/events/rain.webp', './assets/events/drift.webp'],
    desc: 'Circuito cittadino notturno tra grattacieli illuminati e muretti a filo pista: zero margine di errore!',
    tip: 'La precisione in staccata vale più della velocità pura: sfiora i muretti in uscita senza toccarli.'
  }
};

const GP_MODES: Array<{ id: GameMode; name: string; sub: string }> = [
  { id: 'quick_race', name: 'Gara Veloce GP', sub: 'Griglia 10 Auto · 3 Giri' },
  { id: 'time_attack', name: 'Time Attack', sub: 'Giro Secco & Ghost' },
  { id: 'knockout', name: 'Eliminazione', sub: 'Ultimo eliminato ogni giro' },
  { id: 'cops_robbers', name: 'Guardie e Ladri', sub: 'Inseguimento ad alta velocità' },
  { id: 'infection', name: 'Infezione Virus', sub: 'Sopravvivi al contagio in pista' }
];

const HORIZON_WIKI_CATEGORY: WikiCategory = {
  id: 'horizon_ow',
  tabLabel: '0. HORIZON VALLEY 3.0',
  articles: [
    {
      badge: 'OPEN WORLD 5.5 KM',
      badgeColor: '#ff1464',
      title: 'Horizon Valley Expanded: 10 Biomi, Case & Mondo Vivo',
      subtitle: 'Superficie 3× più grande con Città Neon, Ponte Sospeso 800m, Red Canyon e Stunt Stadium',
      body: 'Horizon Valley 3.0 è un mondo aperto continuo da <strong>5.5 × 5.5 km</strong> con <strong>10 Biomi</strong>: Festival Hub, Autostrada, Aeroporto Drag, Passo Alpino (+2 Tunnel 3D), Porto Drift, Lago Smeraldo, <strong>Coastal City &amp; Neon Downtown</strong> (con Parcheggio Multipiano Gymkhana!), <strong>Costa Mediterranea &amp; Ponte Sospeso 800m</strong>, <strong>Red Canyon &amp; Baja Desert</strong> e <strong>Horizon Stunt Stadium</strong>.<br>• <strong>4 Case del Giocatore:</strong> Acquista <em>Villa Costa Azzurra</em> per sbloccare il <strong>Viaggio Rapido Gratis ovunque</strong>!<br>• <strong>650+ Oggetti Distruttibili &amp; Polizia Free-Roam:</strong> Travolgi staccionate, coni e cactus per alimentare la Skill Chain, oppure semina le volanti Interceptor!',
      proTip: 'Apri la Mappa [M] in vista Sputnik Satellite o Vista 3D Live per individuare le 4 Case, i 40 Cartelli Bonus, i 7 Barn Finds e avviare The Goliath (18 km)!'
    },
    {
      badge: 'DRIFT & SKILL CHAIN',
      badgeColor: '#ffb703',
      title: 'Come fare Drift Perfetti e Moltiplicatori Skill ×5.0',
      subtitle: 'Tecnica del freno a mano [SPAZIO] e gestione della catena punti',
      body: 'Premendo <strong>[SPAZIO]</strong> in ingresso curva blocchi le ruote posteriori innescando il sovrasterzo controllato. Rilascia il freno a mano, controsterza nella direzione della sbandata e modula il gas.<br>• <strong>Catena Skill:</strong> Concatena <em>Drift, Velocità, Quasi Incidente, Salto e Distruzione</em> per far salire il moltiplicatore fino a <strong>×5.0</strong> e accumulare <strong>Punti Abilità (SP)</strong> per la Maestria Auto.<br>• <strong>Riavvolgimento [BACKSPACE]:</strong> Sbagliato una curva? Premi Backspace per tornare indietro fino a 10 secondi!',
      proTip: 'Per il massimo punteggio Drift, compra in Officina il preset BUILD DRIFT (trazione RWD + gomme Drift + sospensioni dedicate).'
    },
    {
      badge: 'OFFICINA 3D & CLASSI PI',
      badgeColor: '#00d4ff',
      title: 'Upgrade 3D Visibili, Classi PI (D → X) e Wheelspin Esclusive',
      subtitle: 'Personalizza prestazioni reali ed estetica aerodinamica sulla tua supercar',
      body: 'Ogni veicolo ha un <strong>Performance Index (PI)</strong> calcolato da potenza, peso, aderenza e trazione (classi D, C, B, A, S1, S2, X).<br>• <strong>Kit Carrozzeria 3D Visibili:</strong> Acquistando <em>Aerodinamica Forza GT Stage 1/2</em> monti dal vivo Splitter anteriore in carbonio, Minigonne, Diffusore e un <strong>Alettone Posteriore GT3 Swan-Neck</strong>! Lo <em>Scarico Stage 1/2</em> installa terminali in <strong>Titanio Bruciato Blu</strong>.<br>• <strong>Esclusiva Wheelspin:</strong> Quasi tutte le supercar si comprano nell’Autoshow con i Crediti, ma la leggendaria <strong>Koenigsegg Jesko</strong> è drop esclusivo della Fortune Wheelspin!',
      proTip: 'Premi [L] durante la guida per aprire la Telemetria Live Forza (CV, RPM, Forza G, temperatura gomme e grip).'
    },
    {
      badge: 'CONVOY ONLINE',
      badgeColor: '#22c55e',
      title: 'Horizon Life Multiplayer & Forza Link Quick-Chat',
      subtitle: 'Guida in tempo reale con altri piloti nella stessa mappa',
      body: 'Entra in <strong>Horizon Life</strong> o crea una stanza Convoy privata dalla scheda ONLINE: puoi condividere il link invito o aprire una seconda scheda del browser per testare subito la guida sincronizzata.<br>• <strong>Sfida Testa a Testa [X]:</strong> Avvicinati a un altro pilota e premi [X] per lanciare una gara sprint istantanea.<br>• <strong>Quick-Chat [1-4]:</strong> Usa i tasti 1, 2, 3 e 4 mentre guidi per inviare messaggi rapidi al Convoy ("Seguimi!", "Bella derapata!", "Gara Drag?", "Andiamo!").',
      proTip: 'Clicca sul tuo Profilo in alto a destra nel menu per scegliere il tuo Nome Pilota personalizzato e il tuo Avatar SVG!'
    }
  ]
};

interface KeyDef {
  code: string;
  label: string;
  w?: number;
  group?: 'drive' | 'action' | 'view' | 'social';
  title?: string;
  desc?: string;
}

const KEYBOARD_ROWS: KeyDef[][] = [
  [
    { code: 'ESC', label: 'ESC', w: 1.35, group: 'view', title: 'Menu Pausa & Impostazioni Live', desc: 'Mette in pausa la guida e apre accesso diretto a Impostazioni Grafica, HUD, Comandi, Mappa e Foto.' },
    { code: '1', label: '1', group: 'social', title: 'Quick-Chat #1: "Seguimi!"', desc: 'Invia un messaggio rapido Forza Link al Convoy.' },
    { code: '2', label: '2', group: 'social', title: 'Quick-Chat #2: "Bella derapata!"', desc: 'Complimenta gli altri piloti nel Convoy.' },
    { code: '3', label: '3', group: 'social', title: 'Quick-Chat #3: "Drag all’Aeroporto?"', desc: 'Invita il Convoy alla pista Drag 1/4 di Miglio.' },
    { code: '4', label: '4', group: 'social', title: 'Quick-Chat #4: "Via! Al massimo!"', desc: 'Segnale di partenza rapida per il Convoy.' },
    { code: '5', label: '5' }, { code: '6', label: '6' }, { code: '7', label: '7' }, { code: '8', label: '8' }, { code: '9', label: '9' }, { code: '0', label: '0' },
    { code: 'BACKSPACE', label: 'BACKSPACE', w: 2.2, group: 'action', title: 'Riavvolgimento Forza (Rewind)', desc: 'Riavvolge il tempo fino a 10 secondi indietro per ripetere curve, salti o evitare incidenti!' }
  ],
  [
    { code: 'TAB', label: 'TAB', w: 1.45 },
    { code: 'Q', label: 'Q', group: 'drive', title: 'Scala Marcia (Cambio Manuale)', desc: 'Scala una marcia verso il basso quando il Cambio Manuale è attivo.' },
    { code: 'W', label: 'W', group: 'drive', title: 'Acceleratore', desc: 'Accelera in avanti. Se stai andando in retromarcia, frena subito e riparte in avanti!' },
    { code: 'E', label: 'E', group: 'drive', title: 'Sali Marcia (Cambio Manuale)', desc: 'Passa alla marcia superiore quando il Cambio Manuale è attivo.' },
    { code: 'R', label: 'R', group: 'action', title: 'Ripristina Auto su Strada', desc: 'Riposiziona istantaneamente la tua auto dritta sulla carreggiata più vicina.' },
    { code: 'T', label: 'T', group: 'social', title: 'Clacson Personalizzato', desc: 'Suona il clacson equipaggiato (udibile anche dagli altri giocatori online!).' },
    { code: 'Y', label: 'Y', group: 'action', title: 'Riavvolgimento Rapido (Alt)', desc: 'Tasto alternativo stile controller Xbox [Y] per il Riavvolgimento Forza.' },
    { code: 'U', label: 'U' }, { code: 'I', label: 'I' }, { code: 'O', label: 'O' }, { code: 'P', label: 'P' },
    { code: 'ENTER', label: 'INVIO', w: 2.1, group: 'action', title: 'Avvia Evento al Portale', desc: 'Quando sei fermo su un Portale Evento 3D in Horizon Valley, avvia la gara o il PR Stunt.' }
  ],
  [
    { code: 'CAPS', label: 'CAPS', w: 1.7 },
    { code: 'A', label: 'A', group: 'drive', title: 'Sterza a Sinistra', desc: 'Sterzata progressiva verso sinistra con controsterzo assistito nel drift.' },
    { code: 'S', label: 'S', group: 'drive', title: 'Freno / Retromarcia', desc: 'Frena fino all’arresto completo; da fermo inserisce la Retromarcia (R).' },
    { code: 'D', label: 'D', group: 'drive', title: 'Sterza a Destra', desc: 'Sterzata progressiva verso destra.' },
    { code: 'F', label: 'F', group: 'view', title: 'Modalità Foto & Drone Libero', desc: 'Congela il mondo 3D per muovere il drone, regolare apertura, filtri ed esportare foto.' },
    { code: 'G', label: 'G' }, { code: 'H', label: 'H' }, { code: 'J', label: 'J' }, { code: 'K', label: 'K' },
    { code: 'L', label: 'L', group: 'view', title: 'Telemetria Live Forza', desc: 'Mostra/nasconde il pannello Telemetria in tempo reale (CV, RPM, Forza G, Gomme, Slip).' }
  ],
  [
    { code: 'SHIFT', label: 'SHIFT', w: 2.15, group: 'action', title: 'DRS Ala Mobile (Solo F1 GP)', desc: 'Apre il flap DRS sui rettilinei dei Circuiti GP con monoposto F1. Disattivato sulle stradali per realismo!' },
    { code: 'Z', label: 'Z' },
    { code: 'X', label: 'X', group: 'social', title: 'Sfida Testa a Testa (H2H)', desc: 'Sfida istantaneamente un rivale vicino in Horizon Valley ad uno sprint improvvisato!' },
    { code: 'C', label: 'C', group: 'view', title: 'Cambia Telecamera (4 Visuali)', desc: 'Alterna tra Chase Lontana, Chase Vicina, Cofano e Abitacolo Cockpit 3D.' },
    { code: 'V', label: 'V' }, { code: 'B', label: 'B' },
    { code: 'N', label: 'N', group: 'social', title: 'Cambia Stazione Radio Festival', desc: 'Scorre tra Horizon Pulse, Bass Arena, Synthwave e Radio Spenta.' },
    { code: 'M', label: 'M', group: 'view', title: 'Mappa Interattiva (Stradale / Sputnik / 3D)', desc: 'Apre la Mappa del Mondo con 3 livelli visivi, GPS automatico e Viaggio Rapido.' },
    { code: 'UP', label: '↑', group: 'drive', title: 'Acceleratore (Frecce)', desc: 'Alternativa al tasto W per accelerare.' }
  ],
  [
    { code: 'CTRL', label: 'CTRL', w: 1.5 },
    { code: 'ALT', label: 'ALT', w: 1.3 },
    { code: 'SPACE', label: 'SPAZIO — FRENO A MANO / DRIFT', w: 6.4, group: 'action', title: 'Freno a Mano (Innesca Drift)', desc: 'Blocca il retrotreno per avviare derapate lunghe e tornanti stretti.' },
    { code: 'LEFT', label: '←', group: 'drive', title: 'Sterza Sinistra (Frecce)', desc: 'Alternativa al tasto A.' },
    { code: 'DOWN', label: '↓', group: 'drive', title: 'Freno / Retro (Frecce)', desc: 'Alternativa al tasto S.' },
    { code: 'RIGHT', label: '→', group: 'drive', title: 'Sterza Destra (Frecce)', desc: 'Alternativa al tasto D.' }
  ]
];

export class HorizonUIController {
  public activeTab: HorizonTabId = 'home';
  private settingsCat: SettingsCategoryId = 'graphics';
  private upgradeSubTab: 'mech' | 'visual' | 'mastery' = 'mech';
  private garageFilter: 'all' | 'road' | 'f1' | 'fav' = 'all';
  private selectedCarId: string;
  private liveFpsText = '60 FPS · 16.6ms';

  // Events Inspector state
  private eventsFilter: 'all' | 'ow' | 'gp' = 'all';
  private selectedEventKey = 'ow:race_goliath';
  private selectedEventPhotoIdx = 0;
  private selectedGpMode: GameMode = 'quick_race';

  // Wiki state
  private wikiCatIdx = 0;

  // Interactive Keyboard inspector state
  private selectedKeyCode = 'W';

  private root: HTMLElement;
  private navButtons: Map<HorizonTabId, HTMLButtonElement> = new Map();
  private contentHost: HTMLElement;

  constructor(
    private readonly career: CareerManager,
    private readonly settings: GameSettings,
    private readonly mp: MultiplayerRoomManager,
    private readonly network: HorizonWorldNetwork,
    private readonly callbacks: HorizonUICallbacks,
    private readonly gpuInfo: GpuDiagnosticInfo = { name: 'WebGL2 GPU', isSoftware: false }
  ) {
    this.root = document.getElementById('fh4-menu-overlay') as HTMLElement;
    this.contentHost = document.getElementById('fh4-tab-content') as HTMLElement;
    this.selectedCarId = this.settings.teamId || this.career.profile.ownedCarIds[0] || 'bmw_m4';

    // Sync saved driver name from career profile to multiplayer on startup
    if (this.career.profile.driverName && this.career.profile.driverName !== 'PILOTA') {
      this.mp.setDriverName(this.career.profile.driverName);
    } else if (this.mp.driverName) {
      this.career.profile.driverName = this.mp.driverName;
    }

    this._mountGpuDiagnosticBanner();
    this._bindTopNav();
    this.refreshHeader();
    this.setTab('home');
  }

  private _mountGpuDiagnosticBanner(): void {
    if (!this.gpuInfo.isSoftware) return;
    const existing = document.getElementById('fh4-gpu-warn-bar');
    if (existing) existing.remove();
    const bar = document.createElement('div');
    bar.id = 'fh4-gpu-warn-bar';
    bar.className = 'fh4-gpu-warn-bar';
    bar.innerHTML = `
      <div>
        <strong>GPU DEDICATA NON ATTIVA NEL BROWSER</strong> — WebGL sta usando il rendering CPU (<code>${this.gpuInfo.name}</code>), causando lag e grafica ridotta.
        Per sbloccare <strong>120+ FPS &amp; Grafica RTX Ultra</strong>:
        <strong>1)</strong> Apri <code>chrome://settings/system</code> e attiva <strong>"Usa accelerazione grafica quando disponibile"</strong> (riavvia il browser) ·
        <strong>2)</strong> Windows → Impostazioni → Schermo → Grafica → Browser → <strong>Prestazioni elevate (RTX/GPU dedicata)</strong>.
      </div>
      <button class="fh4-gpu-warn-close" id="fh4-gpu-warn-close" title="Chiudi avviso">✕</button>
    `;
    this.root.insertBefore(bar, this.contentHost);
    bar.querySelector('#fh4-gpu-warn-close')?.addEventListener('click', () => bar.remove());
  }

  public updateLiveFps(fps: number, frameMs: number): void {
    this.liveFpsText = `${Math.round(fps)} FPS · ${frameMs.toFixed(1)}ms`;
    document.querySelectorAll('.fh4-live-fps-sync').forEach((el) => {
      el.textContent = this.liveFpsText;
    });
  }

  public getSelectedTeam(): TeamConfig {
    return TEAMS.find((t) => t.id === this.selectedCarId) ?? TEAMS[0];
  }

  public setSelectedCarId(id: string): void {
    this.selectedCarId = id;
    this.settings.teamId = id;
  }

  public show(): void {
    this.root.classList.remove('hidden');
    this.refreshHeader();
    this.renderActiveTab();
  }

  public hide(): void {
    this.root.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.root.classList.contains('hidden');
  }

  private _bindTopNav(): void {
    const tabs: HorizonTabId[] = ['home', 'events', 'garage', 'autoshow', 'upgrade', 'festival', 'online', 'wiki', 'settings'];
    tabs.forEach((tab) => {
      const btn = document.querySelector<HTMLButtonElement>(`#fh4-nav-${tab}`);
      if (btn) {
        this.navButtons.set(tab, btn);
        btn.addEventListener('click', () => this.setTab(tab));
      }
    });

    document.getElementById('fh4-nav-wheelspin')?.addEventListener('click', () => {
      const mode = this.career.profile.superWheelspins > 0 ? 'super' : 'single';
      this.callbacks.onOpenWheelspin(mode);
    });

    document.getElementById('fh4-hdr-profile-btn')?.addEventListener('click', () => {
      this._openProfileModal();
    });

    document.getElementById('fh4-hdr-season-btn')?.addEventListener('click', () => {
      const order: SeasonType[] = ['autumn', 'winter', 'spring', 'summer'];
      const cur = this.settings.season || 'autumn';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      this.settings.season = next;
      this.callbacks.onSeasonChange(next);
      this.refreshHeader();
      if (this.activeTab === 'home' || this.activeTab === 'events') this.renderActiveTab();
    });
  }

  private _openProfileModal(): void {
    const modal = document.getElementById('fh4-profile-modal');
    const body = document.getElementById('fh4-profile-body');
    if (!modal || !body) return;

    let draftName = this.career.profile.driverName || this.mp.driverName || 'APEX DRIVER';
    let draftAvatar = this.career.profile.avatarId || 'helmet';
    let draftColor = this.career.profile.avatarColor || '#ff1464';

    const renderBody = () => {
      body.innerHTML = `
        <div class="fh4-prof-preview">
          ${renderAvatarSvg(draftAvatar, draftColor, 54)}
          <div>
            <div class="fh4-kicker">ANTEPRIMA BADGE PILOTA</div>
            <strong class="fh4-prof-name-prev">${(draftName || 'APEX DRIVER').toUpperCase()}</strong>
            <div class="fh4-muted">LV ${this.career.profile.level} · ${this.career.profile.credits.toLocaleString()} CR</div>
          </div>
        </div>

        <div class="fh4-field-label" style="margin-top:14px">NOME ACCOUNT / PILOTA (VISIBILE ANCHE ONLINE)</div>
        <input type="text" id="fh4-prof-name-inp" class="fh4-input" maxlength="16" value="${draftName}" placeholder="Es. KimiApex, DriftKing..." />

        <div class="fh4-field-label" style="margin-top:14px">SCEGLI AVATAR PFP</div>
        <div class="fh4-avatar-grid">
          ${AVATAR_PRESETS.map((av) => `
            <button type="button" class="fh4-avatar-pick ${draftAvatar === av.id ? 'active' : ''}" data-av-id="${av.id}" title="${av.label}">
              ${renderAvatarSvg(av.id, draftColor, 36)}
              <span>${av.label}</span>
            </button>
          `).join('')}
        </div>

        <div class="fh4-field-label" style="margin-top:14px">COLORE BADGE</div>
        <div class="fh4-swatch-grid">
          ${AVATAR_COLORS.map((hex) => `
            <button type="button" class="fh4-swatch-btn ${draftColor === hex ? 'active' : ''}" data-av-col="${hex}" style="background:${hex}"></button>
          `).join('')}
        </div>

        <div class="fh4-inline-actions" style="margin-top:18px;justify-content:flex-end">
          <button type="button" class="fh4-btn-ghost" id="fh4-prof-cancel">ANNULLA</button>
          <button type="button" class="fh4-btn-primary" id="fh4-prof-save">SALVA PROFILO</button>
        </div>
      `;

      const nameInp = body.querySelector<HTMLInputElement>('#fh4-prof-name-inp');
      nameInp?.addEventListener('input', () => {
        draftName = nameInp.value.slice(0, 16);
        const prev = body.querySelector('.fh4-prof-name-prev');
        if (prev) prev.textContent = (draftName || 'APEX DRIVER').toUpperCase();
      });

      body.querySelectorAll<HTMLButtonElement>('[data-av-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draftAvatar = btn.dataset.avId || 'helmet';
          renderBody();
        });
      });

      body.querySelectorAll<HTMLButtonElement>('[data-av-col]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draftColor = btn.dataset.avCol || '#ff1464';
          renderBody();
        });
      });

      body.querySelector('#fh4-prof-cancel')?.addEventListener('click', () => {
        modal.classList.add('hidden');
      });

      body.querySelector('#fh4-prof-save')?.addEventListener('click', () => {
        const clean = (draftName.trim() || 'APEX DRIVER').slice(0, 16);
        this.career.profile.driverName = clean;
        this.career.profile.avatarId = draftAvatar;
        this.career.profile.avatarColor = draftColor;
        this.career.save();
        this.mp.setDriverName(clean);
        this.refreshHeader();
        modal.classList.add('hidden');
        if (this.activeTab === 'online') this.renderActiveTab();
      });
    };

    renderBody();
    modal.classList.remove('hidden');
  }

  public setTab(tab: HorizonTabId): void {
    this.activeTab = tab;
    this.navButtons.forEach((btn, id) => btn.classList.toggle('active', id === tab));

    if (tab === 'home' || tab === 'events' || tab === 'online' || tab === 'festival' || tab === 'wiki') {
      this.callbacks.onCameraPreset('home');
    } else if (tab === 'garage' || tab === 'autoshow') {
      this.callbacks.onCameraPreset('garage');
    } else if (tab === 'upgrade') {
      this.callbacks.onCameraPreset(this.upgradeSubTab === 'visual' ? 'paint' : 'upgrade');
    } else if (tab === 'settings') {
      this.callbacks.onCameraPreset('forzavista');
    }

    this.renderActiveTab();
  }

  public refreshHeader(): void {
    const p = this.career.profile;
    const setText = (id: string, val: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    const season = this.settings.season || 'autumn';
    const displayName = (p.driverName || this.mp.driverName || 'APEX DRIVER').toUpperCase();
    setText('fh4-hdr-driver', displayName);
    setText('fh4-hdr-lvl', `${p.prestige > 0 ? `★${p.prestige} ` : ''}LV ${p.level}`);
    setText('fh4-hdr-cr', `${p.credits.toLocaleString()} CR`);

    const avHost = document.getElementById('fh4-hdr-avatar');
    if (avHost) {
      avHost.innerHTML = renderAvatarSvg(p.avatarId || 'helmet', p.avatarColor || '#ff1464', 30);
    }

    const seasonEl = document.getElementById('fh4-hdr-season');
    if (seasonEl) {
      seasonEl.innerHTML = `${seasonIcon(season, 13)}<span>${SEASON_LABELS[season]}</span>`;
    }

    const xpFill = document.getElementById('fh4-hdr-xp-fill');
    if (xpFill) {
      const req = xpRequiredForLevel(p.level);
      const pct = Math.min(100, (p.xp / Math.max(1, req)) * 100);
      xpFill.style.width = `${pct.toFixed(1)}%`;
    }
  }

  public renderActiveTab(): void {
    this.refreshHeader();
    if (this.activeTab === 'home') this._renderHome();
    else if (this.activeTab === 'events') this._renderEvents();
    else if (this.activeTab === 'garage') this._renderCarBrowser('garage');
    else if (this.activeTab === 'autoshow') this._renderCarBrowser('autoshow');
    else if (this.activeTab === 'upgrade') this._renderUpgradeWorkshop();
    else if (this.activeTab === 'festival') this._renderFestival();
    else if (this.activeTab === 'online') this._renderOnline();
    else if (this.activeTab === 'wiki') this._renderWiki();
    else if (this.activeTab === 'settings') this.renderSettingsInto(this.contentHost);
  }

  private _piBadgeHtml(piClass: PIClass, pi: number): string {
    const col = PI_COLORS[piClass] || '#ff1464';
    return `<span class="fh4-pi-badge"><span class="fh4-pi-cls" style="background:${col}">${piClass}</span><span class="fh4-pi-num">${pi}</span></span>`;
  }

  private _renderHome(): void {
    const team = this.getSelectedTeam();
    const spec = computeEffectiveCarSpec(team, this.career.getUpgrades(team.id));
    const p = this.career.profile;
    const wsBadge = p.superWheelspins > 0 && p.wheelspins > 0
      ? `${p.superWheelspins}+${p.wheelspins}`
      : p.superWheelspins > 0
        ? `${p.superWheelspins}S`
        : p.wheelspins > 0
          ? `${p.wheelspins}`
          : '';

    this.contentHost.innerHTML = `
      <div class="fh4-home-layout">
        <div class="fh4-home-car-badge">
          <div class="fh4-home-car-row">
            <h1>${team.name}</h1>
            ${this._piBadgeHtml(spec.piClass, spec.pi)}
          </div>
          <div class="fh4-home-specs-inline">
            <span>${spec.powerHP} CV</span>
            <span>${spec.drivetrain}</span>
            <span>${spec.mass} KG</span>
            <button class="fh4-rev-chip" id="home-forzavista-rev" title="Sgasa il motore e lampeggia i fari nel Pavilion">
              ${uiIcon('rev', 13)}<span>SGASA / FARI</span>
            </button>
          </div>
        </div>

        <div class="fh4-bento-minimal">
          <button class="fh4-mtile fh4-mtile-play" id="home-drive-ow">
            <div class="fh4-mtile-ico">${uiIcon('play', 40)}</div>
            <div class="fh4-mtile-label">PLAY</div>
          </button>

          <button class="fh4-mtile fh4-mtile-online" id="home-drive-online">
            <div class="fh4-mtile-ico">${uiIcon('online', 36)}</div>
            <div class="fh4-mtile-label">ONLINE${this.mp.isConnected ? ` <span class="fh4-mtile-pill">${this.mp.members.length}</span>` : ''}</div>
          </button>

          <button class="fh4-mtile fh4-mtile-gold" id="home-open-ws">
            <div class="fh4-mtile-ico">${uiIcon('wheelspin', 36)}</div>
            <div class="fh4-mtile-label">WHEELSPIN${wsBadge ? ` <span class="fh4-mtile-pill">${wsBadge}</span>` : ''}</div>
          </button>

          <button class="fh4-mtile" id="home-open-events">
            <div class="fh4-mtile-ico">${uiIcon('events', 34)}</div>
            <div class="fh4-mtile-label">EVENTI E CIRCUITI</div>
          </button>

          <button class="fh4-mtile" id="home-open-garage">
            <div class="fh4-mtile-ico">${uiIcon('garage', 36)}</div>
            <div class="fh4-mtile-label">GARAGE</div>
          </button>

          <button class="fh4-mtile" id="home-open-upgrade">
            <div class="fh4-mtile-ico">${uiIcon('upgrade', 34)}</div>
            <div class="fh4-mtile-label">UPGRADE</div>
          </button>
        </div>
      </div>
    `;

    this.contentHost.querySelector('#home-forzavista-rev')?.addEventListener('click', () => {
      this.callbacks.onShowroomRev?.();
    });
    this.contentHost.querySelector('#home-drive-ow')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: false });
    });
    this.contentHost.querySelector('#home-drive-online')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: true });
    });
    this.contentHost.querySelector('#home-open-ws')?.addEventListener('click', () => {
      this.callbacks.onOpenWheelspin(p.superWheelspins > 0 ? 'super' : 'single');
    });
    this.contentHost.querySelector('#home-open-garage')?.addEventListener('click', () => this.setTab('garage'));
    this.contentHost.querySelector('#home-open-events')?.addEventListener('click', () => this.setTab('events'));
    this.contentHost.querySelector('#home-open-upgrade')?.addEventListener('click', () => this.setTab('upgrade'));
  }

  private _renderEvents(): void {
    const showOw = this.eventsFilter === 'all' || this.eventsFilter === 'ow';
    const showGp = this.eventsFilter === 'all' || this.eventsFilter === 'gp';

    const owCards = showOw ? FEATURED_OW_EVENTS.map((f) => {
      const ev = this.network.events.find((e) => e.id === f.evId) as WorldEventDef | undefined;
      if (!ev) return '';
      const rec = this.career.profile.prStuntRecords[ev.id];
      const stars = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '☆☆☆';
      const sel = this.selectedEventKey === `ow:${ev.id}`;
      return `
        <button class="fh4-ev-photo-card ${sel ? 'selected' : ''}" data-sel-ev="ow:${ev.id}" style="--ev-accent:${f.accent}">
          <div class="fh4-ev-photo-wrap">
            <img src="${f.photo}" alt="${ev.name}" loading="lazy" />
            <span class="fh4-ev-badge" style="background:${f.accent}">${f.badge}</span>
            <span class="fh4-ev-stars-pill">${stars}</span>
          </div>
          <div class="fh4-ev-card-foot">
            <div class="fh4-ev-name">${ev.name}</div>
            <div class="fh4-ev-sub">${f.location}</div>
          </div>
        </button>
      `;
    }).join('') : '';

    const gpCards = showGp ? TRACKS.map((tr) => {
      const rich = GP_TRACK_RICH[tr.id] ?? GP_TRACK_RICH.monza;
      const sel = this.selectedEventKey === `gp:${tr.id}`;
      return `
        <button class="fh4-ev-photo-card ${sel ? 'selected' : ''}" data-sel-ev="gp:${tr.id}" style="--ev-accent:#00d4ff">
          <div class="fh4-ev-photo-wrap">
            <img src="${rich.photo}" alt="${tr.name}" loading="lazy" />
            <span class="fh4-ev-badge" style="background:#0284c7">CIRCUITO GP</span>
            <span class="fh4-ev-stars-pill">${tr.badge}</span>
          </div>
          <div class="fh4-ev-card-foot">
            <div class="fh4-ev-name">${tr.name}</div>
            <div class="fh4-ev-sub">${tr.theme.toUpperCase()} · ${tr.laps} GIRI</div>
          </div>
        </button>
      `;
    }).join('') : '';

    // Build Right-Side Detailed Event Inspector!
    let inspectorHtml = '';
    if (this.selectedEventKey.startsWith('ow:')) {
      const evId = this.selectedEventKey.slice(3);
      const rich = FEATURED_OW_EVENTS.find((f) => f.evId === evId) ?? FEATURED_OW_EVENTS[0];
      const ev = this.network.events.find((e) => e.id === rich.evId) as WorldEventDef;
      const rec = this.career.profile.prStuntRecords[ev.id];
      const starsStr = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '☆☆☆';
      const heroSrc = rich.gallery[this.selectedEventPhotoIdx % rich.gallery.length] || rich.photo;

      inspectorHtml = `
        <div class="fh4-ev-hero">
          <img src="${heroSrc}" alt="${ev.name}" id="ev-insp-hero-img" />
          <div class="fh4-ev-hero-grad">
            <span class="fh4-ev-badge" style="background:${rich.accent}">${rich.badge}</span>
            <span class="fh4-ev-stars-pill">${starsStr}</span>
          </div>
        </div>
        <div class="fh4-ev-gallery-strip">
          ${rich.gallery.map((gSrc, idx) => `
            <button class="fh4-ev-gal-thumb ${idx === this.selectedEventPhotoIdx % rich.gallery.length ? 'active' : ''}" data-gal-idx="${idx}">
              <img src="${gSrc}" alt="Foto ${idx + 1}" />
            </button>
          `).join('')}
        </div>
        <div class="fh4-ev-insp-body">
          <div class="fh4-kicker">${rich.location}</div>
          <h3>${ev.name}</h3>
          <p class="fh4-ev-desc">${rich.routeDesc}</p>

          <div class="fh4-ev-rule-box">
            <strong>COME SI VINCE &amp; STRATEGIA</strong>
            <p>${rich.howToWin}</p>
          </div>

          <div class="fh4-ev-targets-grid">
            <div class="fh4-ev-target-pill"><span>★ 1 STELLA</span><strong>${ev.starTargets[0]} ${ev.unit}</strong></div>
            <div class="fh4-ev-target-pill"><span>★★ 2 STELLE</span><strong>${ev.starTargets[1]} ${ev.unit}</strong></div>
            <div class="fh4-ev-target-pill gold"><span>★★★ 3 STELLE</span><strong>${ev.starTargets[2]} ${ev.unit}</strong></div>
          </div>

          <div class="fh4-ev-record-line">
            <span>TUO RECORD: <strong>${rec ? `${rec.best} ${ev.unit}` : 'NESSUNO'}</strong></span>
            <span>PREMIO 3★: <strong style="color:#ffb703">${ev.id === 'race_goliath' ? '+85.000 CR · +2 WHEELSPIN' : ev.id === 'forzathon_live_hub' ? '+150 FP · +35.000 CR · 1 SUPER WS' : '+35.000 CR · +1.800 XP'}</strong></span>
          </div>

          <button class="fh4-btn-primary fh4-ev-launch-cta" id="ev-insp-launch-ow" data-ow-ev="${ev.id}">
            ${uiIcon('play', 16)} AVVIA EVENTO IN HORIZON VALLEY
          </button>
        </div>
      `;
    } else {
      const trId = this.selectedEventKey.slice(3);
      const tr = TRACKS.find((t) => t.id === trId) ?? TRACKS[0];
      const rich = GP_TRACK_RICH[tr.id] ?? GP_TRACK_RICH.monza;
      const heroSrc = rich.gallery[this.selectedEventPhotoIdx % rich.gallery.length] || rich.photo;

      inspectorHtml = `
        <div class="fh4-ev-hero">
          <img src="${heroSrc}" alt="${tr.name}" id="ev-insp-hero-img" />
          <div class="fh4-ev-hero-grad">
            <span class="fh4-ev-badge" style="background:#0284c7">CIRCUITO GP · ${tr.laps} GIRI</span>
            <span class="fh4-ev-stars-pill">${tr.badge}</span>
          </div>
        </div>
        <div class="fh4-ev-gallery-strip">
          ${rich.gallery.map((gSrc, idx) => `
            <button class="fh4-ev-gal-thumb ${idx === this.selectedEventPhotoIdx % rich.gallery.length ? 'active' : ''}" data-gal-idx="${idx}">
              <img src="${gSrc}" alt="Foto ${idx + 1}" />
            </button>
          `).join('')}
        </div>
        <div class="fh4-ev-insp-body">
          <div class="fh4-kicker">CIRCUITO CHIUSO · ${tr.theme.toUpperCase()}</div>
          <h3>${tr.name}</h3>
          <p class="fh4-ev-desc">${rich.desc}</p>
          <div class="fh4-ev-rule-box">
            <strong>CONSIGLIO PILOTA</strong>
            <p>${rich.tip}</p>
          </div>

          <div class="fh4-field-label" style="margin-top:10px">SCEGLI MODALITÀ DI GARA</div>
          <div class="fh4-gp-mode-grid">
            ${GP_MODES.map((m) => `
              <button class="fh4-gp-mode-btn ${this.selectedGpMode === m.id ? 'active' : ''}" data-gp-mode="${m.id}">
                <strong>${m.name}</strong>
                <span>${m.sub}</span>
              </button>
            `).join('')}
          </div>

          <button class="fh4-btn-primary fh4-ev-launch-cta" id="ev-insp-launch-gp" data-gp-track="${tr.id}">
            ${uiIcon('play', 16)} CORRI SU ${tr.name.toUpperCase()}
          </button>
        </div>
      `;
    }

    this.contentHost.innerHTML = `
      <div class="fh4-events-split">
        <div class="fh4-events-list-col">
          <div class="fh4-events-toolbar">
            <div class="fh4-filter-bar">
              <button class="fh4-chip ${this.eventsFilter === 'all' ? 'active' : ''}" data-evf="all">TUTTI</button>
              <button class="fh4-chip ${this.eventsFilter === 'ow' ? 'active' : ''}" data-evf="ow">OPEN WORLD &amp; STUNT</button>
              <button class="fh4-chip ${this.eventsFilter === 'gp' ? 'active' : ''}" data-evf="gp">CIRCUITI GP</button>
            </div>
            <div class="fh4-inline-actions">
              <button class="fh4-btn-primary" id="ev-freeroam-solo">${uiIcon('play', 14)} FREE ROAM</button>
              <button class="fh4-btn-cyan" id="ev-freeroam-online">${uiIcon('online', 14)} ONLINE</button>
            </div>
          </div>

          ${showOw ? `<div class="fh4-kicker" style="margin:6px 0 8px">EVENTI OPEN WORLD · CLICCA PER DETTAGLI &amp; FOTO</div><div class="fh4-ev-photo-grid">${owCards}</div>` : ''}
          ${showGp ? `<div class="fh4-kicker" style="margin:18px 0 8px">CIRCUITI GP CLASSICI · CLICCA PER MODALITÀ &amp; INFO</div><div class="fh4-ev-photo-grid">${gpCards}</div>` : ''}
        </div>

        <aside class="fh4-event-inspector">${inspectorHtml}</aside>
      </div>
    `;

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-evf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.eventsFilter = (btn.dataset.evf as 'all' | 'ow' | 'gp') || 'all';
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelector('#ev-freeroam-solo')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: false });
    });
    this.contentHost.querySelector('#ev-freeroam-online')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: true });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-sel-ev]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedEventKey = btn.dataset.selEv || 'ow:drag_quarter';
        this.selectedEventPhotoIdx = 0;
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-gal-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedEventPhotoIdx = Number(btn.dataset.galIdx || 0);
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-gp-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedGpMode = (btn.dataset.gpMode as GameMode) || 'quick_race';
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelector<HTMLButtonElement>('#ev-insp-launch-ow')?.addEventListener('click', (e) => {
      const evId = (e.currentTarget as HTMLButtonElement).dataset.owEv;
      this.callbacks.onLaunchOpenWorld({ online: this.mp.isConnected, eventId: evId });
    });

    this.contentHost.querySelector<HTMLButtonElement>('#ev-insp-launch-gp')?.addEventListener('click', (e) => {
      const trackId = (e.currentTarget as HTMLButtonElement).dataset.gpTrack || 'monza';
      this.callbacks.onLaunchClassicCircuit(trackId, this.selectedGpMode);
    });
  }

  private _renderCarBrowser(mode: 'garage' | 'autoshow'): void {
    const ownedSet = new Set(this.career.profile.ownedCarIds);
    const favSet = new Set(this.career.profile.favoriteCarIds);
    const sandboxAll = Boolean(this.career.profile.sandboxUnlockAll);

    let list = TEAMS.filter((t) => {
      const isOwned = sandboxAll || ownedSet.has(t.id);
      if (mode === 'garage' && !isOwned) return false;
      const isF1 = !t.vehicleModelId || t.vehicleModelId === 'f1_gp';
      if (this.garageFilter === 'road') return !isF1;
      if (this.garageFilter === 'f1') return isF1;
      if (this.garageFilter === 'fav') return favSet.has(t.id);
      return true;
    });
    if (list.length === 0) list = TEAMS.slice(0, 6);

    if (!list.some((t) => t.id === this.selectedCarId)) {
      this.selectedCarId = list[0].id;
      this.callbacks.onSelectCarPreview(list[0]);
    }

    const activeTeam = this.getSelectedTeam();
    const meta = getCarCatalogMeta(activeTeam);
    const isOwned = this.career.isCarOwned(activeTeam.id);
    const isFav = favSet.has(activeTeam.id);
    const spec = computeEffectiveCarSpec(activeTeam, this.career.getUpgrades(activeTeam.id));
    const isBarnOnly = meta.unlockSource === 'barn_find' && !isOwned;
    const isWheelOnly = meta.unlockSource === 'wheelspin' && !isOwned;

    const statBar = (label: string, val: number) => `
      <div class="fh4-stat-row">
        <span>${label}</span>
        <div class="fh4-stat-track"><div class="fh4-stat-fill" style="width:${Math.min(100, val * 10)}%"></div></div>
        <strong>${val.toFixed(1)}</strong>
      </div>
    `;

    const cardsHtml = list.map((t) => {
      const sp = computeEffectiveCarSpec(t, this.career.getUpgrades(t.id));
      const m = getCarCatalogMeta(t);
      const owned = this.career.isCarOwned(t.id);
      const sel = t.id === this.selectedCarId;
      const isF1Car = !t.vehicleModelId || t.vehicleModelId === 'f1_gp';
      const statusText = owned
        ? (favSet.has(t.id) ? '★' : 'IN GARAGE')
        : m.unlockSource === 'wheelspin'
          ? 'ESCLUSIVA WS'
          : `${m.priceCR.toLocaleString()} CR`;
      return `
        <button class="fh4-car-tile ${sel ? 'selected' : ''} ${owned ? 'owned' : 'locked'} ${!owned && m.unlockSource === 'wheelspin' ? 'ws-exclusive' : ''}" data-car-id="${t.id}">
          <div class="fh4-car-tile-top">
            ${this._piBadgeHtml(sp.piClass, sp.pi)}
            <span class="fh4-car-status">${statusText}</span>
          </div>
          <div class="fh4-car-thumb-box" style="--car-accent:${t.primaryColor}">
            <img class="fh4-car-thumb-img" src="${getCarThumbUrl(t.id)}" alt="${t.shortName}" loading="lazy"
              onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" />
            <div class="fh4-car-swatch" style="display:none;background:${t.primaryColor}"></div>
          </div>
          <div class="fh4-car-tile-name">${t.shortName}</div>
          <div class="fh4-car-tile-sub">${isF1Car ? 'F1' : sp.drivetrain} · ${sp.powerHP} CV</div>
        </button>
      `;
    }).join('');

    this.contentHost.innerHTML = `
      <div class="fh4-garage-layout">
        <div class="fh4-car-inspector fh4-car-inspector-right">
          <div class="fh4-kicker">${mode === 'garage' ? 'GARAGE' : 'AUTOSHOW'} · ${meta.rarity.toUpperCase()}${isWheelOnly ? ' · DROP ESCLUSIVO' : ''}</div>
          <div class="fh4-home-car-row">
            <h2>${activeTeam.name}</h2>
            ${this._piBadgeHtml(spec.piClass, spec.pi)}
          </div>
          <div class="fh4-car-meta-strip">
            <span>${spec.powerHP} CV</span>
            <span>${spec.mass} KG</span>
            <span>${spec.drivetrain}</span>
            <span>${spec.topSpeedKmh} KM/H</span>
          </div>
          <div class="fh4-stats-block">
            ${statBar('VELOCITÀ', spec.stats10.speed)}
            ${statBar('MANEGGEVOLEZZA', spec.stats10.handling)}
            ${statBar('ACCELERAZIONE', spec.stats10.accel)}
            ${statBar('PARTENZA', spec.stats10.launch)}
            ${statBar('FRENATA', spec.stats10.braking)}
            ${statBar('OFFROAD', spec.stats10.offroad)}
          </div>
          <div class="fh4-inspector-actions">
            ${isOwned ? `
              <button class="fh4-btn-primary" id="car-act-drive">${uiIcon('play', 14)} GUIDA</button>
              <button class="fh4-btn-secondary" id="car-act-upgrade">${uiIcon('upgrade', 14)} UPGRADE</button>
              <button class="fh4-btn-ghost" id="car-act-fav">${isFav ? '★' : '☆'}</button>
            ` : isWheelOnly ? `
              <div class="fh4-unlock-hint fh4-ws-exclusive-box">
                ${uiIcon('lock', 14)} <strong>HYPERCAR ESCLUSIVA WHEELSPIN:</strong> non acquistabile con crediti — si sblocca solo droppandola dalla Fortune Wheelspin o Super Wheelspin!
              </div>
              <button class="fh4-btn-gold" id="car-act-open-ws">${uiIcon('wheelspin', 15)} VAI A FORTUNE WHEELSPIN</button>
            ` : isBarnOnly ? `
              <div class="fh4-unlock-hint">Tesoro nascosto in Horizon Valley o restauro diretto:</div>
              <button class="fh4-btn-gold" id="car-act-buy" ${this.career.profile.credits < meta.priceCR ? 'disabled' : ''}>RESTAURA (${meta.priceCR.toLocaleString()} CR)</button>
            ` : `
              <button class="fh4-btn-gold" id="car-act-buy" ${this.career.profile.credits < meta.priceCR ? 'disabled' : ''}>
                ACQUISTA (${meta.priceCR.toLocaleString()} CR)
              </button>
            `}
          </div>
        </div>

        <div class="fh4-car-strip-dock">
          <div class="fh4-filter-bar">
            <button class="fh4-chip ${this.garageFilter === 'all' ? 'active' : ''}" data-gf="all">TUTTE (${list.length})</button>
            <button class="fh4-chip ${this.garageFilter === 'road' ? 'active' : ''}" data-gf="road">STRADALI &amp; JDM</button>
            <button class="fh4-chip ${this.garageFilter === 'f1' ? 'active' : ''}" data-gf="f1">FORMULA 1</button>
            <button class="fh4-chip ${this.garageFilter === 'fav' ? 'active' : ''}" data-gf="fav">PREFERITE ★</button>
          </div>
          <div class="fh4-car-carousel">${cardsHtml}</div>
        </div>
      </div>
    `;

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-gf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.garageFilter = (btn.dataset.gf as 'all' | 'road' | 'f1' | 'fav') || 'all';
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-car-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.carId!;
        this.selectedCarId = id;
        const found = TEAMS.find((t) => t.id === id);
        if (found) {
          if (this.career.isCarOwned(id)) {
            this.settings.teamId = id;
          }
          this.callbacks.onSelectCarPreview(found);
          this.renderActiveTab();
        }
      });
    });

    this.contentHost.querySelector('#car-act-drive')?.addEventListener('click', () => {
      this.settings.teamId = activeTeam.id;
      this.callbacks.onLaunchOpenWorld({ online: this.mp.isConnected });
    });

    this.contentHost.querySelector('#car-act-upgrade')?.addEventListener('click', () => {
      this.settings.teamId = activeTeam.id;
      this.setTab('upgrade');
    });

    this.contentHost.querySelector('#car-act-open-ws')?.addEventListener('click', () => {
      const wsMode = this.career.profile.superWheelspins > 0 ? 'super' : 'single';
      this.callbacks.onOpenWheelspin(wsMode);
    });

    this.contentHost.querySelector('#car-act-fav')?.addEventListener('click', () => {
      const idx = this.career.profile.favoriteCarIds.indexOf(activeTeam.id);
      if (idx >= 0) this.career.profile.favoriteCarIds.splice(idx, 1);
      else this.career.profile.favoriteCarIds.push(activeTeam.id);
      this.career.save();
      this.renderActiveTab();
    });

    this.contentHost.querySelector('#car-act-buy')?.addEventListener('click', () => {
      const res = this.career.buyCar(activeTeam);
      if (res.ok) {
        this.settings.teamId = activeTeam.id;
        this.callbacks.onSelectCarPreview(activeTeam);
        this.renderActiveTab();
      }
    });
  }

  private _renderUpgradeWorkshop(): void {
    const team = this.getSelectedTeam();
    const upg = this.career.getUpgrades(team.id);
    const spec = computeEffectiveCarSpec(team, upg);

    let bodyHtml = '';
    if (this.upgradeSubTab === 'mech') {
      const nextEng = UPGRADE_CATALOG.engine[upg.engineLevel + 1];
      const nextExh = UPGRADE_CATALOG.exhaust[upg.exhaustLevel + 1];
      const nextBrk = UPGRADE_CATALOG.brakes[upg.brakesLevel + 1];
      const nextWgt = UPGRADE_CATALOG.weight[upg.weightLevel + 1];
      const nextAero = UPGRADE_CATALOG.aero[upg.aeroLevel + 1];

      const row = (label: string, curName: string, nextBtnHtml: string, visBadge = '') => `
        <div class="fh4-upg-row">
          <div>
            <div class="fh4-upg-name">${label} ${visBadge}</div>
            <div class="fh4-upg-tier">${curName}</div>
          </div>
          <div class="fh4-upg-right">${nextBtnHtml}</div>
        </div>
      `;

      const deltaTag = (mutator: (u: typeof upg) => void) => {
        const clone = { ...upg };
        mutator(clone);
        const diff = computeEffectiveCarSpec(team, clone).pi - spec.pi;
        return diff >= 0 ? `+${diff} PI` : `${diff} PI`;
      };

      const aeroVisDesc = upg.aeroLevel === 0
        ? 'Originale → St.1 Splitter + Minigonne · St.2 Alettone GT3 3D'
        : upg.aeroLevel === 1
          ? 'Splitter + Minigonne + Diffusore 3D → St.2 Alettone GT3 Carbonio'
          : 'KIT COMPLETO 3D: Alettone Carbonio GT3 + Splitter + Canards';
      const exhVisDesc = upg.exhaustLevel === 0
        ? 'Originale → St.1 Doppio Titanio 3D · St.2 Quad Titanio Blu'
        : upg.exhaustLevel === 1
          ? 'Doppio Scarico Titanio 3D → St.2 Quad Scarico Titanio Blu'
          : 'QUAD SCARICO TITANIO BRUCIATO 3D + ANTI-LAG';

      bodyHtml = `
        <div class="fh4-upg-presets">
          <button class="fh4-chip" data-preset="drift">BUILD DRIFT</button>
          <button class="fh4-chip" data-preset="drag">BUILD DRAG</button>
          <button class="fh4-chip" data-preset="rally">BUILD RALLY</button>
          <button class="fh4-chip" data-preset="max">MAX S2 / X</button>
        </div>
        <div class="fh4-upg-list">
          ${row(
            'Aerodinamica & Spoiler 3D',
            aeroVisDesc,
            nextAero
              ? `<button class="fh4-btn-gold" data-upg="aero" ${this.career.profile.credits < nextAero.cost ? 'disabled' : ''}>${deltaTag((u) => u.aeroLevel++)} · ${nextAero.cost.toLocaleString()} CR</button>`
              : `<span class="fh4-max-badge">MAX 3D</span>`,
            '<span class="fh4-vis3d-tag">VISIBILE 3D</span>'
          )}
          ${row(
            'Scarico Titanio & Anti-Lag',
            exhVisDesc,
            nextExh
              ? `<button class="fh4-btn-gold" data-upg="exhaust" ${this.career.profile.credits < nextExh.cost ? 'disabled' : ''}>${deltaTag((u) => u.exhaustLevel++)} · ${nextExh.cost.toLocaleString()} CR</button>`
              : `<span class="fh4-max-badge">MAX 3D</span>`,
            '<span class="fh4-vis3d-tag">VISIBILE 3D</span>'
          )}
          ${row(
            'Motore & ECU',
            UPGRADE_CATALOG.engine[upg.engineLevel].name,
            nextEng
              ? `<button class="fh4-btn-gold" data-upg="engine" ${this.career.profile.credits < nextEng.cost ? 'disabled' : ''}>${deltaTag((u) => u.engineLevel++)} · ${nextEng.cost.toLocaleString()} CR</button>`
              : `<span class="fh4-max-badge">MAX</span>`
          )}
          ${row(
            'Sovralimentazione',
            UPGRADE_CATALOG.turbo.find((t) => t.type === upg.turboType)?.name || 'Stock',
            `<div class="fh4-seg-group">${UPGRADE_CATALOG.turbo.map((t) => `
              <button class="fh4-seg-btn ${upg.turboType === t.type ? 'active' : ''}" data-turbo="${t.type}">${t.type === 'none' ? 'NA' : t.type === 'supercharger' ? 'S/C' : t.type.toUpperCase()}</button>
            `).join('')}</div>`
          )}
          ${row(
            'Mescola Pneumatici',
            UPGRADE_CATALOG.tires.find((t) => t.type === upg.tires)?.name || upg.tires,
            `<select id="upg-tires-sel" class="fh4-select">${UPGRADE_CATALOG.tires.map((t) => `
              <option value="${t.type}" ${upg.tires === t.type ? 'selected' : ''}>${t.name} (${t.cost > 0 ? t.cost.toLocaleString() + ' CR' : 'GRATIS'})</option>
            `).join('')}</select>`
          )}
          ${row(
            'Assetto & Sospensioni',
            UPGRADE_CATALOG.suspension.find((s) => s.type === upg.suspension)?.name || upg.suspension,
            `<div class="fh4-seg-group">${UPGRADE_CATALOG.suspension.map((s) => `
              <button class="fh4-seg-btn ${upg.suspension === s.type ? 'active' : ''}" data-susp="${s.type}">${s.type.toUpperCase()}</button>
            `).join('')}</div>`
          )}
          ${row(
            'Conversione Trazione',
            `ATTUALE: ${spec.drivetrain}`,
            `<div class="fh4-seg-group">${UPGRADE_CATALOG.drivetrain.map((d) => `
              <button class="fh4-seg-btn ${upg.drivetrain === d.type ? 'active' : ''}" data-dt="${d.type}">${d.type.toUpperCase()}</button>
            `).join('')}</div>`
          )}
          ${row(
            'Impianto Frenante',
            UPGRADE_CATALOG.brakes[upg.brakesLevel].name,
            nextBrk
              ? `<button class="fh4-btn-gold" data-upg="brakes" ${this.career.profile.credits < nextBrk.cost ? 'disabled' : ''}>${nextBrk.cost.toLocaleString()} CR</button>`
              : `<span class="fh4-max-badge">MAX</span>`
          )}
          ${row(
            'Riduzione Peso',
            UPGRADE_CATALOG.weight[upg.weightLevel].name,
            nextWgt
              ? `<button class="fh4-btn-gold" data-upg="weight" ${this.career.profile.credits < nextWgt.cost ? 'disabled' : ''}>${deltaTag((u) => u.weightLevel++)} · ${nextWgt.cost.toLocaleString()} CR</button>`
              : `<span class="fh4-max-badge">MAX</span>`
          )}
        </div>
      `;
    } else if (this.upgradeSubTab === 'visual') {
      bodyHtml = `
        <div class="fh4-visual-block">
          <div class="fh4-field-label">COLORE CARROZZERIA</div>
          <div class="fh4-swatch-grid">
            ${PAINT_SWATCHES.map((hex) => `
              <button class="fh4-swatch-btn ${upg.paintColor === hex ? 'active' : ''}" data-paint="${hex}" style="background:${hex}"></button>
            `).join('')}
          </div>

          <div class="fh4-field-label" style="margin-top:14px">FINITURA MATERIALE</div>
          <div class="fh4-chip-wrap">
            ${FINISH_OPTIONS.map((f) => `
              <button class="fh4-chip ${upg.paintFinish === f.id ? 'active' : ''}" data-finish="${f.id}">${f.label}</button>
            `).join('')}
          </div>

          <div class="fh4-field-label" style="margin-top:14px">TARGA POSTERIORE 3D PERSONALIZZATA</div>
          <div class="fh4-inline-row">
            <input type="text" id="upg-plate-input" class="fh4-input" maxlength="8" value="${upg.plateText || 'HORIZON'}" placeholder="HORIZON">
            <button class="fh4-btn-secondary" id="upg-plate-apply">APPLICA</button>
          </div>

          <div class="fh4-field-label" style="margin-top:14px">NEON SOTTOSCOCCA (UNDERGLOW)</div>
          <div class="fh4-swatch-grid">
            <button class="fh4-swatch-btn ${!upg.underglowColor ? 'active' : ''}" data-ug="" style="background:#1e293b">OFF</button>
            ${['#ff1464', '#00d4ff', '#ffb703', '#22c55e', '#a855f7', '#ffffff'].map((hex) => `
              <button class="fh4-swatch-btn ${upg.underglowColor === hex ? 'active' : ''}" data-ug="${hex}" style="background:${hex}"></button>
            `).join('')}
          </div>
        </div>
      `;
    } else {
      const unlocked = upg.masteryNodes;
      bodyHtml = `
        <div class="fh4-mastery-head">
          <span>PUNTI ABILITÀ DISPONIBILI: <strong>${this.career.profile.skillPoints} SP</strong></span>
        </div>
        <div class="fh4-mastery-grid">
          ${CAR_MASTERY_NODES.map((node) => {
            const done = unlocked.includes(node.id);
            const prereqOk = !node.requires || unlocked.includes(node.requires);
            const canBuy = !done && prereqOk && this.career.profile.skillPoints >= node.costSP;
            return `
              <button class="fh4-mastery-node ${done ? 'unlocked' : ''}" data-mnode="${node.id}" ${!canBuy && !done ? 'disabled' : ''}>
                <div class="fh4-mnode-cost">${done ? 'ATTIVO' : `${node.costSP} SP`}</div>
                <div class="fh4-mnode-title">${node.title}</div>
                <div class="fh4-mnode-desc">${node.desc}</div>
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    this.contentHost.innerHTML = `
      <div class="fh4-workshop-layout">
        <div class="fh4-workshop-panel">
          <div class="fh4-kicker">OFFICINA HORIZON · ${spec.powerHP} CV · ${spec.mass} KG · ${spec.topSpeedKmh} KM/H</div>
          <div class="fh4-home-car-row">
            <h2>${team.name}</h2>
            ${this._piBadgeHtml(spec.piClass, spec.pi)}
          </div>
          <div class="fh4-subtabs">
            <button class="fh4-chip ${this.upgradeSubTab === 'mech' ? 'active' : ''}" data-usub="mech">MECCANICA &amp; AERO 3D</button>
            <button class="fh4-chip ${this.upgradeSubTab === 'visual' ? 'active' : ''}" data-usub="visual">VERNICE &amp; TARGA</button>
            <button class="fh4-chip ${this.upgradeSubTab === 'mastery' ? 'active' : ''}" data-usub="mastery">MAESTRIA (${this.career.profile.skillPoints} SP)</button>
          </div>
          ${bodyHtml}
        </div>
      </div>
    `;

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-usub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.upgradeSubTab = (btn.dataset.usub as 'mech' | 'visual' | 'mastery') || 'mech';
        this.callbacks.onCameraPreset(this.upgradeSubTab === 'visual' ? 'paint' : 'upgrade');
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.upg;
        let rebuildVisual = false;
        if (k === 'engine') {
          const nxt = UPGRADE_CATALOG.engine[upg.engineLevel + 1];
          if (nxt) this.career.applyUpgradePurchase(team.id, nxt.cost, (u) => { u.engineLevel++; });
        } else if (k === 'exhaust') {
          const nxt = UPGRADE_CATALOG.exhaust[upg.exhaustLevel + 1];
          if (nxt && this.career.applyUpgradePurchase(team.id, nxt.cost, (u) => { u.exhaustLevel++; }).ok) {
            rebuildVisual = true;
          }
        } else if (k === 'brakes') {
          const nxt = UPGRADE_CATALOG.brakes[upg.brakesLevel + 1];
          if (nxt) this.career.applyUpgradePurchase(team.id, nxt.cost, (u) => { u.brakesLevel++; });
        } else if (k === 'weight') {
          const nxt = UPGRADE_CATALOG.weight[upg.weightLevel + 1];
          if (nxt) this.career.applyUpgradePurchase(team.id, nxt.cost, (u) => { u.weightLevel++; });
        } else if (k === 'aero') {
          const nxt = UPGRADE_CATALOG.aero[upg.aeroLevel + 1];
          if (nxt && this.career.applyUpgradePurchase(team.id, nxt.cost, (u) => { u.aeroLevel++; }).ok) {
            rebuildVisual = true;
          }
        }
        if (rebuildVisual) {
          this.callbacks.onSelectCarPreview(team);
          this.callbacks.onCameraPreset('upgrade');
        }
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-turbo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = UPGRADE_CATALOG.turbo.find((t) => t.type === btn.dataset.turbo);
        if (item && upg.turboType !== item.type) {
          this.career.applyUpgradePurchase(team.id, item.cost, (u) => { u.turboType = item.type; });
          this.renderActiveTab();
        }
      });
    });

    this.contentHost.querySelector('#upg-tires-sel')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value;
      const item = UPGRADE_CATALOG.tires.find((t) => t.type === val);
      if (item && upg.tires !== item.type) {
        this.career.applyUpgradePurchase(team.id, item.cost, (u) => { u.tires = item.type; });
        this.renderActiveTab();
      }
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-susp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = UPGRADE_CATALOG.suspension.find((s) => s.type === btn.dataset.susp);
        if (item && upg.suspension !== item.type) {
          this.career.applyUpgradePurchase(team.id, item.cost, (u) => { u.suspension = item.type; });
          this.callbacks.onSelectCarPreview(team);
          this.renderActiveTab();
        }
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-dt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = UPGRADE_CATALOG.drivetrain.find((d) => d.type === btn.dataset.dt);
        if (item && upg.drivetrain !== item.type) {
          this.career.applyUpgradePurchase(team.id, item.cost, (u) => { u.drivetrain = item.type; });
          this.renderActiveTab();
        }
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.preset;
        const cost = 25000;
        if (this.career.profile.credits < cost) return;
        this.career.applyUpgradePurchase(team.id, cost, (u) => {
          if (p === 'drift') {
            u.engineLevel = Math.max(u.engineLevel, 2) as 0 | 1 | 2 | 3;
            u.exhaustLevel = Math.max(u.exhaustLevel, 1) as 0 | 1 | 2;
            u.aeroLevel = Math.max(u.aeroLevel, 1) as 0 | 1 | 2;
            u.turboType = 'single';
            u.tires = 'drift';
            u.suspension = 'drift';
            u.drivetrain = 'RWD';
          } else if (p === 'drag') {
            u.engineLevel = 3;
            u.exhaustLevel = 2;
            u.turboType = 'twin';
            u.tires = 'slick';
            u.drivetrain = 'AWD';
            u.weightLevel = Math.max(u.weightLevel, 1) as 0 | 1 | 2;
          } else if (p === 'rally') {
            u.engineLevel = Math.max(u.engineLevel, 2) as 0 | 1 | 2 | 3;
            u.tires = 'rally';
            u.suspension = 'rally';
            u.drivetrain = 'AWD';
          } else if (p === 'max') {
            u.engineLevel = 3;
            u.exhaustLevel = 2;
            u.turboType = 'twin';
            u.tires = 'slick';
            u.suspension = 'race';
            u.brakesLevel = 2;
            u.weightLevel = 2;
            u.aeroLevel = 2;
          }
        });
        this.callbacks.onSelectCarPreview(team);
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-paint]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = btn.dataset.paint || '';
        upg.paintColor = hex;
        this.settings.customPaintColor = hex;
        this.career.save();
        this.callbacks.onSelectCarPreview(team);
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-finish]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fin = (btn.dataset.finish as PaintFinishType) || 'default';
        upg.paintFinish = fin;
        this.settings.customPaintFinish = fin;
        this.career.save();
        this.callbacks.onSelectCarPreview(team);
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelector('#upg-plate-apply')?.addEventListener('click', () => {
      const inp = this.contentHost.querySelector('#upg-plate-input') as HTMLInputElement | null;
      const txt = (inp?.value || 'HORIZON').toUpperCase().slice(0, 8);
      upg.plateText = txt;
      this.career.save();
      this.callbacks.onSelectCarPreview(team);
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-ug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        upg.underglowColor = btn.dataset.ug || '';
        this.career.save();
        this.callbacks.onSelectCarPreview(team);
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-mnode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.career.unlockMasteryNode(team.id, btn.dataset.mnode || '');
        if (res.ok) this.renderActiveTab();
      });
    });
  }

  private _renderFestival(): void {
    const p = this.career.profile;
    const season = this.settings.season || 'autumn';
    const tasksHtml = FESTIVAL_PLAYLIST.map((ch) => {
      const done = p.playlistCompletedIds.includes(ch.id);
      let cur = 0;
      if (ch.id === 'pl_speed_300') cur = p.stats.highestSpeedKmh;
      else if (ch.id === 'pl_drift_25k') cur = p.stats.totalDriftScore;
      else if (ch.id === 'pl_jump_90') cur = p.stats.longestJumpM;
      else if (ch.id === 'pl_drag_win') cur = p.stats.dragWins;
      else if (ch.id === 'pl_chain_50k') cur = p.stats.highestSkillChain;
      else if (ch.id === 'pl_barn_1') cur = p.foundBarnIds.length;
      else if (ch.id === 'pl_smash_30') cur = p.stats.smashedPropsTotal || 0;
      else if (ch.id === 'pl_house_1') cur = (p.ownedHouseIds || []).length;
      else if (ch.id === 'pl_goliath') cur = p.stats.goliathCompleted || 0;
      const pct = Math.min(100, (cur / Math.max(1, ch.target)) * 100);
      const rewText = `+${ch.rewardCR.toLocaleString()} CR · +${ch.rewardFP} FP${ch.rewardSuperWheelspin ? ' · SUPER WS' : ch.rewardWheelspin ? ' · WS' : ''}`;
      return `
        <div class="fh4-playlist-card ${done ? 'claimed' : ''}">
          <div class="fh4-pl-top">
            <strong>${ch.title}</strong>
            <span class="fh4-pl-rew">${rewText}</span>
          </div>
          <p class="fh4-muted">${ch.desc}</p>
          <div class="fh4-stat-track"><div class="fh4-stat-fill" style="width:${pct.toFixed(0)}%"></div></div>
          <div class="fh4-pl-bot">
            <span>${Math.min(cur, ch.target).toLocaleString()} / ${ch.target.toLocaleString()} ${ch.unit}</span>
            ${done ? `<span class="fh4-max-badge">COMPLETATA</span>` : `<span>IN CORSO</span>`}
          </div>
        </div>
      `;
    }).join('');

    const activeHouseId = p.activeHouseId || '';
    const housesHtml = PLAYER_HOUSES.map((h) => {
      const owned = this.career.isHouseOwned(h.id);
      const isHome = owned && activeHouseId === h.id;
      const canAfford = p.credits >= h.priceCR;
      return `
        <div class="fh4-playlist-card ${owned ? 'claimed' : ''}">
          <div class="fh4-pl-top">
            <strong>${h.name}</strong>
            <span class="fh4-pl-rew" style="color:${h.accentColor}">${owned ? (isHome ? 'CASA ATTIVA' : 'POSSEDUTA') : `${h.priceCR.toLocaleString('it-IT')} CR`}</span>
          </div>
          <p class="fh4-muted"><strong>${h.perkTitle}:</strong> ${h.perkDesc}</p>
          ${owned
            ? `<button class="${isHome ? 'fh4-btn-ghost' : 'fh4-btn-cyan'}" data-house-act="${h.id}" ${isHome ? 'disabled' : ''}>${isHome ? 'PUNTO DI SPAWN ATTIVO' : 'IMPOSTA COME CASA PRINCIPALE'}</button>`
            : `<button class="fh4-btn-gold" data-house-act="${h.id}" ${!canAfford ? 'disabled' : ''}>ACQUISTA PROPRIETÀ (${h.priceCR.toLocaleString('it-IT')} CR)</button>`}
        </div>
      `;
    }).join('');

    this.contentHost.innerHTML = `
      <div class="fh4-panel-scroll">
        <div class="fh4-section-header">
          <div>
            <div class="fh4-kicker">STAGIONE ATTIVA: ${SEASON_LABELS[season]} · PUNTI FORZATHON: ${p.forzathonPoints} FP</div>
            <h2>FESTIVAL PLAYLIST &amp; FORZATHON SHOP</h2>
          </div>
        </div>
        <div class="fh4-card-grid">${tasksHtml}</div>

        <div class="fh4-section-header" style="margin-top:24px">
          <div>
            <div class="fh4-kicker">4 PROPRIETÀ ESCLUSIVE IN HORIZON VALLEY · SBLOCCA PERK PERMANENTI</div>
            <h2>CASE GIOCATORE &amp; PERK HORIZON</h2>
          </div>
        </div>
        <div class="fh4-card-grid">${housesHtml}</div>

        <div class="fh4-section-header" style="margin-top:24px">
          <div>
            <div class="fh4-kicker">SPENDI I TUOI PUNTI FORZATHON (FP)</div>
            <h2>NEGOZIO FORZATHON</h2>
          </div>
        </div>
        <div class="fh4-card-grid">
          <div class="fh4-playlist-card">
            <strong>HORIZON WHEELSPIN</strong>
            <p class="fh4-muted">1 giro della ruota della fortuna Horizon.</p>
            <button class="fh4-btn-primary" data-fp-buy="wheelspin" ${p.forzathonPoints < 80 ? 'disabled' : ''}>ACQUISTA (80 FP)</button>
          </div>
          <div class="fh4-playlist-card">
            <strong>SUPER WHEELSPIN (3 RULLI)</strong>
            <p class="fh4-muted">3 premi contemporanei con alte probabilità di Auto Leggendarie (incl. Jesko!).</p>
            <button class="fh4-btn-gold" data-fp-buy="super_wheelspin" ${p.forzathonPoints < 200 ? 'disabled' : ''}>ACQUISTA (200 FP)</button>
          </div>
          <div class="fh4-playlist-card">
            <strong>PORSCHE 911 GT3 RS HORIZON EDITION</strong>
            <p class="fh4-muted">Edizione speciale Forza con livrea e bonus esclusivi!</p>
            <button class="fh4-btn-gold" data-fp-buy="porsche_gt3_fe" ${p.forzathonPoints < 450 || this.career.isCarOwned('porsche_gt3_fe') ? 'disabled' : ''}>
              ${this.career.isCarOwned('porsche_gt3_fe') ? 'GIÀ IN GARAGE' : 'ACQUISTA (450 FP)'}
            </button>
          </div>
        </div>
      </div>
    `;

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-house-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hid = btn.dataset.houseAct!;
        if (this.career.isHouseOwned(hid)) {
          this.career.setActiveHouse(hid);
        } else {
          this.career.buyHouse(hid);
        }
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-fp-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = btn.dataset.fpBuy as 'wheelspin' | 'super_wheelspin' | 'porsche_gt3_fe';
        if (this.career.buyForzathonItem(item).ok) this.renderActiveTab();
      });
    });
  }

  private _renderOnline(): void {
    const membersHtml = this.mp.members.map((m) => `
      <div class="fh4-member-row">
        <div>
          <strong>${m.name}</strong> ${m.isHost ? '<span class="fh4-host-tag">HOST</span>' : ''}
          <span class="fh4-member-car">${TEAMS.find((t) => t.id === m.teamId)?.shortName || m.teamId}</span>
        </div>
        <div>
          ${m.piClass && m.piScore ? this._piBadgeHtml(m.piClass as PIClass, m.piScore) : ''}
          <span class="fh4-ping">${m.pingMs}ms</span>
        </div>
      </div>
    `).join('');

    const chatHtml = this.mp.chatMessages.slice(-8).map((c) => `
      <div class="fh4-chat-line"><strong style="color:${c.color}">${c.sender}:</strong> ${c.text}</div>
    `).join('');

    this.contentHost.innerHTML = `
      <div class="fh4-panel-scroll">
        <div class="fh4-section-header">
          <div>
            <div class="fh4-kicker">WEBRTC P2P + MULTI-TAB SYNC · FINO A 10 GIOCATORI</div>
            <h2>HORIZON LIFE &amp; CONVOY MULTIPLAYER</h2>
          </div>
        </div>

        <div class="fh4-online-grid">
          <div class="fh4-online-card">
            <div class="fh4-kicker">OPEN WORLD IN TEMPO REALE</div>
            <h3>GUIDA CON ALTRI GIOCATORI IN HORIZON VALLEY</h3>
            <p class="fh4-muted">Unisciti alla sessione pubblica Horizon Life o crea un Convoy privato con i tuoi amici. Tutti guidano insieme nella mappa 3.2×3.2 km con targhette 3D PI, sfide Testa a Testa [X], Quick-Chat [1-4], Drag sincronizzati e Clacson [T]!</p>

            <div class="fh4-inline-row" style="margin:12px 0">
              <input type="text" id="mp-driver-name" class="fh4-input" value="${this.career.profile.driverName || this.mp.driverName}" maxlength="16" placeholder="Nome Pilota">
              <button class="fh4-btn-secondary" id="mp-save-name">SALVA NOME</button>
            </div>

            <div class="fh4-online-actions">
              <button class="fh4-btn-primary" id="mp-join-horizon-life">ENTRA IN HORIZON LIFE (OPEN WORLD LIVE)</button>
              <button class="fh4-btn-cyan" id="mp-create-convoy">CREA CONVOY PRIVATO</button>
            </div>

            <div class="fh4-inline-row" style="margin-top:12px">
              <input type="text" id="mp-join-code" class="fh4-input" placeholder="Codice Convoy (es. APEX-4821)">
              <button class="fh4-btn-gold" id="mp-join-btn">ENTRA CON CODICE</button>
            </div>
          </div>

          <div class="fh4-online-card">
            <div class="fh4-kicker">STATO SESSIONE CONVOY</div>
            <h3>${this.mp.isConnected ? `STANZA ${this.mp.roomCode}` : 'NON CONNESSO'}</h3>
            <p class="fh4-muted">${this.mp.statusText || 'Scegli Horizon Life o crea un Convoy per invitare amici.'}</p>

            ${this.mp.isConnected ? `
              <div class="fh4-inline-row" style="margin:10px 0">
                <button class="fh4-btn-secondary" id="mp-copy-invite">COPIA LINK INVITO</button>
                <button class="fh4-btn-primary" id="mp-enter-ow-now">VAI IN OPEN WORLD ORA</button>
                <button class="fh4-btn-ghost" id="mp-leave-btn">ESCI</button>
              </div>
              <div class="fh4-member-list">${membersHtml}</div>
              <div class="fh4-chat-box">${chatHtml || '<div class="fh4-muted">Nessun messaggio...</div>'}</div>
              <div class="fh4-inline-row" style="margin-top:8px">
                <input type="text" id="mp-chat-input" class="fh4-input" placeholder="Scrivi in chat Convoy...">
                <button class="fh4-btn-secondary" id="mp-chat-send">INVIA</button>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;

    this.contentHost.querySelector('#mp-save-name')?.addEventListener('click', () => {
      const inp = document.getElementById('mp-driver-name') as HTMLInputElement | null;
      if (inp?.value.trim()) {
        const clean = inp.value.trim().slice(0, 16);
        this.career.profile.driverName = clean;
        this.career.save();
        this.mp.setDriverName(clean);
        this.refreshHeader();
      }
    });
    this.contentHost.querySelector('#mp-join-horizon-life')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: true });
    });
    this.contentHost.querySelector('#mp-create-convoy')?.addEventListener('click', () => {
      this.mp.createRoom(this.selectedCarId, this.settings.compound, {
        trackId: 'horizon_valley',
        weather: this.settings.weather,
        timeOfDay: this.settings.timeOfDay,
        season: this.settings.season || 'autumn',
        mode: 'open_world',
        openWorldConvoy: true,
        reverseTrack: false,
        fillWithBots: false
      });
      this.renderActiveTab();
    });
    this.contentHost.querySelector('#mp-join-btn')?.addEventListener('click', () => {
      const code = (document.getElementById('mp-join-code') as HTMLInputElement | null)?.value || '';
      if (this.mp.joinRoom(code, this.selectedCarId, this.settings.compound)) {
        this.renderActiveTab();
      }
    });
    this.contentHost.querySelector('#mp-copy-invite')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(this.mp.getInviteUrl()).catch(() => {});
      const btn = document.getElementById('mp-copy-invite');
      if (btn) btn.textContent = 'LINK COPIATO!';
    });
    this.contentHost.querySelector('#mp-enter-ow-now')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: true, roomCode: this.mp.roomCode });
    });
    this.contentHost.querySelector('#mp-leave-btn')?.addEventListener('click', () => {
      this.mp.leaveRoom();
      this.renderActiveTab();
    });
    this.contentHost.querySelector('#mp-chat-send')?.addEventListener('click', () => {
      const inp = document.getElementById('mp-chat-input') as HTMLInputElement | null;
      if (inp?.value.trim()) {
        this.mp.sendChatMessage(inp.value);
        inp.value = '';
        this.renderActiveTab();
      }
    });
  }

  private _renderWiki(): void {
    const categories: WikiCategory[] = [HORIZON_WIKI_CATEGORY, ...TRANSLATIONS.it.wikiCategories];
    const activeCat = categories[this.wikiCatIdx] ?? categories[0];

    this.contentHost.innerHTML = `
      <div class="fh4-panel-scroll fh4-wiki-shell">
        <div class="fh4-section-header">
          <div>
            <div class="fh4-kicker">${uiIcon('wiki', 13)} ENCICLOPEDIA MOTORSPORT &amp; HORIZON ACADEMY</div>
            <h2>WIKI COMPLETA DI GUIDA, FISICA &amp; TUNING</h2>
          </div>
        </div>

        <div class="fh4-filter-bar" style="margin-bottom:16px">
          ${categories.map((cat, idx) => `
            <button class="fh4-chip ${idx === this.wikiCatIdx ? 'active' : ''}" data-wcat="${idx}">${cat.tabLabel}</button>
          `).join('')}
        </div>

        <div class="fh4-wiki-grid">
          ${activeCat.articles.map((art) => `
            <article class="fh4-wiki-card">
              <div class="fh4-wiki-badge" style="background:${art.badgeColor}">${art.badge}</div>
              <h3>${art.title}</h3>
              <div class="fh4-wiki-sub">${art.subtitle}</div>
              ${art.svgDiagram ? `<div class="fh4-wiki-diagram">${art.svgDiagram}</div>` : ''}
              <p class="fh4-wiki-body">${art.body}</p>
              <div class="fh4-wiki-tip"><strong>PRO TIP:</strong> ${art.proTip}</div>
            </article>
          `).join('')}
        </div>
      </div>
    `;

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-wcat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.wikiCatIdx = Number(btn.dataset.wcat || 0);
        this.renderActiveTab();
      });
    });
  }

  private _renderInteractiveKeyboardHtml(): string {
    const allKeys = KEYBOARD_ROWS.flat();
    const activeDef = allKeys.find((k) => k.code === this.selectedKeyCode) ?? allKeys.find((k) => k.code === 'W')!;
    const groupLabel = activeDef.group === 'drive'
      ? 'GUIDA'
      : activeDef.group === 'action'
        ? 'AZIONE & DRIFT'
        : activeDef.group === 'view'
          ? 'MAPPA, FOTO & HUD'
          : activeDef.group === 'social'
            ? 'CONVOY & RADIO'
            : 'NON ASSEGNATO';

    return `
      <div class="fh4-kb-shell">
        <div class="fh4-kb-inspector" id="fh4-kb-inspector">
          <div class="fh4-kb-insp-key">${activeDef.label}</div>
          <div>
            <div class="fh4-kicker">${groupLabel}</div>
            <strong>${activeDef.title || 'Tasto Libero'}</strong>
            <div class="fh4-muted">${activeDef.desc || 'Passa il mouse o clicca su un tasto evidenziato nella tastiera qui sotto per vedere la sua funzione esatta.'}</div>
          </div>
        </div>

        <div class="fh4-kb-legend">
          <span><i class="dot drive"></i> Guida</span>
          <span><i class="dot action"></i> Drift / Azioni</span>
          <span><i class="dot view"></i> Mappa / Foto / Telemetria</span>
          <span><i class="dot social"></i> Convoy / Radio</span>
        </div>

        <div class="fh4-kb-board">
          ${KEYBOARD_ROWS.map((row) => `
            <div class="fh4-kb-row">
              ${row.map((k) => `
                <button type="button"
                  class="fh4-kb-key ${k.group ? `bound grp-${k.group}` : 'unbound'} ${k.code === this.selectedKeyCode ? 'selected' : ''}"
                  style="flex:${k.w ?? 1}"
                  data-kb-code="${k.code}">
                  <span class="kb-lbl">${k.label}</span>
                  ${k.title ? `<span class="kb-dot"></span>` : ''}
                </button>
              `).join('')}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  /**
   * Renders the full Settings experience into any container — used both by the
   * main menu OPZIONI tab AND by the live In-Game Pause Settings modal!
   */
  public renderSettingsInto(host: HTMLElement, onAfterChange?: () => void): void {
    const s = this.settings;
    const bonusObj = computeDifficultyCreditBonus(s);
    const qCfg = QUALITY_CONFIG[s.quality];
    const season = s.season || 'autumn';
    const shadowVal = s.shadowQuality || (qCfg.shadows ? String(qCfg.shadowMapSize) : 'off');
    const reflVal = s.reflectionQuality || (s.quality === 'ultra' ? 'ultra' : s.quality === 'high' ? 'high' : s.quality === 'medium' ? 'low' : 'off');
    const vegVal = s.vegetationDensity || (s.quality === 'ultra' ? 'high' : s.quality === 'high' ? 'medium' : 'low');
    const resScale = s.resolutionScale ?? 100;
    const bloomVal = s.bloomIntensity ?? 100;
    const expVal = s.exposure ?? 106;
    const camShakeOn = (s.cameraShakeIntensity ?? 0) > 0;

    let rightHtml = '';
    if (this.settingsCat === 'graphics') {
      const gpuLabel = this.gpuInfo.isSoftware
        ? `CPU FALLBACK: ${this.gpuInfo.name}`
        : `GPU ATTIVA: ${this.gpuInfo.name}`;
      const fxDesc = this.gpuInfo.isSoftware
        ? 'Safe Fast Path (Attiva Accelerazione Hardware in Chrome per FH6 Ultra 60+ FPS!)'
        : s.quality === 'ultra'
          ? 'WebGL2 MSAA 2x + Linear HDR Bloom + ACES Filmic + Sun God-Rays'
          : qCfg.postProcessing
            ? 'WebGL2 MSAA 2x + Fast HDR Bloom + ForzaTech Grading'
            : 'Direct Swapchain Fast Path';

      rightHtml = `
        <div class="fh4-set-banner">
          <div>
            <strong>PRESET ATTIVO: ${qCfg.label.toUpperCase()}</strong>
            <div class="fh4-muted">Scala ${resScale}% · Ombre ${shadowVal.toUpperCase()} · Riflessi ${reflVal.toUpperCase()} · ${fxDesc}</div>
            <div class="fh4-gpu-chip-row">
              <span class="fh4-gpu-pill ${this.gpuInfo.isSoftware ? 'warn' : ''}">${gpuLabel}</span>
              <span class="fh4-menu-fps-pill fh4-live-fps-sync">${this.liveFpsText}</span>
            </div>
          </div>
          <span class="fh4-fps-badge">${this.gpuInfo.isSoftware ? 'MODALITÀ CPU SAFE' : s.quality === 'low' ? 'MAX FPS' : s.quality === 'ultra' ? 'FH6 ULTRA' : '90+ FPS'}</span>
        </div>

        <div class="fh4-set-row">
          <div><strong>Preset Qualità Generale</strong><div class="fh4-muted">Imposta velocemente tutti i parametri grafici</div></div>
          <div class="fh4-seg-group">
            ${(['low', 'medium', 'high', 'ultra'] as QualityPreset[]).map((q) => `
              <button class="fh4-seg-btn ${s.quality === q ? 'active' : ''}" data-set="quality" data-val="${q}">${q.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Risoluzione Ombre Dinamiche</strong><div class="fh4-muted">Controllo dettagliato nitidezza ombre in pista e showroom</div></div>
          <div class="fh4-seg-group">
            ${(['off', '1024', '2048', '4096'] as const).map((sq) => `
              <button class="fh4-seg-btn ${shadowVal === sq ? 'active' : ''}" data-set="shadowQuality" data-val="${sq}">${sq === 'off' ? 'OFF' : `${sq}PX`}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Riflessi &amp; Specchio Pavimento</strong><div class="fh4-muted">Specchio planare Showroom e intensità riflessi HDR carrozzeria</div></div>
          <div class="fh4-seg-group">
            ${(['off', 'low', 'high', 'ultra'] as const).map((rq) => `
              <button class="fh4-seg-btn ${reflVal === rq ? 'active' : ''}" data-set="reflectionQuality" data-val="${rq}">${rq.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Densità Vegetazione &amp; Erba 3D</strong><div class="fh4-muted">Quantità di alberi, felci ed erba 3D in Horizon Valley</div></div>
          <div class="fh4-seg-group">
            ${(['low', 'medium', 'high', 'extreme'] as const).map((vg) => `
              <button class="fh4-seg-btn ${vegVal === vg ? 'active' : ''}" data-set="vegetationDensity" data-val="${vg}">${vg.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Scala Risoluzione Rendering</strong><span class="fh4-range-val">${resScale}%</span></div>
          <input type="range" class="fh4-range" min="75" max="150" step="5" value="${resScale}" data-range="resolutionScale">
        </div>

        <div class="fh4-set-row">
          <div><strong>Intensità HDR Bloom &amp; Bagliore Fari</strong><span class="fh4-range-val">${bloomVal}%</span></div>
          <input type="range" class="fh4-range" min="0" max="150" step="5" value="${bloomVal}" data-range="bloomIntensity">
        </div>

        <div class="fh4-set-row">
          <div><strong>Esposizione &amp; Luminosità ACES</strong><span class="fh4-range-val">${expVal}%</span></div>
          <input type="range" class="fh4-range" min="80" max="130" step="2" value="${expVal}" data-range="exposure">
        </div>

        <div class="fh4-set-row">
          <div><strong>Vibrazione Telecamera &amp; Effetto Velocità</strong><div class="fh4-muted">Disattivo di default per guida ultra-fluida senza scosse in partenza</div></div>
          <button class="fh4-toggle ${camShakeOn ? 'on' : ''}" id="set-camshake-toggle">${camShakeOn ? 'ATTIVO' : 'DISATTIVO (FLUIDO)'}</button>
        </div>

        <div class="fh4-set-row">
          <div><strong>Stagione Horizon Valley</strong><div class="fh4-muted">Cambia bioma, foglie, neve e ghiaccia il Lago Smeraldo in Inverno</div></div>
          <div class="fh4-seg-group">
            ${(['spring', 'summer', 'autumn', 'winter'] as SeasonType[]).map((sn) => `
              <button class="fh4-seg-btn ${season === sn ? 'active' : ''}" data-set="season" data-val="${sn}">${SEASON_LABELS[sn]}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Ora del Giorno</strong><div class="fh4-muted">Illuminazione atmosferica dinamica</div></div>
          <div class="fh4-seg-group">
            ${(['day', 'sunset', 'dawn', 'night'] as TimeOfDayType[]).map((td) => `
              <button class="fh4-seg-btn ${(s.timeOfDay || 'day') === td ? 'active' : ''}" data-set="timeOfDay" data-val="${td}">${td.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Meteo</strong><div class="fh4-muted">Asciutto, Nuvoloso o Pioggia con asfalto bagnato</div></div>
          <div class="fh4-seg-group">
            ${(['dry', 'overcast', 'rain'] as WeatherType[]).map((wt) => `
              <button class="fh4-seg-btn ${s.weather === wt ? 'active' : ''}" data-set="weather" data-val="${wt}">${wt.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Densità Traffico Open World</strong><div class="fh4-muted">Auto 3D civili su autostrade e strade</div></div>
          <div class="fh4-seg-group">
            ${(['off', 'low', 'normal'] as const).map((td) => `
              <button class="fh4-seg-btn ${(s.trafficDensity || 'normal') === td ? 'active' : ''}" data-set="trafficDensity" data-val="${td}">${td.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Mostra Contatore FPS</strong><div class="fh4-muted">FPS + millisecondi frame in tempo reale</div></div>
          <button class="fh4-toggle ${s.showFps !== false ? 'on' : ''}" data-toggle="showFps">${s.showFps !== false ? 'ATTIVO' : 'DISATTIVO'}</button>
        </div>
      `;
    } else if (this.settingsCat === 'difficulty') {
      rightHtml = `
        <div class="fh4-set-banner fh4-banner-gold">
          <div>
            <strong>BONUS CREDITI DIFFICOLTÀ</strong>
            <div class="fh4-muted">${bonusObj.breakdown.join(' · ') || 'Disattiva gli aiuti per guadagnare fino a +95% CR extra!'}</div>
          </div>
          <span class="fh4-fps-badge" style="background:#ffb703;color:#111">+${bonusObj.totalPct}% CR</span>
        </div>

        <div class="fh4-set-row">
          <div><strong>Livello Drivatar / IA</strong></div>
          <div class="fh4-seg-group">
            ${(['rookie', 'pro', 'ace', 'legend'] as const).map((d) => `
              <button class="fh4-seg-btn ${s.difficulty === d ? 'active' : ''}" data-set="difficulty" data-val="${d}">${d.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>ABS (Antibloccaggio Freni)</strong><div class="fh4-muted">OFF = +10% CR</div></div>
          <button class="fh4-toggle ${s.abs ? 'on' : ''}" data-toggle="abs">${s.abs ? 'ON' : 'OFF (+10% CR)'}</button>
        </div>

        <div class="fh4-set-row">
          <div><strong>Controllo Trazione (TCS)</strong><div class="fh4-muted">OFF = +15% CR</div></div>
          <div class="fh4-seg-group">
            ${(['off', 'med', 'full'] as const).map((tc) => `
              <button class="fh4-seg-btn ${s.tractionControl === tc ? 'active' : ''}" data-set="tractionControl" data-val="${tc}">${tc.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Cambio Manuale (Q/E)</strong><div class="fh4-muted">Manuale = +10% CR</div></div>
          <button class="fh4-toggle ${s.manualGearbox ? 'on' : ''}" data-toggle="manualGearbox">${s.manualGearbox ? 'MANUALE (+10% CR)' : 'AUTOMATICO'}</button>
        </div>

        <div class="fh4-set-row">
          <div><strong>Assistenza Controsterzo Drift</strong><div class="fh4-muted">Mantiene derapate fluide stile Forza Horizon</div></div>
          <button class="fh4-toggle ${s.driftAssist !== false ? 'on' : ''}" data-toggle="driftAssist">${s.driftAssist !== false ? 'ON' : 'OFF'}</button>
        </div>

        <div class="fh4-set-row">
          <div><strong>Riavvolgimento Forza [BACKSPACE / Y]</strong><div class="fh4-muted">OFF = +10% CR</div></div>
          <button class="fh4-toggle ${s.rewindEnabled !== false ? 'on' : ''}" data-toggle="rewindEnabled">${s.rewindEnabled !== false ? 'ATTIVO' : 'OFF (+10% CR)'}</button>
        </div>

        <div class="fh4-set-row">
          <div><strong>Inseguimenti Polizia Free-Roam</strong><div class="fh4-muted">Volanti Interceptor attive oltre 220 km/h (spente durante le gare)</div></div>
          <button class="fh4-toggle ${s.policePursuitEnabled !== false ? 'on' : ''}" data-toggle="policePursuitEnabled">${s.policePursuitEnabled !== false ? 'ATTIVI' : 'SPENTI'}</button>
        </div>
      `;
    } else if (this.settingsCat === 'audio') {
      rightHtml = `
        <div class="fh4-set-row">
          <div><strong>Audio Master</strong></div>
          <button class="fh4-toggle ${s.audioEnabled !== false ? 'on' : ''}" data-toggle="audioEnabled">${s.audioEnabled !== false ? 'ATTIVO' : 'MUTO'}</button>
        </div>
        <div class="fh4-set-row">
          <div><strong>Stazione Radio Festival [N]</strong><div class="fh4-muted">Musica procedurale sincronizzata al Festival</div></div>
          <div class="fh4-seg-group">
            ${(['pulse', 'bass', 'synth', 'off'] as const).map((st) => `
              <button class="fh4-seg-btn ${(s.radioStation || 'pulse') === st ? 'active' : ''}" data-set="radioStation" data-val="${st}">${st.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>
        <div class="fh4-set-row">
          <div><strong>Volume Master</strong><span class="fh4-range-val">${s.masterVolume}%</span></div>
          <input type="range" class="fh4-range" min="0" max="100" value="${s.masterVolume}" data-range="masterVolume">
        </div>
        <div class="fh4-set-row">
          <div><strong>Volume Motore &amp; Scarico</strong><span class="fh4-range-val">${s.engineVolume}%</span></div>
          <input type="range" class="fh4-range" min="0" max="150" value="${s.engineVolume}" data-range="engineVolume">
        </div>
      `;
    } else if (this.settingsCat === 'controls') {
      rightHtml = `
        ${this._renderInteractiveKeyboardHtml()}
        <div class="fh4-set-row" style="margin-top:12px">
          <div><strong>Sensibilità Sterzo</strong><span class="fh4-range-val">${s.steerSensitivity}%</span></div>
          <input type="range" class="fh4-range" min="50" max="160" value="${s.steerSensitivity}" data-range="steerSensitivity">
        </div>
        <div class="fh4-set-row">
          <div><strong>Linearità Sterzo</strong><span class="fh4-range-val">${s.steerLinearity}%</span></div>
          <input type="range" class="fh4-range" min="80" max="200" value="${s.steerLinearity}" data-range="steerLinearity">
        </div>
        <div class="fh4-set-row">
          <div><strong>Volante Sim-Racing / Gamepad USB</strong><div class="fh4-muted">Logitech, Thrustmaster, Fanatec, Xbox/PS Controller</div></div>
          <button class="fh4-btn-secondary" id="set-webhid-btn">RILEVA VOLANTE USB</button>
        </div>
      `;
    } else {
      const sb = Boolean(this.career.profile.sandboxUnlockAll);
      rightHtml = `
        <div class="fh4-set-row">
          <div><strong>Stile HUD &amp; Tachimetro</strong><div class="fh4-muted">Scegli tra Horizon, Classico dettagliato (LED + pedali + G-Force), F1 o Minimale</div></div>
          <div class="fh4-seg-group">
            ${([
              { id: 'horizon', lbl: 'HORIZON' },
              { id: 'classic', lbl: 'CLASSICO' },
              { id: 'f1', lbl: 'F1' },
              { id: 'minimal', lbl: 'MINIMALE' }
            ] as const).map((hp) => `
              <button class="fh4-seg-btn ${(s.hudPreset || 'horizon') === hp.id ? 'active' : ''}" data-set="hudPreset" data-val="${hp.id}">${hp.lbl}</button>
            `).join('')}
          </div>
        </div>
        <div class="fh4-set-row">
          <div><strong>Unità Velocità</strong></div>
          <div class="fh4-seg-group">
            <button class="fh4-seg-btn ${s.speedUnits === 'kmh' ? 'active' : ''}" data-set="speedUnits" data-val="kmh">KM/H</button>
            <button class="fh4-seg-btn ${s.speedUnits === 'mph' ? 'active' : ''}" data-set="speedUnits" data-val="mph">MPH</button>
          </div>
        </div>
        <div class="fh4-set-row">
          <div><strong>Modalità Sandbox (Sblocca tutte le Auto)</strong><div class="fh4-muted">Opzionale: disattiva per la Carriera Vera progressiva</div></div>
          <button class="fh4-toggle ${sb ? 'on' : ''}" id="set-sandbox-toggle">${sb ? 'SANDBOX ATTIVO' : 'CARRIERA VERA'}</button>
        </div>
        <div class="fh4-set-row">
          <div><strong>Salvataggio Carriera JSON</strong><div class="fh4-muted">Esporta backup o ripristina progressi</div></div>
          <div class="fh4-inline-actions">
            <button class="fh4-btn-secondary" id="car-export-save">ESPORTA JSON</button>
            <button class="fh4-btn-ghost" id="car-reset-save">RESET CARRIERA</button>
          </div>
        </div>
      `;
    }

    host.innerHTML = `
      <div class="fh4-settings-layout">
        <aside class="fh4-settings-rail">
          <div class="fh4-kicker">IMPOSTAZIONI</div>
          <button class="fh4-rail-btn ${this.settingsCat === 'graphics' ? 'active' : ''}" data-scat="graphics">${uiIcon('graphics', 16)}<span>Grafica &amp; FPS</span></button>
          <button class="fh4-rail-btn ${this.settingsCat === 'difficulty' ? 'active' : ''}" data-scat="difficulty">${uiIcon('difficulty', 16)}<span>Difficoltà &amp; CR</span></button>
          <button class="fh4-rail-btn ${this.settingsCat === 'audio' ? 'active' : ''}" data-scat="audio">${uiIcon('audio', 16)}<span>Audio &amp; Radio</span></button>
          <button class="fh4-rail-btn ${this.settingsCat === 'controls' ? 'active' : ''}" data-scat="controls">${uiIcon('controls', 16)}<span>Comandi &amp; Tastiera</span></button>
          <button class="fh4-rail-btn ${this.settingsCat === 'career' ? 'active' : ''}" data-scat="career">${uiIcon('hud', 16)}<span>HUD &amp; Carriera</span></button>
        </aside>
        <div class="fh4-settings-body">${rightHtml}</div>
      </div>
    `;

    const rerender = () => {
      this.renderSettingsInto(host, onAfterChange);
      onAfterChange?.();
    };

    host.querySelectorAll<HTMLButtonElement>('[data-scat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settingsCat = (btn.dataset.scat as SettingsCategoryId) || 'graphics';
        rerender();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.set as keyof GameSettings;
        const val = btn.dataset.val!;
        (this.settings as unknown as Record<string, unknown>)[key] = val;
        if (key === 'quality') {
          const q = val as QualityPreset;
          this.settings.shadowQuality = q === 'low' ? 'off' : q === 'medium' ? '1024' : '2048';
          this.settings.reflectionQuality = q === 'ultra' ? 'ultra' : q === 'high' ? 'high' : q === 'medium' ? 'low' : 'off';
          this.settings.vegetationDensity = q === 'ultra' ? 'high' : q === 'high' ? 'medium' : 'low';
        }
        if (key === 'season') this.callbacks.onSeasonChange(val as SeasonType);
        if (key === 'radioStation') this.callbacks.onRadioChange?.(val as 'pulse' | 'bass' | 'synth' | 'off');
        this.callbacks.onSettingsChanged();
        rerender();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggle as keyof GameSettings;
        const cur = Boolean((this.settings as unknown as Record<string, unknown>)[key]);
        (this.settings as unknown as Record<string, unknown>)[key] = !cur;
        this.callbacks.onSettingsChanged();
        rerender();
      });
    });

    host.querySelector('#set-camshake-toggle')?.addEventListener('click', () => {
      const next = (this.settings.cameraShakeIntensity ?? 0) > 0 ? 0 : 60;
      this.settings.cameraShakeIntensity = next;
      this.settings.speedFovIntensity = next > 0 ? 50 : 0;
      this.callbacks.onSettingsChanged();
      rerender();
    });

    host.querySelectorAll<HTMLInputElement>('[data-range]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const key = inp.dataset.range as keyof GameSettings;
        (this.settings as unknown as Record<string, unknown>)[key] = Number(inp.value);
        const valSpan = inp.closest('.fh4-set-row')?.querySelector('.fh4-range-val');
        if (valSpan) valSpan.textContent = `${inp.value}%`;
        this.callbacks.onSettingsChanged();
        onAfterChange?.();
      });
    });

    // Interactive QWERTY Keyboard hover/click inspection
    const allKeys = KEYBOARD_ROWS.flat();
    const updateKbInspector = (code: string) => {
      this.selectedKeyCode = code;
      const def = allKeys.find((k) => k.code === code);
      if (!def) return;
      host.querySelectorAll<HTMLButtonElement>('[data-kb-code]').forEach((b) => {
        b.classList.toggle('selected', b.dataset.kbCode === code);
      });
      const insp = host.querySelector('#fh4-kb-inspector');
      if (insp) {
        const groupLabel = def.group === 'drive'
          ? 'GUIDA'
          : def.group === 'action'
            ? 'AZIONE & DRIFT'
            : def.group === 'view'
              ? 'MAPPA, FOTO & HUD'
              : def.group === 'social'
                ? 'CONVOY & RADIO'
                : 'NON ASSEGNATO';
        insp.innerHTML = `
          <div class="fh4-kb-insp-key">${def.label}</div>
          <div>
            <div class="fh4-kicker">${groupLabel}</div>
            <strong>${def.title || 'Tasto Non Assegnato'}</strong>
            <div class="fh4-muted">${def.desc || 'Questo tasto non ha un comando attivo durante la guida.'}</div>
          </div>
        `;
      }
    };
    host.querySelectorAll<HTMLButtonElement>('[data-kb-code]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => updateKbInspector(btn.dataset.kbCode || 'W'));
      btn.addEventListener('click', () => updateKbInspector(btn.dataset.kbCode || 'W'));
    });

    host.querySelector('#set-sandbox-toggle')?.addEventListener('click', () => {
      this.career.profile.sandboxUnlockAll = !this.career.profile.sandboxUnlockAll;
      this.career.save();
      rerender();
    });

    host.querySelector('#set-webhid-btn')?.addEventListener('click', async () => {
      const res = await this.callbacks.onRequestWebHID?.();
      const btn = host.querySelector('#set-webhid-btn');
      if (btn && res) btn.textContent = res.slice(0, 24);
    });

    host.querySelector('#car-export-save')?.addEventListener('click', () => {
      const json = this.career.exportJSON();
      const blob = new Blob([json], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `apex-horizon-2.4-save.json`;
      a.click();
    });

    host.querySelector('#car-reset-save')?.addEventListener('click', () => {
      this.career.resetCareer();
      this.selectedCarId = this.career.profile.ownedCarIds[0] || 'bmw_m4';
      this.settings.teamId = this.selectedCarId;
      this.callbacks.onSelectCarPreview(this.getSelectedTeam());
      rerender();
    });
  }
}
