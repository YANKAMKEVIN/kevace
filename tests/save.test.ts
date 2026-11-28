import { describe, expect, it } from 'vitest';
import { SaveStore, SAVE_VERSION, checksum, decode, defaultSettings, encode, memoryStorage, migrate, newSave } from '../src/save/save';
import { newCareer, startEvent } from '../src/career/career';

const mk = () => newSave(newCareer('kev', 'normal', 7));

describe('sauvegarde', () => {
  it('aller-retour fidèle', () => {
    const s = mk();
    startEvent(s.career);
    const back = decode(encode(s));
    expect(back).toEqual(s);
  });

  it('écrit, relit et résume les emplacements', () => {
    const store = new SaveStore(memoryStorage());
    expect(store.read(0).data).toBeNull();
    expect(store.write(1, mk())).toBe(true);
    const sums = store.summaries();
    expect(sums[0]).toBeNull();
    expect(sums[1]!.playerId).toBe('kev');
    expect(sums[1]!.season).toBe(1);
  });

  it('restaure la copie de secours si la sauvegarde est corrompue', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    const a = mk();
    store.write(0, a);
    a.career.coins = 999;
    store.write(0, a);
    kv.setItem('kevace.slot0', kv.getItem('kevace.slot0')!.replace('999', '998'));
    const r = store.read(0);
    expect(r.restored).toBe(true);
    expect(r.data!.career.coins).toBe(100);
  });

  it('signale une sauvegarde illisible sans copie', () => {
    const kv = memoryStorage();
    kv.setItem('kevace.slot2', '{pas du json');
    const r = new SaveStore(kv).read(2);
    expect(r.data).toBeNull();
    expect(r.error).toBeTruthy();
  });

  it('migre une sauvegarde v1', () => {
    const s = mk() as unknown as Record<string, unknown>;
    const career = s.career as Record<string, unknown>;
    delete career.grandSlam;
    delete career.drills;
    const totals = career.totals as Record<string, unknown>;
    delete totals.fastestServe;
    s.version = 1;
    const m = migrate(s);
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.career.grandSlam).toBe(false);
    expect(m.career.drills).toEqual({});
    expect(m.career.totals.fastestServe).toBe(0);
  });

  it('refuse une version future et des données incohérentes', () => {
    const s = mk() as unknown as Record<string, unknown>;
    s.version = SAVE_VERSION + 1;
    expect(() => migrate(s)).toThrow();
    const bad = mk();
    bad.career.week = 99;
    expect(() => decode(encode(bad))).toThrow();
  });

  it('import / export', () => {
    const store = new SaveStore(memoryStorage());
    store.write(0, mk());
    const txt = store.exportSlot(0)!;
    expect(store.importSlot(2, txt).ok).toBe(true);
    expect(store.importSlot(1, 'nimporte quoi').ok).toBe(false);
    expect(store.read(2).data!.career.playerId).toBe('kev');
  });

  it('réglages et profil : valeurs par défaut et fusion', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    expect(store.loadSettings(true).assistMove).toBe(true);
    expect(store.loadSettings(false).assistMove).toBe(false);
    kv.setItem('kevace.settings', JSON.stringify({ music: 0.1 }));
    const s = store.loadSettings();
    expect(s.music).toBe(0.1);
    expect(s.sfx).toBe(defaultSettings().sfx);
    kv.setItem('kevace.settings', 'corrompu');
    expect(store.loadSettings().music).toBe(defaultSettings().music);
    const p = store.loadProfile();
    p.drills.cibles = 2;
    store.saveProfile(p);
    expect(store.loadProfile().drills.cibles).toBe(2);
  });

  it('somme de contrôle sensible au moindre changement', () => {
    expect(checksum('abc')).not.toBe(checksum('abd'));
  });
});
