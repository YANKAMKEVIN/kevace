# KevAce — Circuit Soleil

Tennis arcade original, jouable au clavier, à la manette ou au doigt sur téléphone.

**Jouer :** https://yankamkevin.github.io/kevace/

## Le jeu

- **8 joueurs aux styles distincts** : polyvalent, puissance, défense, service-volée, lifteur gaucher, toucher, canonnier, magicien. Chacun a son coup spécial (jauge Soleil ☀).
- **7 courts, 5 surfaces** (terre, gazon, dur, moquette, argile d'ambre) qui changent vraiment le rebond et la vitesse.
- **Carrière** : circuit de 32 joueurs, 9 tournois par saison (Challenger, Open, Majeur, Couronne), qualifications, classement mondial avec points qui vieillissent, XP, niveaux, points de caractéristiques, boutique d'équipement, 18 trophées.
- **Match rapide**, **deux joueurs** sur le même clavier, **défis d'entraînement** (cibles, service, endurance) avec médailles.
- Options : longueur des matchs, point décisif, aide au déplacement, frappe automatique, arbitre vocal, gaucher, qualité graphique, vitesse.

## Commandes

| | Clavier (solo) | Tactile | Manette |
|---|---|---|---|
| Se déplacer / viser | Flèches ou ZQSD | Joystick | Stick |
| Frappe (lift) | J / F | Frappe | A |
| Slice | K / G | Slice | X |
| Lob | L / H | Lob | Y / B |
| Coup spécial | Espace / I | ☀ | LB / RB |
| Pause | Échap / P | ⏸ | Start |

À deux : joueur 1 ZQSD + F/G/H/T, joueur 2 flèches + J/K/L/I.

Appuyer tôt charge le coup : plus la charge est longue et le joueur bien placé, plus la frappe est précise et puissante.

## Appli Android

L'APK se télécharge depuis le téléphone : <https://github.com/yankamkevin/kevace/releases/latest/download/kevace.apk> (l'ouvrir, puis autoriser l'installation).

- Plein écran, écran toujours allumé, icône et écran de démarrage tirés de l'illustration du titre (la joueuse devant le soleil).
- Commandes tactiles : joystick sous le pouce gauche, boutons de frappe et coup signature à droite.
- Bouton retour :
  - en plein match, il met en pause, puis reprend (jamais d'abandon accidentel) ;
  - ailleurs, il fait comme le bouton « Retour » de l'écran (le circuit ramène au titre, carrière sauvegardée) ;
  - au titre, il quitte l'appli.
- Quand l'appli passe derrière, le match se met en pause, le son se coupe et la carrière est sauvegardée.
- Tout est embarqué, polices comprises : l'appli marche hors ligne.

La CI (`.github/workflows/android.yml`) construit l'APK, le fait jouer au doigt sur un émulateur Android (`e2e/android.mjs` : carrière, tournoi, vrai match au joystick tactile, bouton retour, arrière-plan, paysage) puis le publie dans les Releases à chaque fusion. Signature : secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, créés par `bash mobile/creer-cle.sh`.

## Technique

- Vite + TypeScript strict, code modulaire (`core`, `data`, `match`, `career`, `save`, `render`, `input`, `audio`, `ui`, `game`).
- Moteur de match déterministe à pas fixe (1/120 s), graine reproductible, physique balle avec effet, surfaces, filet.
- Rendu Canvas pseudo-3D : décor pré-rendu hors écran, particules en pool, 60 i/s sur téléphone.
- Sauvegarde versionnée (enveloppe + somme de contrôle, copie de secours, migrations), 3 emplacements.
- Tests : `npm test` (règles du score, physique, IA, carrière, sauvegarde, deux saisons complètes simulées).
- Parcours complet joué par un bot dans Chromium : `npm run build && npm run e2e` (bureau, téléphone, paysage ; échoue à la moindre erreur console).
- CI GitHub Actions bloquante (types, lint, tests, build, e2e) puis déploiement GitHub Pages.

```bash
npm ci
npm run dev
npm run ci
```

Les illustrations peintes se déposent dans `src/assets/art/*.webp` (voir les prompts) ; sans elles, le jeu utilise son rendu vectoriel.
