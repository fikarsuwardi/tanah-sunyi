/**
 * Aplikasi UI: kerangka layar, tab, modal, dan satu penangan klik untuk semua tombol. UI tidak
 * pernah mengubah state permainan sendiri; semua lewat store.dispatch.
 */
import type { GameState } from '../game/types';
import { store, type ChangeInfo } from '../game/store';
import type { Command } from '../game/systems/actions';
import { bridge } from '../game/bridge';
import { KEY_AUTO, KEY_MANUAL, savedAt } from '../game/systems/save';
import { LOCATIONS } from '../game/systems/data';
import { atBase } from '../game/systems/inventory';
import { sound } from '../audio/sound';
import { renderHeader, renderStatus, renderAllWarnings } from './components/StatusBar';
import { renderActions } from './components/ActionPanel';
import { renderInventory } from './components/InventoryPanel';
import { renderCraftingTab } from './components/CraftingPanel';
import { renderBase } from './components/BasePanel';
import { renderRelations } from './components/CharacterPanel';
import { renderQuests } from './components/QuestPanel';
import { renderLog } from './components/LogPanel';
import { renderEvent } from './components/EventModal';
import { renderDialogue } from './components/DialogueModal';
import { renderSavePanel } from './components/SavePanel';
import { renderGameOver } from './components/GameOverScreen';
import { renderVictory } from './components/VictoryScreen';
import { renderMapCard } from './components/MapPanel';
import { renderHelp, renderTitle } from './components/TitleScreen';
import { pesanTerkirim, pesanReview, readReviewForm, renderReviewDone, renderReviewForm, syncReviewForm, type PesanReview } from './components/ReviewModal';
import { bacaReview, bolehReview, draftDari, isiReview, kirimReview, simpanReview, type DraftReview } from '../review';
import { idPerangkat } from '../kunjungan';
import { jadwalkanKartuLokasi } from './components/KartuLokasi';
import { renderKartuNama, sinkronNama } from './components/KartuNama';
import { bacaNama, namaSah, rapikanNamaPanggilan, simpanNama } from '../nama';
import { esc } from './dom';
import { L, isLang, lang } from '../i18n/lang';
import { applyLanguage } from '../game/systems/data';

type Tab = 'aksi' | 'tas' | 'buat' | 'basis' | 'orang' | 'tujuan' | 'log';
const TABS: [Tab, string, string, string][] = [
  ['aksi', 'Aksi', 'Actions', '🧭'],
  ['tas', 'Tas', 'Bag', '🎒'],
  ['buat', 'Buat', 'Craft', '🛠'],
  ['basis', 'Basis', 'Base', '⛺'],
  ['orang', 'Orang', 'People', '👥'],
  ['tujuan', 'Tujuan', 'Goals', '📜'],
  ['log', 'Log', 'Log', '📓'],
];

/** Klik yang terlalu cepat setelah tombol baru muncul diabaikan (ketukan yang menembus lapisan). */
const GUARD_MS = 350;

export class App {
  private root: HTMLElement;
  private tab: Tab = 'aksi';
  private sub: string | null = null;
  private invCat = 'semua';
  private craftCat = 'alat';
  private overlay: 'menu' | 'help' | 'warnings' | 'review' | 'nama' | null = null;
  private confirmText: string | null = null;
  private confirmFn: (() => void) | null = null;
  private selected: string | null = null;
  private lineShown = 1;
  private modalKey = '';
  private guardUntil = 0;
  private lastResult: { text?: string; summary?: string[] } | null = null;
  private langApplied = false;
  private toastTimer = 0;
  private fileInput!: HTMLInputElement;
  /** Form review: ketikan disimpan di sini selama halaman terbuka, jadi tidak hilang saat ditutup atau gagal. */
  private reviewDraft: DraftReview | null = null;
  private reviewSending = false;
  private reviewMsg: PesanReview | null = null;
  private reviewDone = false;
  /** Kartu nama panggilan: wajib sebelum masuk permainan, lalu `namaLalu` dijalankan. */
  private namaWajib = false;
  private namaLalu: (() => void) | null = null;
  private namaDraft = '';

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.innerHTML = `
      <div id="screen" class="screen-layer"></div>
      <div id="game" class="game">
        <header id="hud" class="hud"></header>
        <section id="status" class="status" aria-label="Status Arun"></section>
        <main class="main">
          <div class="left">
            <div id="map-wrap" class="map-wrap"><div id="map" class="map" aria-label="Peta Pulau Seruni"></div><div id="map-card"></div></div>
            <div id="log-desk" class="log-desk" aria-label="Catatan kejadian"></div>
          </div>
          <div class="right">
            <nav id="tabs" class="tabs" aria-label="Panel"></nav>
            <div id="panel" class="panel"></div>
          </div>
        </main>
      </div>
      <div id="modal" class="modal" hidden></div>
      <div id="confirm" class="modal confirm" hidden></div>
      <div id="toast" class="toast" role="status" aria-live="polite"></div>
      <input type="file" id="file" accept="application/json,.json" hidden>`;
    this.fileInput = this.root.querySelector('#file') as HTMLInputElement;
    this.fileInput.addEventListener('change', () => this.importFile());
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.root.addEventListener('input', (e) => this.onInput(e));
    // Enter di kolom nama panggilan (satu kolom dalam form) menyimpan, tanpa memuat ulang halaman.
    this.root.addEventListener('submit', (e) => {
      e.preventDefault();
      if ((e.target as HTMLElement).closest('#modal .nama-form')) this.simpanNamaPanggilan();
    });
    this.root.addEventListener('change', (e) => this.onReviewInput(e));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeOverlays();
    });
    bridge.onSelect((id) => {
      this.selected = id;
      this.render();
    });
    store.subscribe((s, info) => this.onChange(s, info));
    this.applySettings();
    this.render();
  }

  get mapEl(): HTMLElement {
    return this.root.querySelector('#map') as HTMLElement;
  }

  private onChange(s: GameState | null, info: ChangeInfo): void {
    if (info.result) {
      if (!info.result.ok && info.result.text) this.toast(info.result.text, 'bad');
      else if (info.result.ok && (info.result.text || info.result.summary?.length)) this.lastResult = { text: info.result.text, summary: info.result.summary };
    }
    for (const fx of info.fx) {
      sound.play(fx);
      if (fx === 'predator' || fx === 'alarm' || fx === 'radio' || fx === 'mati') bridge.flash(fx);
    }
    if (s && this.selected && this.selected === s.location) this.selected = null;
    this.applySettings();
    sound.setScene(s && !s.dead && !s.ending ? s : null);
    this.render();
  }

  private applySettings(): void {
    const st = store.meta.settings;
    document.body.classList.toggle('big-text', st.bigText);
    document.body.classList.toggle('reduce-motion', st.reduceMotion);
    bridge.reduceMotion = st.reduceMotion;
    sound.configure(st.sound, st.volume);
    if (st.lang !== lang() || !this.langApplied) {
      this.langApplied = true;
      applyLanguage(st.lang);
      document.documentElement.lang = st.lang;
      document.title = L('TANAH SUNYI: Tidak ada yang selamat sendirian', 'TANAH SUNYI: No one survives alone');
      const aria: [string, string, string][] = [
        ['#status', 'Status Arun', `Arun's status`],
        ['#map', 'Peta Pulau Seruni', 'Map of Seruni Island'],
        ['#log-desk', 'Catatan kejadian', 'Event log'],
        ['#tabs', 'Panel', 'Panels'],
      ];
      for (const [sel, id, en] of aria) this.root.querySelector(sel)?.setAttribute('aria-label', L(id, en));
      document.querySelector('meta[name="description"]')?.setAttribute('content', L('Game survival naratif turn-based di browser. Terdampar di Pulau Seruni, bertahan 30 hari, temukan penyintas lain, dan ungkap rahasia Fasilitas Candra.', 'A turn-based narrative survival game in your browser. Stranded on Seruni Island, survive 30 days, find the other survivors, and uncover the secret of the Candra Facility.'));
    }
  }

  /* ------------------------------------------------------------ render */

  render(): void {
    const s = store.state;
    const screen = this.root.querySelector('#screen') as HTMLElement;
    const game = this.root.querySelector('#game') as HTMLElement;
    const inGame = !!s && !s.dead && !s.ending;
    bridge.update(s, !inGame);
    if (!s) {
      const auto = savedAt(KEY_AUTO);
      screen.innerHTML = renderTitle(store.meta, auto, !!savedAt(KEY_MANUAL));
    } else if (s.dead) {
      screen.innerHTML = renderGameOver(s, !!savedAt(KEY_MANUAL));
    } else if (s.ending) {
      screen.innerHTML = renderVictory(s, store.meta);
    } else screen.innerHTML = '';
    screen.hidden = inGame;
    game.hidden = false;
    document.body.classList.toggle('on-title', !inGame);
    if (inGame) {
      this.renderGame(s!);
      // Kartu lokasi kasar, sekali, sedikit setelah pemain mulai main (lihat src/lokasi.ts).
      jadwalkanKartuLokasi();
    }
    this.renderModal();
  }

  private keepScroll(el: HTMLElement, html: string): void {
    const top = el.scrollTop;
    el.innerHTML = html;
    el.scrollTop = top;
  }

  private renderGame(s: GameState): void {
    (this.root.querySelector('#hud') as HTMLElement).innerHTML = renderHeader(s);
    (this.root.querySelector('#status') as HTMLElement).innerHTML = renderStatus(s);
    (this.root.querySelector('#tabs') as HTMLElement).innerHTML = TABS.map(
      ([id, labelId, labelEn, icon]) => `<button class="tab ${this.tab === id ? 'on' : ''} tab-${id}" data-ui="tab:${id}"><span class="tab-icon">${icon}</span><span>${L(labelId, labelEn)}</span></button>`,
    ).join('');
    const panel = this.root.querySelector('#panel') as HTMLElement;
    let html = '';
    switch (this.tab) {
      case 'aksi': {
        const res = this.lastResult;
        const resHtml = res ? `<div class="last-result">${res.text ? `<p>${esc(res.text)}</p>` : ''}${res.summary?.length ? `<div class="chips">${res.summary.map((x) => `<span class="chip ${/-|turun|rusak|hilang/.test(x) ? 'lack' : 'has'}">${esc(x)}</span>`).join('')}</div>` : ''}<button class="icon-btn sm" data-ui="clear-result" aria-label="${L('Tutup', 'Close')}">✕</button></div>` : '';
        html = resHtml + renderActions(s, this.sub);
        break;
      }
      case 'tas':
        html = renderInventory(s, this.invCat);
        break;
      case 'buat':
        html = renderCraftingTab(s, this.craftCat);
        break;
      case 'basis':
        html = renderBase(s);
        break;
      case 'orang':
        html = renderRelations(s);
        break;
      case 'tujuan':
        html = renderQuests(s);
        break;
      case 'log':
        html = renderLog(s);
        break;
    }
    this.keepScroll(panel, html);
    this.keepScroll(this.root.querySelector('#log-desk') as HTMLElement, renderLog(s, 40));
    (this.root.querySelector('#map-card') as HTMLElement).innerHTML = renderMapCard(s, this.selected);
  }

  private renderModal(): void {
    const s = store.state;
    const modal = this.root.querySelector('#modal') as HTMLElement;
    const confirm = this.root.querySelector('#confirm') as HTMLElement;
    let html = '';
    let key = '';
    if (s?.active && !s.dead && !s.ending) {
      const act = s.active;
      const k = `${act.id}:${act.result ? 'r' : 'q'}`;
      if (!this.modalKey.startsWith(`${act.id}:`)) this.lineShown = 1;
      if (act.kind === 'dialog') {
        const d = renderDialogue(s, this.lineShown);
        html = d.html;
        key = `${k}:${this.lineShown}`;
      } else {
        html = renderEvent(s);
        key = k;
      }
    } else if (this.overlay === 'menu') {
      const auto = savedAt(KEY_AUTO);
      const manual = savedAt(KEY_MANUAL);
      const sent = bacaReview();
      const review = bolehReview({ runs: store.meta.runs, adaPermainan: !!s, adaSave: !!auto || !!manual, adaReview: !!sent });
      html = renderSavePanel(
        {
          inGame: !!s && !s.dead && !s.ending,
          canManual: store.canSaveManual(),
          auto,
          manual,
          baseName: s ? LOCATIONS[s.baseCamp].name : '',
          review: review ? (sent ? 'ubah' : 'tulis') : null,
          nama: bacaNama()?.name ?? null,
        },
        store.meta.settings,
      );
      key = 'menu';
    } else if (this.overlay === 'review') {
      html = this.reviewDone ? renderReviewDone() : renderReviewForm(this.reviewDraft ?? draftDari(bacaReview()), this.reviewSending, this.reviewMsg);
      key = this.reviewDone ? 'review-ok' : 'review';
    } else if (this.overlay === 'nama') {
      html = renderKartuNama(this.namaDraft, this.namaWajib);
      key = 'nama';
    } else if (this.overlay === 'help') {
      html = renderHelp();
      key = 'help';
    } else if (this.overlay === 'warnings' && s) {
      html = `<div class="modal-card menu"><div class="sub-head"><h2>${L('Peringatan', 'Warnings')}</h2><button class="icon-btn" data-ui="close" aria-label="${L('Tutup', 'Close')}">✕</button></div>${renderAllWarnings(s)}</div>`;
      key = 'warnings';
    }
    // Kolom nama baru bisa difokus setelah modal tampil (dari layar judul modal masih tersembunyi).
    let focusNama = false;
    if (key !== this.modalKey) {
      const sameEvent = !!key && key.split(':')[0] === this.modalKey.split(':')[0];
      // Kembali dari form review ke Menu: tombol Menu muncul di bawah jari, jadi ikut dilindungi.
      const fromReview = this.modalKey.startsWith('review');
      // Sama untuk kartu nama panggilan yang kembali ke Menu.
      const fromNama = this.modalKey === 'nama';
      this.modalKey = key;
      if (key && (key !== 'menu' || fromReview || fromNama)) this.guardUntil = performance.now() + GUARD_MS;
      modal.innerHTML = html;
      if (key.startsWith('review')) (modal.firstElementChild as HTMLElement | null)?.focus({ preventScroll: true });
      else if (key === 'nama') focusNama = true;
      else if (key === 'menu' && fromReview) modal.querySelector<HTMLElement>('[data-ui="review"]')?.focus({ preventScroll: true });
      else if (key === 'menu' && fromNama) modal.querySelector<HTMLElement>('[data-ui="nama-ubah"]')?.focus({ preventScroll: true });
      if (!sameEvent) modal.firstElementChild?.classList.add('fresh');
      else {
        const lines = modal.querySelector('.lines');
        if (lines) lines.scrollTop = lines.scrollHeight;
      }
      if (!sameEvent) modal.scrollTop = 0;
    } else if (key === 'menu' || key === 'warnings') {
      modal.innerHTML = html;
    }
    modal.hidden = !html;
    if (focusNama) modal.querySelector<HTMLInputElement>('#nama-input')?.focus({ preventScroll: true });
    document.body.classList.toggle('modal-open', !!html || !!this.confirmText);
    if (this.confirmText) {
      confirm.innerHTML = `<div class="modal-card confirm-card"><h3>${L('Yakin?', 'Are you sure?')}</h3><p>${esc(this.confirmText)}</p><div class="btn-row"><button class="btn btn-accent" data-ui="confirm-yes">${L('Ya, lanjutkan', 'Yes, go ahead')}</button><button class="btn btn-ghost" data-ui="confirm-no">${L('Batal', 'Cancel')}</button></div></div>`;
      confirm.hidden = false;
    } else {
      confirm.hidden = true;
      confirm.innerHTML = '';
    }
  }

  /* ------------------------------------------------------------- input */

  private onClick(e: MouseEvent): void {
    // Skor dan kotak centang di form review tidak punya data-ui, jadi dilindungi GUARD_MS di sini.
    if (performance.now() < this.guardUntil && (e.target as HTMLElement).closest('#modal .review-form')) {
      e.preventDefault();
      return;
    }
    const el = (e.target as HTMLElement).closest('[data-cmd],[data-ui]') as HTMLElement | null;
    if (!el) {
      if ((e.target as HTMLElement).id === 'modal' && this.overlay) this.closeOverlays();
      return;
    }
    if (el.hasAttribute('disabled')) return;
    const inModal = !!el.closest('#modal');
    if (inModal && performance.now() < this.guardUntil) return;
    const confirmText = el.dataset.confirm;
    const isUi = !!el.dataset.ui && !el.dataset.cmd;
    const run = (): void => (isUi ? this.ui(el.dataset.ui!, el) : this.cmd(el));
    if (confirmText && (isUi || store.meta.settings.confirmRisky)) {
      this.confirmText = confirmText;
      this.confirmFn = run;
      this.guardUntil = performance.now() + GUARD_MS;
      this.renderModal();
      return;
    }
    run();
  }

  private onInput(e: Event): void {
    const el = e.target as HTMLInputElement;
    if (this.onReviewInput(e)) return;
    if (el.id === 'nama-input' && el.closest('#modal')) {
      this.namaDraft = el.value;
      this.root.querySelector('#nama-simpan')?.toggleAttribute('disabled', !namaSah(rapikanNamaPanggilan(el.value)));
      return;
    }
    const key = el.dataset.set as keyof typeof store.meta.settings | undefined;
    if (!key) return;
    const value = el.type === 'checkbox' ? el.checked : Number(el.value);
    store.setSettings({ [key]: value } as never);
  }

  private cmd(el: HTMLElement): void {
    const type = el.dataset.cmd!;
    const arg = el.dataset.arg ?? '';
    const n = Number(el.dataset.n ?? 1);
    let c: Command;
    switch (type) {
      case 'travel':
        c = { type: 'travel', to: arg };
        this.selected = null;
        break;
      case 'gather':
        c = { type: 'gather', item: arg };
        break;
      case 'use':
        c = { type: 'use', item: arg };
        break;
      case 'craft':
        c = { type: 'craft', recipe: arg };
        break;
      case 'store':
      case 'retrieve':
      case 'drop':
        c = { type, item: arg, n };
        break;
      case 'talk':
        c = { type: 'talk', topic: arg };
        break;
      case 'choose':
        c = { type: 'choose', choice: arg };
        break;
      case 'ration':
        c = { type: 'ration', mode: arg as 'penuh' | 'hemat' | 'tidak' };
        break;
      default:
        c = { type } as Command;
    }
    const before = store.state?.day;
    const keepSub = ['gather', 'store', 'retrieve', 'drop', 'craft', 'use'].includes(type);
    if (!keepSub && type !== 'choose' && type !== 'dismiss') this.sub = null;
    if (type !== 'choose' && type !== 'dismiss') this.lastResult = null;
    store.dispatch(c);
    if (store.state && before !== undefined && store.state.day !== before) this.toast(L(`Hari ${store.state.day}. Permainan tersimpan otomatis.`, `Day ${store.state.day}. Game saved automatically.`), 'ok');
  }

  private ui(action: string, el: HTMLElement): void {
    const [name, arg] = action.split(':');
    switch (name) {
      case 'tab':
        this.tab = arg as Tab;
        this.sub = null;
        break;
      case 'sub':
        this.sub = arg;
        this.tab = 'aksi';
        break;
      case 'back':
        this.sub = null;
        break;
      case 'inv':
        this.invCat = arg;
        break;
      case 'craft':
        this.craftCat = arg;
        break;
      case 'why':
        if (el.dataset.why) this.toast(el.dataset.why, 'bad');
        return;
      case 'clear-result':
        this.lastResult = null;
        break;
      case 'map-close':
        this.selected = null;
        break;
      case 'line-next':
        this.lineShown += 1;
        break;
      case 'menu':
        this.overlay = 'menu';
        break;
      case 'help':
        this.overlay = 'help';
        break;
      case 'warnings':
        this.overlay = 'warnings';
        break;
      case 'review':
        this.reviewDraft ??= draftDari(bacaReview());
        this.reviewDone = false;
        if (!this.reviewSending) this.reviewMsg = null;
        this.overlay = 'review';
        break;
      case 'review-cancel':
        this.closeReview();
        break;
      case 'nama-ubah':
        this.namaWajib = false;
        this.namaLalu = null;
        this.namaDraft = bacaNama()?.name ?? '';
        this.overlay = 'nama';
        break;
      case 'nama-batal':
        if (!this.namaWajib) this.overlay = 'menu';
        break;
      case 'nama-simpan':
        this.simpanNamaPanggilan();
        return;
      case 'review-send':
        void this.sendReview();
        return;
      case 'lang':
        if (isLang(arg) && arg !== store.meta.settings.lang) {
          // Teks modal ikut berganti: tombol baru muncul di bawah jari, jadi dilindungi.
          this.modalKey = '';
          this.lastResult = null;
          store.setSettings({ lang: arg });
        }
        return;
      case 'close':
        this.overlay = null;
        break;
      case 'confirm-yes': {
        const fn = this.confirmFn;
        this.confirmText = null;
        this.confirmFn = null;
        this.renderModal();
        fn?.();
        return;
      }
      case 'confirm-no':
        this.confirmText = null;
        this.confirmFn = null;
        break;
      // Setiap jalan masuk permainan meminta nama panggilan dulu, sekali per perangkat (src/nama.ts).
      case 'continue':
        this.denganNama(() => {
          const r = store.load('auto');
          if (!r.ok) this.toast(r.error, 'bad');
          this.resetView();
        });
        return;
      case 'new-game':
      case 'new-game-plus': {
        const plus = name === 'new-game-plus';
        this.denganNama(() => this.permainanBaru(plus));
        return;
      }
      case 'load-manual':
        this.denganNama(() => {
          const r = store.load('manual');
          if (!r.ok) this.toast(r.error, 'bad');
          else this.toast(L('Save manual dimuat.', 'Manual save loaded.'), 'ok');
          this.resetView();
        });
        return;
      case 'save-manual': {
        const r = store.saveManual();
        this.toast(r.text, r.ok ? 'ok' : 'bad');
        break;
      }
      case 'export':
        this.exportFile();
        return;
      case 'import':
        this.denganNama(() => {
          this.fileInput.value = '';
          this.fileInput.click();
        });
        return;
      case 'reset':
        store.reset();
        this.resetView();
        this.toast(L('Semua save dihapus.', 'All saves deleted.'), 'ok');
        return;
      case 'title':
        this.resetView();
        store.quitToTitle();
        return;
    }
    this.render();
  }

  private permainanBaru(plus: boolean): void {
    const auto = savedAt(KEY_AUTO);
    const go = (): void => {
      this.resetView();
      store.startNew(plus);
    };
    if (!store.state && auto && !auto.ended) {
      this.confirmText = L('Permainan baru akan menimpa autosave yang sedang berjalan. Lanjutkan?', 'A new game will overwrite the current autosave. Continue?');
      this.confirmFn = go;
      this.guardUntil = performance.now() + GUARD_MS;
      this.render();
      return;
    }
    go();
  }

  /* ------------------------------------------------------- nama panggilan */

  /**
   * Menjalankan `lalu` setelah perangkat ini punya nama panggilan: langsung bila sudah ada, atau
   * setelah pemain mengisinya di kartu wajib. Save dan pengaturan tidak disentuh.
   */
  private denganNama(lalu: () => void): void {
    if (bacaNama()) {
      lalu();
      return;
    }
    this.namaWajib = true;
    this.namaLalu = lalu;
    this.namaDraft = '';
    this.overlay = 'nama';
    this.render();
  }

  private simpanNamaPanggilan(): void {
    const input = this.root.querySelector<HTMLInputElement>('#modal #nama-input');
    const nama = rapikanNamaPanggilan(input?.value ?? this.namaDraft);
    if (!namaSah(nama)) return;
    simpanNama(nama);
    sinkronNama();
    const lalu = this.namaLalu;
    const wajib = this.namaWajib;
    this.namaLalu = null;
    this.namaWajib = false;
    this.namaDraft = '';
    this.overlay = wajib ? null : 'menu';
    this.render();
    lalu?.();
  }

  private resetView(): void {
    this.overlay = null;
    this.tab = 'aksi';
    this.sub = null;
    this.selected = null;
    this.lastResult = null;
    this.modalKey = '';
  }

  private closeOverlays(): void {
    if (this.confirmText) {
      this.confirmText = null;
      this.confirmFn = null;
    } else if (this.overlay === 'review') this.closeReview();
    else if (this.overlay === 'nama') {
      // Kartu wajib tidak bisa dilewati; dari Menu, Esc dan latar kembali ke Menu.
      if (!this.namaWajib) this.overlay = 'menu';
    } else if (this.overlay) this.overlay = null;
    else if (this.selected) this.selected = null;
    else if (this.sub) this.sub = null;
    this.render();
  }

  /* ------------------------------------------------------------ review */

  /** Menyalin isi form review ke draft. true bila kejadian berasal dari form review. */
  private onReviewInput(e: Event): boolean {
    if (!(e.target as HTMLElement).closest?.('#modal .review-form')) return false;
    const form = readReviewForm(this.root);
    if (form) this.reviewDraft = form.draft;
    return true;
  }

  /** Menutup form review kembali ke Menu. Draft tetap tersimpan sampai review terkirim. */
  private closeReview(): void {
    const form = readReviewForm(this.root);
    if (form) this.reviewDraft = form.draft;
    this.reviewDone = false;
    this.overlay = 'menu';
  }

  private async sendReview(): Promise<void> {
    if (this.reviewSending) return;
    const form = readReviewForm(this.root);
    if (!form) return;
    this.reviewDraft = form.draft;
    const isi = isiReview(form.draft, idPerangkat(), form.website);
    if (!isi) {
      this.reviewMsg = 'skor';
      syncReviewForm(this.root, false, this.reviewMsg);
      return;
    }
    this.reviewSending = true;
    this.reviewMsg = null;
    syncReviewForm(this.root, true, null);
    const hasil = await kirimReview(isi, navigator.onLine !== false);
    this.reviewSending = false;
    if (hasil === 'ok') {
      simpanReview(isi, new Date().toISOString());
      this.reviewDraft = null;
      if (this.overlay === 'review') this.reviewDone = true;
      else this.toast(pesanTerkirim(), 'ok');
      this.renderModal();
      return;
    }
    this.reviewMsg = hasil;
    if (this.overlay === 'review') syncReviewForm(this.root, false, hasil);
    else this.toast(pesanReview(hasil), 'bad');
  }

  private exportFile(): void {
    const text = store.exportText();
    if (!text) return;
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tanah-sunyi-hari-${store.state?.day ?? 0}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    this.toast(L('Save diekspor sebagai file JSON.', 'Save exported as a JSON file.'), 'ok');
  }

  private importFile(): void {
    const f = this.fileInput.files?.[0];
    if (!f) return;
    f.text().then((text) => {
      const r = store.importText(text);
      this.resetView();
      if (r.ok) this.toast(L(`Save dimuat: hari ${r.state.day}${atBase(r.state) ? ', di basis' : ''}.`, `Save loaded: day ${r.state.day}${atBase(r.state) ? ', at base' : ''}.`), 'ok');
      else this.toast(r.error, 'bad');
      this.render();
    });
  }

  private toast(text: string, tone: 'ok' | 'bad'): void {
    const t = this.root.querySelector('#toast') as HTMLElement;
    t.textContent = text;
    t.className = `toast show ${tone}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (t.className = 'toast'), 3200);
  }
}
