'use strict';

const { randomUUID } = require('crypto');
const Homey = require('homey');

module.exports = class ClimDriver extends Homey.Driver {

  // L'infrarouge ne permet pas de détecter la clim : on propose un appareil à ajouter.
  async onPairListDevices() {
    return [{ name: 'Panasonic Inverter', data: { id: randomUUID() } }];
  }

};
