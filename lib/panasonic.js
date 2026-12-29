'use strict';

/*
 * Codeur de trames infrarouges Panasonic (variante DKE, télécommande A75C3095).
 *
 * Copyright (c) 2026 yann baillet
 * SPDX-License-Identifier: LGPL-2.1-only
 *
 * La disposition des octets, les durées et la somme de contrôle viennent de
 * IRremoteESP8266 (src/ir_Panasonic.cpp et .h), (c) David Conran et
 * contributeurs, sous LGPL-2.1. Ce fichier en est dérivé : même licence.
 * https://github.com/crankyoldgit/IRremoteESP8266
 * La variante DKE a été repérée grâce à https://github.com/haugli92/Homey-Panasonic-AC
 */

// 8 octets d'en-tête fixes, puis 19 octets d'état. L'octet 26 est la somme de contrôle.
const TEMPLATE = [
  0x02, 0x20, 0xE0, 0x04, 0x00, 0x00, 0x00, 0x06,
  0x02, 0x20, 0xE0, 0x04, 0x00, 0x00, 0x00, 0x80, 0x00, 0x06,
  0x00, 0x0E, 0xE0, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00,
];
const HEADER_LENGTH = 8;
const CHECKSUM_INIT = 0xF4;

const MODES = {
  auto: 0, dry: 2, cool: 3, heat: 4,
};
const FANS = {
  auto: 0xA, 1: 3, 2: 4, 3: 5, 4: 6, 5: 7,
};
const SWINGS = {
  auto: 0xF, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5,
};
const BOOSTS = { normal: 0x00, quiet: 0x01, powerful: 0x20 };

const MIN_TEMP = 16;
const MAX_TEMP = 30;

// Index des « mots » du signal déclaré dans app.json (signals.ir.panasonic).
const WORD_ZERO = 0;
const WORD_ONE = 1;
const WORD_GAP = 2; // fin de la 1re section, pause de 10 ms, en-tête de la 2e

function lookup(table, key, label) {
  if (!Object.prototype.hasOwnProperty.call(table, key)) {
    throw new Error(`Réglage inconnu (${label}) : ${key}`);
  }
  return table[key];
}

function checksum(bytes) {
  return bytes.slice(0, 26).reduce((sum, b) => (sum + b) & 0xFF, CHECKSUM_INIT);
}

/** Construit les 27 octets correspondant à l'état complet de la clim. */
function buildState({
  power, mode, temperature, fan, swing, boost,
}) {
  const temp = Math.round(temperature);
  if (!(temp >= MIN_TEMP && temp <= MAX_TEMP)) {
    throw new Error(`Température hors limites : ${temperature}`);
  }
  const s = TEMPLATE.slice();
  s[13] = (lookup(MODES, mode, 'mode') << 4) | (power ? 1 : 0);
  s[14] = temp << 1;
  s[16] = (lookup(FANS, fan, 'ventilation') << 4) | lookup(SWINGS, swing, 'balayage');
  s[21] = lookup(BOOSTS, boost, 'puissance');
  s[26] = checksum(s);
  return s;
}

/** Convertit les octets en suite de mots, bit de poids faible en premier. */
function stateToFrame(state) {
  const frame = [];
  state.forEach((byte, index) => {
    if (index === HEADER_LENGTH) frame.push(WORD_GAP);
    for (let bit = 0; bit < 8; bit++) {
      frame.push((byte >> bit) & 1 ? WORD_ONE : WORD_ZERO);
    }
  });
  return frame;
}

function buildFrame(settings) {
  return stateToFrame(buildState(settings));
}

module.exports = {
  MODES, FANS, SWINGS, BOOSTS, MIN_TEMP, MAX_TEMP, buildState, stateToFrame, buildFrame, checksum,
};
