/**
 * APEX HORIZON 3.0 — Shared Open-World Event Rich Metadata Catalog
 * Single source of truth used by BOTH the Main Menu Events Hub (horizonUI.ts)
 * and the In-Game Right-Side Portal Preview Card (hud.ts).
 */

export interface EventRichMeta {
  evId: string;
  badge: string;
  accent: string;
  photo: string;
  gallery: string[];
  location: string;
  routeDesc: string;
  howToWin: string;
  rewardText: string;
}

export const FEATURED_OW_EVENTS: EventRichMeta[] = [
  {
    evId: 'race_goliath',
    badge: 'THE GOLIATH · 18 KM',
    accent: '#ffb703',
    photo: './assets/events/goliath_v30.webp',
    gallery: ['./assets/events/goliath_v30.webp', './assets/events/downtown_v30.webp', './assets/events/canyon_v30.webp'],
    location: 'Giro Completo Horizon Valley (Tutti i 10 Biomi · 28 Checkpoint)',
    routeDesc: 'L’endurance leggendaria da oltre 18 km che attraversa il Ponte Sospeso 800m, Costa Azzurra, Neon Downtown, Horizon Stunt Stadium, Passo Alpino, Red Canyon e Lago Smeraldo!',
    howToWin: 'Taglia tutti i 28 checkpoint senza errori per incassare +85.000 CR, +2 Horizon Wheelspin e completare la sfida Leggenda della Playlist!',
    rewardText: '+85.000 CR · +2 WHEELSPIN'
  },
  {
    evId: 'forzathon_live_hub',
    badge: 'FORZATHON LIVE · 3 ROUND',
    accent: '#ff1464',
    photo: './assets/events/stadium_v30.webp',
    gallery: ['./assets/events/stadium_v30.webp', './assets/events/roof_v30.webp', './assets/events/festival.webp'],
    location: 'Horizon Festival Arena · Evento a Tempo 3 Round',
    routeDesc: 'Sfida continua in 3 round consecutivi (Sprint >180 km/h → Drift 25.000 pts → Salti & Alta Velocità) con timer globale da 4 minuti.',
    howToWin: 'Supera tutti e 3 i round prima dello scadere del tempo per vincere subito +150 Forzathon Points, +35.000 CR e 1 Super Wheelspin!',
    rewardText: '+150 FP · +35.000 CR · 1 SUPER WS'
  },
  {
    evId: 'ds_downtown_roof',
    badge: 'SALTO TETTO DOWNTOWN',
    accent: '#00d4ff',
    photo: './assets/events/roof_v30.webp',
    gallery: ['./assets/events/roof_v30.webp', './assets/events/downtown_v30.webp', './assets/events/downtown_night_v30.webp'],
    location: 'Coastal City · Parcheggio Multipiano Gymkhana (Quota 10.4m)',
    routeDesc: 'Sali sulla rampa del parcheggio multipiano di Downtown, attraversa il tetto Neon Gymkhana e lanciati nel vuoto sopra il Boulevard tra i grattacieli!',
    howToWin: 'Sfrutta tutta la lunghezza del tetto per lanciarti oltre i 200 km/h e superare i 240 metri per le 3 stelle.',
    rewardText: '+20.000 CR · +4.100 XP'
  },
  {
    evId: 'race_baja_canyon',
    badge: 'RED CANYON BAJA 500',
    accent: '#f97316',
    photo: './assets/events/canyon_v30.webp',
    gallery: ['./assets/events/canyon_v30.webp', './assets/events/goliath_v30.webp', './assets/events/alpine.webp'],
    location: 'Red Canyon & Baja Desert · Arco Naturale & Parco Eolico',
    routeDesc: 'Rally ad alta velocità sulla sabbia rossa del Canyon passando sotto l’Arco Naturale in roccia e sotto le 18 turbine eoliche giganti.',
    howToWin: 'Usa AWD, Gomme Rally e Sospensioni Offroad per mantenere massima trazione su sabbia e sterrato.',
    rewardText: '+35.500 CR · +7.600 XP'
  },
  {
    evId: 'race_stadium_gp',
    badge: 'AUTODROMO HORIZON CUP',
    accent: '#10b981',
    photo: './assets/events/stadium_v30.webp',
    gallery: ['./assets/events/stadium_v30.webp', './assets/events/monza.webp', './assets/events/festival.webp'],
    location: 'Horizon Stunt Stadium · Circuito Permanente Nord-Est',
    routeDesc: 'Circuito asfaltato velocissimo con cordoli racing che circonda la colossale Arena Stunt illuminata da 8 torri faro.',
    howToWin: 'Sfrutta l’aerodinamica in curva veloce e stacca al limite sui cordoli rosso-bianchi per scendere sotto i 50 secondi.',
    rewardText: '+35.500 CR · +7.600 XP'
  },
  {
    evId: 'drag_quarter',
    badge: 'DRAG 1/4 MIGLIO',
    accent: '#f97316',
    photo: './assets/events/drag.webp',
    gallery: ['./assets/events/drag.webp', './assets/events/festival.webp', './assets/events/sprint.webp'],
    location: 'Aeroporto Horizon · Pista Principale 402m',
    routeDesc: 'Sfida pura di accelerazione da fermo sulla pista in cemento dell’Aeroporto Horizon con semaforo NHRA Christmas Tree reale.',
    howToWin: 'Scatta appena si accende la luce VERDE senza anticipare. Usa trazione AWD e gomme Slick in Officina per scendere sotto i 9.5 secondi!',
    rewardText: '+24.500 CR · +4.800 XP'
  },
  {
    evId: 'dz_port_park',
    badge: 'DRIFT ZONE',
    accent: '#ff1464',
    photo: './assets/events/drift.webp',
    gallery: ['./assets/events/drift.webp', './assets/events/rain.webp', './assets/events/festival.webp'],
    location: 'Porto Industriale & Piazzale Container',
    routeDesc: 'Percorso tecnico tra container e gru portuali disegnato per concatenare derapate lunghe e cambi di direzione fluidi.',
    howToWin: 'Mantieni un angolo di sbandata tra 20° e 55° usando [SPAZIO] per iniziare il traverso e dosando gas e controsterzo.',
    rewardText: '+22.500 CR · +4.600 XP'
  },
  {
    evId: 'hillclimb_alpine',
    badge: 'SCALATA 12 TORNANTI',
    accent: '#22c55e',
    photo: './assets/events/tunnel_v30.webp',
    gallery: ['./assets/events/tunnel_v30.webp', './assets/events/alpine.webp', './assets/events/winter.webp'],
    location: 'Passo Alpino · 12 Tornanti · 2 Tunnel 3D · Quota 140m',
    routeDesc: 'Salita mozzafiato stile Passo dello Stelvio con 12 tornanti, Borgo Alpino San Marco e 2 nuovi tunnel 3D con eco reale dello scarico!',
    howToWin: 'Frena dritto prima di ogni tornante, sfiora l’Apex interno e goditi il rombo nei tunnel alpini.',
    rewardText: '+35.500 CR · +7.600 XP'
  },
  {
    evId: 'race_street_scene',
    badge: 'MIDNIGHT NEON DOWNTOWN',
    accent: '#a855f7',
    photo: './assets/events/downtown_night_v30.webp',
    gallery: ['./assets/events/downtown_night_v30.webp', './assets/events/downtown_v30.webp', './assets/events/roof_v30.webp'],
    location: 'Coastal City & Grattacieli Neon',
    routeDesc: 'Gara clandestina notturna ad alta tensione tra i grattacieli illuminati di Coastal City, gli skybridge neon e il traffico aperto.',
    howToWin: 'Attenzione agli incroci a 90° e alle volanti Interceptor: traiettorie pulite e gas spalancato sui rettilinei.',
    rewardText: '+35.500 CR · +7.600 XP'
  },
  {
    evId: 'race_dirt_rally',
    badge: 'DIRT RALLY',
    accent: '#eab308',
    photo: './assets/events/winter.webp',
    gallery: ['./assets/events/winter.webp', './assets/events/alpine.webp', './assets/events/desert_gp.webp'],
    location: 'Sentieri Sterrati del Lago Smeraldo',
    routeDesc: 'Speciale Rally mista su sterrato, fango e ghiaia attorno al Lago Smeraldo.',
    howToWin: 'Monta Pneumatici Rally e Sospensioni Offroad + Trazione AWD in Officina per avere trazione totale.',
    rewardText: '+35.500 CR · +7.600 XP'
  }
];

export function getEventPreviewMeta(ev: { id: string; type: string; name: string; subtitle: string; color: string }): {
  photo: string;
  desc: string;
  rewardText: string;
  accent: string;
} {
  const rich = FEATURED_OW_EVENTS.find((f) => f.evId === ev.id);
  if (rich) {
    return {
      photo: rich.photo,
      desc: rich.routeDesc,
      rewardText: rich.rewardText,
      accent: rich.accent
    };
  }
  const fallbackPhoto =
    ev.type === 'drag_half' || ev.type === 'drag_quarter' ? './assets/events/drag.webp' :
    ev.type === 'drift_zone' ? './assets/events/drift.webp' :
    ev.type === 'speed_trap' || ev.type === 'speed_zone' ? './assets/events/goliath_v30.webp' :
    ev.type === 'danger_sign' ? './assets/events/roof_v30.webp' :
    ev.type === 'hillclimb' ? './assets/events/tunnel_v30.webp' :
    ev.type === 'dirt_rally' ? './assets/events/canyon_v30.webp' :
    ev.type === 'street_scene' ? './assets/events/downtown_night_v30.webp' :
    ev.type === 'festival_hub' ? './assets/events/festival.webp' :
    './assets/events/stadium_v30.webp';

  const fallbackReward =
    ev.type === 'festival_hub' ? 'GARAGE · UPGRADE · WHEELSPIN' :
    ev.type === 'speed_trap' || ev.type === 'speed_zone' ? '+16.500 CR · +3.300 XP' :
    ev.type === 'danger_sign' ? '+20.000 CR · +4.100 XP' :
    ev.type === 'drift_zone' ? '+22.500 CR · +4.600 XP' :
    ev.type === 'drag_half' || ev.type === 'drag_quarter' ? '+24.500 CR · +4.800 XP' :
    '+35.500 CR · +7.600 XP';

  return {
    photo: fallbackPhoto,
    desc: ev.subtitle,
    rewardText: fallbackReward,
    accent: ev.color || '#ff1464'
  };
}
