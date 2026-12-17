import type { Audit } from './index';

/* Fixes from the second, independent blind review pass (tests/probes/*-2.json). */
export const AUDIT: Audit = {
  'ani-pet': { add: ['Bird | birds | pet bird | pet birds'] },
  'ani-bug': { reject: ['Snail — a mollusc, not an insect or bug'] },
  'ani-australia': { add: ['Tasmanian devil | tassie devil | tassie'], reject: ['Cane toad — introduced to Australia, not native'] },
  'ani-desert': { add: ['Dromedary | dromedary camel | arabian camel'] },
  'food-yellow': { add: ['Crookneck squash | yellow crookneck | yellow squash'] },
  'sp-water': { add: ['Underwater hockey | octopush'] },
  'sp-target': { add: ['Bocce | boccie', 'Croquet | crocket | croquette'] },
  'sp-race': { add: ['Canoe sprint | kayak sprint | canoe racing | kayak racing | sprint canoe'] },
  'sp-stick': { add: ['Kilikiti | kirikiti'] },
  'tech-nowheels': { add: ['Hot air balloon | baloon | balloon | hot-air balloon'] },
  'tech-electricveh': { add: ['Electric car | renault zoe | nissan leaf | nisan leaf | nissan leef | chevy bolt | bmw i3'] },
  'tech-cmachine': { add: ['Excavator | escavator | excavater'] },
  'sci-energy': { add: ['Solar energy | soler | solar | solar power'], unalias: ['petrol', 'gasoline', 'diesel', 'gas', 'kerosene'], reject: ['Petrol | gasoline | diesel | kerosene — refined fuels, not natural sources'] },
  'mus-wind': { reject: ['Organ — air comes from bellows, not the player\'s breath'] },
  'mus-strings': { add: ['Mandolin | mandoline'] },
  'ppl-body': { add: ['Philtrum', 'Elbow | elbo'] },
  'obj-vehicle': { add: ['Velomobile'] },
  'nat-tree': { reject: ['Bamboo — a grass, not a tree'] },
  'geo-africa': { add: ['Nigeria | nigera | nigeira'] },
  'sports-nfl-teams': { add: ['Green Bay Packers | packer'] },
  'sports-nba-teams': { add: ['Los Angeles Lakers | laker', 'Toronto Raptors | raptor'] },

};
