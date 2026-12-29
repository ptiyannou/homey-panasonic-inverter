'use strict';

const Homey = require('homey');
const { buildFrame, buildState } = require('../../lib/panasonic');

const DEFAULTS = {
  onoff: false,
  target_temperature: 20,
  inverter_mode: 'heat',
  inverter_fan: 'auto',
  inverter_swing: 'auto',
  inverter_boost: 'normal',
};
const CAPABILITIES = Object.keys(DEFAULTS);

module.exports = class ClimDevice extends Homey.Device {

  async onInit() {
    this.signal = this.homey.rf.getSignalInfrared('panasonic');
    this.queue = Promise.resolve();

    for (const capability of CAPABILITIES) {
      if (this.getCapabilityValue(capability) === null) {
        await this.setCapabilityValue(capability, DEFAULTS[capability]);
      }
    }

    // Chaque trame contient tous les réglages : on regroupe les changements simultanés.
    this.registerMultipleCapabilityListener(CAPABILITIES, (values) => this.apply(values), 500);
    this.log('Clim prête');
  }

  /** Applique des réglages. Les demandes simultanées sont traitées l'une après l'autre. */
  apply(changes) {
    const run = this.queue.then(() => this.applyNow(changes));
    this.queue = run.catch(() => {});
    return run;
  }

  async applyNow(changes) {
    const current = {};
    for (const capability of CAPABILITIES) {
      current[capability] = this.getCapabilityValue(capability) ?? DEFAULTS[capability];
    }
    const next = { ...current, ...changes };
    next.target_temperature = Math.round(next.target_temperature);
    // « Powerful » est un coup de boost : on ne le garde pas pour l'allumage suivant.
    if (!next.onoff && next.inverter_boost === 'powerful') next.inverter_boost = 'normal';

    // Clim éteinte : les réglages sont mémorisés pour le prochain allumage, sans rien émettre.
    if (next.onoff || 'onoff' in changes) await this.send(next);

    // Les valeurs ne changent dans Homey que si l'émission a réussi.
    for (const capability of CAPABILITIES) {
      if (next[capability] !== this.getCapabilityValue(capability)) {
        await this.setCapabilityValue(capability, next[capability]);
      }
    }
  }

  async send(values) {
    const settings = {
      power: values.onoff,
      mode: values.inverter_mode,
      temperature: values.target_temperature,
      fan: values.inverter_fan,
      swing: values.inverter_swing,
      boost: values.inverter_boost,
    };
    this.log('Émission', JSON.stringify(settings), Buffer.from(buildState(settings)).toString('hex'));
    await this.signal.tx(buildFrame(settings));
  }

};
