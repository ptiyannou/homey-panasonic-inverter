# Panasonic Inverter — appli Homey

![Panasonic Inverter](assets/images/xlarge.jpg)

<img src="docs/clim.jpg" width="240" alt="Climatiseur Panasonic CS-E12GFEW"> <img src="docs/telecommande.jpg" width="240" alt="Télécommande Panasonic A75C3095">

Pilote un climatiseur Panasonic Inverter en infrarouge depuis Homey, sans cloud, avec les réglages de la télécommande (hors minuterie). Appli non officielle, sans lien avec Panasonic.

*English: a Homey app that controls a Panasonic Inverter air conditioner over infrared, without the cloud, with every setting of the remote except the timer.*

## Réglages

| Réglage | Valeurs |
| --- | --- |
| Marche / arrêt | |
| Température | 16 à 30 °C |
| Mode | Auto, Chauffage, Froid, Déshumidification |
| Ventilation | Auto, vitesses 1 à 5 |
| Balayage | Auto, 5 positions |
| Puissance | Normal, Quiet, Powerful |

Chaque réglage a ses cartes de flow « Quand », « Et » et « Alors ». La carte **Allumer avec ces réglages** envoie tout en un seul ordre.

## Matériel

Conçue pour la **Panasonic CS-E12GFEW** et sa télécommande **A75C3095** (protocole Panasonic « DKE »). D'autres clims Panasonic Inverter peuvent utiliser d'autres codes infrarouges et ne pas répondre. Compatible avec Homey Pro et Homey Self-Hosted Server avec un Homey Bridge, placé en vue directe de la clim.

## Bon à savoir

- L'infrarouge ne va que dans un sens : si vous utilisez la télécommande, Homey ne le sait pas.
- Clim éteinte, un changement de réglage est mémorisé et envoyé à l'allumage suivant.
- La clim coupe Powerful d'elle-même au bout de 20 minutes : Homey repasse alors sur Normal.
- Quiet et Powerful sont des touches à bascule : si vous les changez avec la télécommande, Homey et la clim peuvent se décaler.
- Un ordre envoyé par Homey peut annuler une minuterie programmée avec la télécommande.

## Développement

```bash
npm test                      # tests des trames et des cartes
npm run build                 # régénère app.json
homey app validate
homey app install
```

## Licence

MIT, sauf `lib/panasonic.js`, dérivé de [IRremoteESP8266](https://github.com/crankyoldgit/IRremoteESP8266) et sous LGPL-2.1. Merci à [arduino-heatpumpir](https://github.com/ToniA/arduino-heatpumpir) pour les codes de Quiet et Powerful, et à Joran Haugli pour [Panasonic AC (IR)](https://github.com/haugli92/Homey-Panasonic-AC). Détails dans [NOTICE](NOTICE).
