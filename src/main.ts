import '@fontsource/fraunces/900.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/700.css';
import './ui/styles.css';
import './ui/identite/lettrage.css';
import './ui/identite/affiche.css';
import './ui/identite/volet.css';
import './ui/identite/tableau.css';
import { App } from './game/app';
import { initNatif } from './native/natif';

const root = document.getElementById('app')!;
const app = new App(root);
app.go('title');
initNatif(app);

/** Point d'accès pour le parcours automatisé (tests de bout en bout). */
declare global {
  interface Window {
    __kevace: {
      app: App;
      screen: () => string;
      match: () => { phase: string; rally: number; score: unknown; over: boolean; me: { x: number; y: number } } | null;
      setAuto: (on: boolean, speed?: number) => void;
      career: () => unknown;
      fps: () => number;
    };
  }
}
window.__kevace = {
  app,
  screen: () => app.screen,
  match: () => {
    const e = app.runner?.engine;
    return e ? { phase: e.phase, rally: e.rally, score: e.score, over: e.over, me: { x: e.players[0].x, y: e.players[0].y } } : null;
  },
  setAuto: (on, speed = 1) => app.runner?.setAuto(on, speed),
  career: () => app.career,
  fps: () => app.runner?.fps ?? 0,
};
