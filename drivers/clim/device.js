'use strict';

const Homey = require('homey');
const {
  buildFrame, buildState, buildBoostFrame, buildBoostState,
} = require('../../lib/panasonic');

const DEFAULTS = {
  onoff: false,
  target_temperature: 20,
  inverter_mode: 'heat',
  inverter_fan: 'auto',
  inverter_swing: 'auto',
  inverter_boost: 'normal',
};
const CAPABILITIES = Object.keys(DEFAULTS);
const BOOST_DELAY = 1000; // pause entre la trame des réglages et celle de Quiet ou Powerful
const POWERFUL_DURATION = 20 * 60 * 1000; // la clim coupe Powerful d'elle-même après 20 minutes (notice)

module.exports = class ClimDevice extends Homey.Device {

  async onInit() {
    this.signal = this.homey.rf.getSignalInfrared('panasonic');
    this.queue = Promise.resolve();

    for (const capability of CAPABILITIES) {
      if (this.getCapabilityValue(capability) === null) {
        await this.setCapabilityValue(capability, DEFAULTS[capability]);
      }
    }

    // La 1.0.0 envoyait Quiet et Powerful d'une façon que la clim ignorait : on repart de normal.
    if (!this.getStoreValue('boostKeys')) {
      await this.setCapabilityValue('inverter_boost', 'normal');
      await this.setStoreValue('boostKeys', true);
    }

    if (this.getCapabilityValue('inverter_boost') === 'powerful') this.watchPowerful();

    // Une trame contient tous les réglages sauf Quiet et Powerful : on regroupe les changements simultanés.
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
    const stateChanged = CAPABILITIES.some((c) => c !== 'inverter_boost' && c in changes);
    if ('onoff' in changes || (next.onoff && stateChanged)) await this.sendState(next);

    // Les valeurs ne changent dans Homey que si l'émission a réussi.
    const { inverter_boost: boost, ...state } = next;
    await this.store(state);

    // Quiet et Powerful sont des touches à bascule : on n'émet que s'il faut changer.
    const active = current.onoff ? current.inverter_boost : 'normal';
    if (next.onoff && boost !== active) {
      if ('onoff' in changes || stateChanged) await this.pause(BOOST_DELAY);
      await this.sendBoost(boost === 'normal' ? active : boost);
      if (boost === 'powerful') await this.setStoreValue('powerfulEnd', Date.now() + POWERFUL_DURATION);
    }
    await this.store({ inverter_boost: boost });
    if (boost === 'powerful') this.watchPowerful();
    else this.homey.clearTimeout(this.powerfulTimer);
  }

  /** Repasse Homey sur « normal », sans rien émettre, quand la clim coupe Powerful. */
  watchPowerful() {
    this.homey.clearTimeout(this.powerfulTimer);
    const remaining = Math.max(0, (this.getStoreValue('powerfulEnd') ?? 0) - Date.now());
    this.powerfulTimer = this.homey.setTimeout(() => {
      this.queue = this.queue.then(async () => {
        const over = Date.now() >= (this.getStoreValue('powerfulEnd') ?? 0);
        if (over && this.getCapabilityValue('inverter_boost') === 'powerful') await this.store({ inverter_boost: 'normal' });
      }).catch((error) => this.error(error));
    }, remaining);
  }

  async store(values) {
    for (const [capability, value] of Object.entries(values)) {
      if (value !== this.getCapabilityValue(capability)) await this.setCapabilityValue(capability, value);
    }
  }

  pause(ms) {
    return new Promise((resolve) => { this.homey.setTimeout(resolve, ms); });
  }

  async sendState(values) {
    const settings = {
      power: values.onoff,
      mode: values.inverter_mode,
      temperature: values.target_temperature,
      fan: values.inverter_fan,
      swing: values.inverter_swing,
    };
    this.log('Émission', JSON.stringify(settings), Buffer.from(buildState(settings)).toString('hex'));
    await this.signal.tx(buildFrame(settings));
  }

  async sendBoost(key) {
    this.log('Appui sur', key, Buffer.from(buildBoostState(key)).toString('hex'));
    await this.signal.tx(buildBoostFrame(key));
  }

};
