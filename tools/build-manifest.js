'use strict';

// Génère app.json : node tools/build-manifest.js
const fs = require('fs');
const path = require('path');

const t = (fr, en) => ({ en, fr });
const v = (id, fr, en) => ({ id, title: t(fr, en) });

const SETTINGS = {
  mode: {
    title: t('Mode', 'Mode'),
    values: [v('auto', 'Auto', 'Auto'), v('heat', 'Chauffage', 'Heat'), v('cool', 'Froid', 'Cool'), v('dry', 'Déshumidification', 'Dry')],
    set: ['Choisir le mode', 'Set the mode'],
    is: ['Le mode !{{est|n\'est pas}}', 'The mode !{{is|is not}}'],
    changed: ['Le mode a changé', 'The mode changed'],
  },
  fan: {
    title: t('Ventilation', 'Fan speed'),
    values: [v('auto', 'Auto', 'Auto'), ...[1, 2, 3, 4, 5].map((n) => v(String(n), `Vitesse ${n}`, `Speed ${n}`))],
    set: ['Choisir la ventilation', 'Set the fan speed'],
    is: ['La ventilation !{{est|n\'est pas}}', 'The fan speed !{{is|is not}}'],
    changed: ['La ventilation a changé', 'The fan speed changed'],
  },
  swing: {
    title: t('Balayage', 'Air swing'),
    values: [v('auto', 'Auto', 'Auto'), v('1', 'Tout en haut', 'Highest'), v('2', 'Haut', 'High'), v('3', 'Milieu', 'Middle'), v('4', 'Bas', 'Low'), v('5', 'Tout en bas', 'Lowest')],
    set: ['Choisir le balayage', 'Set the air swing'],
    is: ['Le balayage !{{est|n\'est pas}}', 'The air swing !{{is|is not}}'],
    changed: ['Le balayage a changé', 'The air swing changed'],
  },
  boost: {
    title: t('Puissance', 'Power level'),
    values: [v('normal', 'Normal', 'Normal'), v('quiet', 'Quiet (silencieux)', 'Quiet'), v('powerful', 'Powerful (boost)', 'Powerful')],
    set: ['Choisir Quiet, Powerful ou normal', 'Set Quiet, Powerful or normal'],
    is: ['La puissance !{{est|n\'est pas}}', 'The power level !{{is|is not}}'],
    changed: ['La puissance a changé', 'The power level changed'],
  },
};

const deviceArg = { type: 'device', name: 'device', filter: 'driver_id=clim' };
const dropdown = (name, s) => ({
  type: 'dropdown', name, title: s.title, values: s.values,
});
const formatted = ([fr, en]) => t(`${fr} : [[value]]`, `${en}: [[value]]`);

const capabilities = {};
const flow = { triggers: [], conditions: [], actions: [] };

flow.actions.push({
  id: 'start_with',
  title: t('Allumer avec ces réglages', 'Turn on with these settings'),
  titleFormatted: t(
    'Allumer en [[mode]] à [[temperature]], ventilation [[fan]], balayage [[swing]], puissance [[boost]]',
    'Turn on in [[mode]] at [[temperature]], fan [[fan]], swing [[swing]], power level [[boost]]',
  ),
  args: [
    deviceArg,
    dropdown('mode', SETTINGS.mode),
    {
      type: 'range', name: 'temperature', title: t('Température', 'Temperature'), min: 16, max: 30, step: 1, value: 20, label: '°C', labelDecimals: 0,
    },
    dropdown('fan', SETTINGS.fan),
    dropdown('swing', SETTINGS.swing),
    dropdown('boost', SETTINGS.boost),
  ],
});

for (const [name, s] of Object.entries(SETTINGS)) {
  const capability = `inverter_${name}`;
  capabilities[capability] = {
    type: 'enum', title: s.title, getable: true, setable: true, uiComponent: 'picker', values: s.values,
  };
  flow.triggers.push({
    id: `${capability}_changed`,
    title: t(...s.changed),
    args: [deviceArg],
    tokens: [{
      name: capability, type: 'string', title: s.title, example: s.values[0].title,
    }],
  });
  flow.conditions.push({
    id: `${name}_is`, title: t(...s.is), titleFormatted: formatted(s.is), args: [deviceArg, dropdown('value', s)],
  });
  flow.actions.push({
    id: `set_${name}`,
    title: t(...s.set),
    titleFormatted: formatted(s.set),
    hint: t(
      'Si la clim est éteinte, le réglage est gardé pour le prochain allumage.',
      'If the unit is off, the setting is kept for the next time it is turned on.',
    ),
    args: [deviceArg, dropdown('value', s)],
  });
}

const images = (dir) => ({
  small: `${dir}/assets/images/small.png`, large: `${dir}/assets/images/large.png`, xlarge: `${dir}/assets/images/xlarge.png`,
});

const manifest = {
  id: 'fr.ptiyannou.panasonicinverter',
  version: '1.2.0',
  compatibility: '>=12.0.0',
  sdk: 3,
  runtime: 'nodejs',
  platforms: ['local'],
  name: t('Panasonic Inverter', 'Panasonic Inverter'),
  description: t('Les réglages de votre télécommande de clim, dans vos Flows', 'The settings of your AC remote, in your Flows'),
  category: ['climate'],
  permissions: ['homey:wireless:ir'],
  author: { name: 'yann baillet' },
  brandColor: '#0B5CAD',
  images: images(''),
  source: 'https://github.com/ptiyannou/homey-panasonic-inverter',
  support: 'https://github.com/ptiyannou/homey-panasonic-inverter/issues',
  bugs: { url: 'https://github.com/ptiyannou/homey-panasonic-inverter/issues' },
  signals: {
    ir: {
      panasonic: {
        carrier: 36700,
        sof: [3456, 1728],
        eof: [432],
        words: [[432, 432], [432, 1296], [432, 10000, 3456, 1728]],
        interval: 30000,
        repetitions: 1,
        sensitivity: 0.3,
        minimalLength: 129,
        maximalLength: 217,
      },
    },
  },
  flow,
  capabilities,
  drivers: [{
    id: 'clim',
    name: t('Climatiseur Panasonic Inverter', 'Panasonic Inverter air conditioner'),
    class: 'airconditioning',
    platforms: ['local'],
    capabilities: ['onoff', 'target_temperature', ...Object.keys(capabilities)],
    capabilitiesOptions: { target_temperature: { min: 16, max: 30, step: 1 } },
    images: images('/drivers/clim'),
    pair: [
      { id: 'list_devices', template: 'list_devices', navigation: { next: 'add_devices' } },
      { id: 'add_devices', template: 'add_devices' },
    ],
  }],
};

fs.writeFileSync(path.join(__dirname, '..', 'app.json'), `${JSON.stringify(manifest, null, 2)}\n`);
