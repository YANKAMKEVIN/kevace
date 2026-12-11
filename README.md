# KevAce — Circuit Soleil

Tennis arcade original, jouable au clavier, à la manette ou au doigt sur téléphone.

**Jouer :** https://yankamkevin.github.io/kevace/

## Le jeu

- **8 joueurs aux styles distincts** : polyvalent, puissance, défense, service-volée, lifteur gaucher, toucher, canonnier, magicien. Chacun a son coup spécial (jauge Soleil ☀).
- **7 courts, 5 surfaces** (terre, gazon, dur, moquette, argile d'ambre) qui changent vraiment le rebond et la vitesse.
- **Carrière** : circuit de 32 joueurs, 9 tournois par saison (Challenger, Open, Majeur, Couronne), qualifications, classement mondial avec points qui vieillissent, XP, niveaux, points de caractéristiques, boutique d'équipement, 18 trophées.
- **Match rapide**, **deux joueurs** sur le même clavier, **défis d'entraînement** (cibles, service, endurance) avec médailles.
- Options : longueur des matchs, point décisif, aide au déplacement, frappe automatique, arbitre vocal, gaucher, qualité graphique, vitesse.

## Identité : l'affiche du tournoi et son tableau de score (version 1.4.0)

L'interface est fabriquée avec ce dont le jeu parle : une **affiche de tournoi de tennis des années 30**, et le **tableau de score à volets** du court.

- **Matière** : le papier crème de l'affiche lithographiée (grain, encres en aplats, ombres décalées comme un repérage imparfait) et le bois peint en vert du tableau. Les lignes du court font la grille : couloirs sur les bords, ligne de fond sous les en-têtes, carrés de service pour les chiffres. Tout est en CSS (`src/ui/identite/affiche.css`), sans image ajoutée.
- **Lettrage** : Limelight pour les titres et les chiffres (`src/assets/fonts/`, licence OFL à côté ; latin et latin étendu, woff2).
- **Bouton** : le volet, une plaque pendue à deux pitons, qui bascule sur son bord haut quand on l'enfonce (`volet.ts`, `volet.css`). Choix, onglets et interrupteurs sont des plaques sur leur réglette.
- **Verbe** : on ne « joue » pas, on **sert** (« Servir », « Resservir »).
- **Mouvement** : au repos, le tableau de l'accueil joue un jeu tout seul, une plaque bascule toutes les 2,2 s (`mouvement.ts`). En mouvement réduit, il reste figé sur « 40 – 30 ».
- **En match** : le HUD est le tableau de score (`tableau.ts`, `tableau.css`) : noms au pochoir, une plaque par chiffre, et seules les plaques qui changent basculent. Les jauges Soleil sont deux ardoises du même bois, la consigne du premier match une annonce de l'arbitre.
- Palette : terre battue `#C8553D`, crème `#F6EFE0`, vert gazon `#2E6B4F`, bleu `#2A6F97`. Tenu par `tests/identite.test.ts` et par `e2e/grille.mjs`.

## Premier lancement et bilan (grille « top 10 mobile »)

- **Accueil à un seul grand volet**, sous le pouce (centré à 75 % de la hauteur, au moins 240 × 52 px) : « Servir » pour un nouveau joueur, « Reprendre la carrière » quand une carrière est en cours, sinon « Carrière ». Les autres modes passent en petits volets dessous (`src/game/accueil.ts`).
- **Un seul toucher avant de jouer** : « Servir » lance tout de suite un premier match, où l'on sert en premier.
- **Premier geste guidé** : une main fantôme tapote le bouton Frappe (la touche J au clavier), le bouton est éclairé et le reste assombri. On frappe à travers la main. Elle disparaît à la première frappe et ne revient plus (`seenTutorial` dans le profil). Le guide est un module pur (`src/match/guide.ts`), l'affichage est dans `src/ui/guide.ts`.
- **Bilan** (`src/game/praise.ts`, `src/ui/screens/result.ts`) : 8 titres de victoire qui varient, une phrase qui nomme la performance (ou la cause de la défaite et la règle pour y remédier), puis la suite (tour suivant, XP du niveau suivant, médaille suivante) en dernier. Les éléments arrivent en file toutes les 300 ms (aucun délai en mouvement réduit). « Revanche » en un toucher ; les statistiques détaillées sont repliées.
- **Lisibilité** : textes à 4,5:1 au moins (brun sur crème), cibles d'au moins 44 px partout (48 px pour les volets), aucune information portée par la seule couleur (étoiles pleines ou creuses, coches sur les interrupteurs, le vainqueur et le joueur choisi, bord plein ou pointillé du coup signature).
- Vérifié par `e2e/grille.mjs` (lancé par `npm run e2e`) et par `tests/guide.test.ts`, `tests/praise.test.ts`, `tests/palette.test.ts` (contrastes et simulation de daltonisme, ΔE ≥ 10).

## Lire le jeu (version 1.5)

Comme dans les bons jeux de tennis mobiles, le court aide à lire l'échange, sans jouer à ta place :

- **point de rebond** : quand l'adversaire frappe, une cible dorée apparaît là où la balle va rebondir et se resserre jusqu'au rebond ;
- **zone de frappe** : un anneau au sol autour de ton joueur montre sa portée ; il s'allume en doré quand la balle est frappable ;
- **charge du coup** : un arc se remplit autour de tes pieds pendant que tu prépares le coup, et brille dans la fenêtre « Parfait ».

Les aides ne s'affichent que pour les joueurs humains. Courbes testées dans `tests/reading.test.ts`.

## Plus près du court (version 1.7)

- **caméra rapprochée au téléphone** : tenu droit (à partir d'un écran de format 2:1), le cadre de jeu se rapproche d'un quart. Les joueurs grandissent, le court tient toujours en largeur, et le bas de l'écran, vide jusqu'ici au-dessus des commandes, se remplit. Les écrans plus courts et le paysage gardent l'ancien cadre ;
- **suivi en profondeur** : quand la balle file au fond du court, le cadre glisse pour le montrer ; il revient vers nous quand elle approche ;
- **ralenti sur un bel échange** : un coup gagnant (ou un ace) après 10 frappes ou plus passe au ralenti, avec « Quel échange ! » et le nombre de frappes.

Courbes testées dans `tests/director.test.ts`.

## La frappe se sent (version 1.6)

- **impact** : chaque coup laisse une onde et des éclats au point de contact, d'autant plus forts que la balle part vite (crème pour un coup normal, doré pour un « Parfait », corail pour un smash, couleur du coup signature) ;
- **arrêt sur frappe** : un « Parfait », un smash ou un coup signature figent l'image un instant (70 à 110 ms), comme dans les jeux de sport ;
- **compteur d'échange** : dès la 4e frappe, une plaque « Échange · N » bat à chaque coup sous le tableau, se dore à 10 (« Bel échange ») et vire au corail à 16 (« Échange fou »).

En mouvement réduit, ni éclats ni arrêt sur frappe ni battement. Courbes testées dans `tests/impact.test.ts`.

## Le stade et la réalisation

- **Un vrai stade** : tribunes latérales pleines, muret décoré, chaise d'arbitre sous son parasol, lumière de fin d'après-midi et ombre des gradins sur le court. Le décor remplit l'écran dans tous les formats.
- **Entrée sur le court** : bandes de cinéma, nom du court, et la caméra descend du décor peint jusqu'au jeu (2,6 s, un appui la passe ; le match attend).
- **Réalisation télé** (`src/render/director.ts`) : le cadre suit l'échange, se resserre sur les balles de set et de match, donne un coup de zoom sur les coups gagnants, et passe au ralenti sur le point qui conclut un set ou le match.
- **Public vivant** : il se lève en ola à chaque point, et les flashs crépitent sur les grands points.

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

## Appli iOS

Le même jeu existe en appli iPhone et iPad (Capacitor), construite et lancée sur un simulateur iPhone à chaque PR (`.github/workflows/ios.yml`, `e2e/ios.mjs`).

- **Usages d'iOS** : plein écran sans barre d'état, indicateur d'accueil discret (un premier glisser du bas ne quitte pas la partie par mégarde), interface hors de l'encoche et de la barre d'accueil (`env(safe-area-inset-*)`), pas de rebond de la page. Le **glisser depuis le bord gauche** fait ce que fait le bouton retour d'Android ; l'appli ne se ferme jamais d'elle-même (règle de l'App Store). En arrière-plan, la partie se met en pause.
- **Icône et démarrage** : `npm run mobile:icones-ios` (même source que l'icône Android).
- **Version** : `npm run mobile:ios` reprend la version de `package.json` (et le numéro de build, comme le versionCode d'Android).

```bash
npm run mobile:ios      # jeu construit -> ios/ (Mac avec Xcode pour la suite)
open ios/App/App.xcodeproj
```

**Ce qu'il reste à faire de ton côté (Kevin)** : sans compte Apple Developer (99 $ par an), l'appli n'est pas signée ; elle tourne sur le simulateur mais ne s'installe ni sur un vrai iPhone, ni sur TestFlight, ni sur l'App Store. Avec le compte, il faudra créer l'identifiant `dev.kevin.kevace` dans App Store Connect et ajouter aux secrets du dépôt le certificat de distribution et une clé d'API App Store Connect ; la CI pourra alors publier sur TestFlight.

## Technique

- Vite + TypeScript strict, code modulaire (`core`, `data`, `match`, `career`, `save`, `render`, `input`, `audio`, `ui`, `game`).
- Moteur de match déterministe à pas fixe (1/120 s), graine reproductible, physique balle avec effet, surfaces, filet.
- Rendu Canvas pseudo-3D : décor pré-rendu hors écran, particules en pool, 60 i/s sur téléphone.
- Sauvegarde versionnée (enveloppe + somme de contrôle, copie de secours, migrations), 3 emplacements.
- Tests : `npm test` (règles du score, physique, IA, carrière, sauvegarde, deux saisons complètes simulées).
- Parcours complet joué par un bot dans Chromium : `npm run build && npm run e2e` (bureau, téléphone, paysage ; échoue à la moindre erreur console), puis la grille « top 10 mobile » sur téléphone debout (`e2e/grille.mjs` : bouton principal, touchers avant de jouer, main fantôme, premier coup en moins de 10 s, bilan, contrastes, cibles). `BASE_URL` (ou `GRILLE_PORT`) pour viser un autre serveur.
- CI GitHub Actions bloquante (types, lint, tests, build, e2e) puis déploiement GitHub Pages.

```bash
npm ci
npm run dev
npm run ci
```

Les illustrations peintes se déposent dans `src/assets/art/*.webp` (voir les prompts) ; sans elles, le jeu utilise son rendu vectoriel.
