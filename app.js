'use strict';

const Homey = require('homey');

// Cartes de flow à un seul réglage : identifiant du réglage -> capacité Homey.
const SETTINGS = {
  mode: 'inverter_mode',
  fan: 'inverter_fan',
  swing: 'inverter_swing',
  boost: 'inverter_boost',
};

class PanasonicInverterApp extends Homey.App {

  async onInit() {
    this.homey.flow.getActionCard('start_with')
      .registerRunListener(({
        device, mode, temperature, fan, swing, boost,
      }) => device.apply({
        onoff: true,
        target_temperature: temperature,
        inverter_mode: mode,
        inverter_fan: fan,
        inverter_swing: swing,
        inverter_boost: boost,
      }));

    for (const [name, capability] of Object.entries(SETTINGS)) {
      this.homey.flow.getActionCard(`set_${name}`)
        .registerRunListener((args) => args.device.apply({ [capability]: args.value }));
      this.homey.flow.getConditionCard(`${name}_is`)
        .registerRunListener((args) => args.device.getCapabilityValue(capability) === args.value);
    }

    this.log('Panasonic Inverter prête');
  }

}

module.exports = PanasonicInverterApp;
