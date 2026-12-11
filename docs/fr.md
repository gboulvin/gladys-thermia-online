# Thermia Online

Pompe à chaleur Thermia : températures, eau chaude, alarmes.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **Thermia Online** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et saisissez l'e-mail et le mot de passe de votre compte Thermia Online (online.thermia.se), puis l'intervalle de rafraîchissement (300 s par défaut, une minute minimum). Le bouton **Tester le compte** vérifie la connexion. L'intégration lit le cloud : aucun accès local n'est nécessaire.

## Utilisation

Ouvrez **Découverte** : chaque pompe à chaleur du compte apparaît comme un appareil avec les températures extérieure, intérieure, d'eau chaude et de consigne, un interrupteur **Boost eau chaude**, un indicateur **En ligne** et un indicateur **Alarme active**. Ajoutez-le à vos tableaux de bord.

## Scènes et tableaux de bord

- Déclencheurs : **Alarme déclenchée** (variable `title`) et **Pompe à chaleur hors ligne**, émis au changement d'état.
- Actions : **Rafraîchir les données Thermia** et **Régler le boost d'eau chaude** (pompe, activé ou non).
- Widget **Pompe à chaleur** : températures en direct, bouton de boost et bouton de rafraîchissement.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez un ticket sur le [dépôt GitHub](https://github.com/gboulvin/gladys-thermia-online/issues).
