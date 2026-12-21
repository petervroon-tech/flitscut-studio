/* VroonCut Pro — browser (media, titels, generators, effecten, overgangen) + bibliotheekzijbalk */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};
  const el = VC.el, S = VC.state;

  const TITLES = { media: 'Media', titles: 'Titels', gens: 'Generators', effects: 'Effecten', trans: 'Overgangen' };

  VC.Browser = {
    cards: new Map(),

    init() {
      VC.bus.on('tab', () => this.render());
      VC.bus.on('asset', (a) => this.updateAsset(a));
      VC.bus.on('assets', () => { this.render(); this.renderSide(); });
      VC.bus.on('selection', () => this.markSel());
      VC.bus.on('project', () => this.renderSide(true));
      VC.$('#browserSearch').addEventListener('input', (e) => { S.search = e.target.value.toLowerCase(); this.render(); });
      VC.$('#btnImport').addEventListener('click', () => VC.cmd.import());
      this.renderSide();
      this.render();
    },

    renderSide(soft) {
      const host = VC.$('#sideList');
      const P = VC.project;
      const n = Object.keys(P.assets).length;
      host.innerHTML = '';
      const row = (txt, cls, on) => { const r = el('div', { class: 'side-item ' + (cls || ''), text: txt }); if (on) r.addEventListener('click', on); return r; };
      host.append(
        el('div', { class: 'side-h', text: 'Bibliotheek' }),
        row('🎞  @Vroonphoto Library', ''),
        row('📁  Event ' + new Date().toISOString().slice(0, 10), 'sub'),
        row('🎬  Media (' + n + ')', 'sub2' + (S.tab === 'media' ? ' on' : ''), () => VC.Panels.setTab('media')),
        row('🧩  ' + P.name, 'sub2', () => VC.cmd.projectProps()),
        el('div', { class: 'side-h', text: 'Content' }),
        row('🔤  Titels', 'sub' + (S.tab === 'titles' ? ' on' : ''), () => VC.Panels.setTab('titles')),
        row('🟦  Generators', 'sub' + (S.tab === 'gens' ? ' on' : ''), () => VC.Panels.setTab('gens')),
        row('✨  Effecten', 'sub' + (S.tab === 'effects' ? ' on' : ''), () => VC.Panels.setTab('effects')),
        row('⇄  Overgangen', 'sub' + (S.tab === 'trans' ? ' on' : ''), () => VC.Panels.setTab('trans'))
      );
    },

    fmtDur(a) { return a.kind === 'image' ? 'Foto' : VC.fmtDur(a.duration || 0); },

    _cardThumb(a, card) {
      const th = VC.$('.th', card);
      const old = th.querySelector('img, .ph');
      if (old) old.remove();
      if (a.thumbs && a.thumbs.length && a.thumbs[0]) th.prepend(el('img', { src: a.thumbs[Math.floor(a.thumbs.length / 2)] || a.thumbs[0], draggable: 'false' }));
      else th.prepend(el('span', { class: 'ph', text: a.kind === 'audio' ? '♪' : '▶︎' }));
    },

    makeCard(a) {
      const P = VC.project;
      const card = el('div', { class: 'asset-card' + (S.selAsset === a.id ? ' sel' : ''), 'data-id': a.id });
      const th = el('div', { class: 'th' });
      const skim = el('div', { class: 'skimline' });
      const rng = el('div', { class: 'rng' }, el('i'));
      const badge = el('div', { class: 'badge', text: a.kind === 'audio' ? '♪' : (a.kind === 'image' ? '▣' : '▶︎') });
      th.append(skim, rng, badge);
      card.append(th,
        el('div', { class: 'nm', text: a.name }),
        el('div', { class: 'du', text: this.fmtDur(a) + (a.width ? '  ·  ' + a.width + '×' + a.height : '') }));
      this._cardThumb(a, card);
      this.updateRange(a, card);

      th.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' || !a.thumbs || a.thumbs.length < 2 || S.dragging) return;
        const r = th.getBoundingClientRect();
        const f = VC.clamp((e.clientX - r.left) / r.width, 0, 0.999);
        const img = th.querySelector('img');
        if (img) img.src = a.thumbs[Math.floor(f * a.thumbs.length)] || img.src;
        skim.style.display = 'block'; skim.style.left = f * 100 + '%';
      });
      th.addEventListener('pointerleave', () => { skim.style.display = 'none'; this._cardThumb(a, card); });
      card.addEventListener('pointerdown', (e) => VC.dnd.start(e, { type: 'asset', id: a.id }, a.name, () => VC.cmd.selectAsset(a.id)));
      card.addEventListener('dblclick', () => { VC.cmd.selectAsset(a.id); VC.cmd.append(); });
      this.cards.set(a.id, card);
      return card;
    },

    updateRange(a, card) {
      const i = VC.$('.rng i', card);
      if (!i) return;
      const d = a.duration || 1;
      if (a.markIn != null || a.markOut != null) {
        const s = (a.markIn || 0) / d, e = (a.markOut != null ? a.markOut : d) / d;
        i.style.left = s * 100 + '%'; i.style.width = Math.max(1, (e - s) * 100) + '%'; i.parentNode.style.display = 'block';
      } else i.parentNode.style.display = 'none';
    },

    updateAsset(a) {
      const card = this.cards.get(a.id);
      if (!card) { if (S.tab === 'media') this.render(); return; }
      this._cardThumb(a, card);
      this.updateRange(a, card);
      const du = VC.$('.du', card);
      if (du) du.textContent = this.fmtDur(a) + (a.width ? '  ·  ' + a.width + '×' + a.height : '');
    },

    markSel() {
      this.cards.forEach((card, id) => card.classList.toggle('sel', S.selAsset === id && S.focus === 'browser'));
    },

    item(icon, name, onClick, payload, swatch) {
      const it = el('div', { class: 'fx-item', title: name },
        swatch ? el('div', { class: 'sw', style: { background: swatch } }) : el('span', { class: 'ic', text: icon }),
        el('div', { class: 'nm', text: name }));
      it.addEventListener('pointerdown', (e) => VC.dnd.start(e, payload, name, onClick));
      return it;
    },

    render() {
      const body = VC.$('#browserBody');
      const P = VC.project;
      this.cards.clear();
      body.innerHTML = '';
      VC.$('#browserTitle').textContent = TITLES[S.tab] || 'Media';
      VC.$('#browserSearch').style.display = S.tab === 'media' ? '' : 'none';
      VC.$$('#panelTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));

      if (S.tab === 'media') {
        const list = Object.values(P.assets).filter((a) => !S.search || a.name.toLowerCase().includes(S.search));
        if (!list.length) {
          body.append(el('div', { class: 'empty-note' },
            el('div', { html: '<b>Geen media</b><br>Tik op <b>Importeer</b> of sleep video, foto\'s en audio hierheen.' }),
            el('div', { style: { marginTop: '14px' } }, el('button', { class: 'btn primary', text: '⤓  Importeer media', onclick: () => VC.cmd.import() }))));
          return;
        }
        const grid = el('div', { class: 'card-grid' });
        list.forEach((a) => grid.append(this.makeCard(a)));
        body.append(el('div', { class: 'hint', text: 'Skim over een clip om te bekijken · dubbelklik om toe te voegen · I / O = bereik · sleep naar de tijdlijn' }), grid);
      } else if (S.tab === 'titles') {
        body.append(el('div', { class: 'hint', text: 'Klik om een titel op de afspeelkop te plaatsen, of sleep naar de tijdlijn.' }));
        const g = el('div', { class: 'item-grid' });
        VC.TITLE_PRESETS.forEach((p) => g.append(this.item('T', p.name, () => VC.cmd.addTitle(p), { type: 'title', preset: p })));
        body.append(g);
      } else if (S.tab === 'gens') {
        body.append(el('div', { class: 'hint', text: 'Achtergronden en patronen. Klik om toe te voegen.' }));
        const g = el('div', { class: 'item-grid' });
        VC.GENERATOR_PRESETS.forEach((p) => {
          const sw = p.type === 'gradient' ? `linear-gradient(135deg,${p.c1},${p.c2})` : (p.type === 'bars' ? 'linear-gradient(90deg,#c0c0c0,#c0c000,#00c0c0,#00c000,#c000c0,#c00000,#0000c0)' : p.c1);
          g.append(this.item('', p.name, () => VC.cmd.addGenerator(p), { type: 'generator', preset: p }, sw));
        });
        body.append(g);
      } else if (S.tab === 'effects') {
        body.append(el('div', { class: 'sec-h', text: 'Looks (kleurstijlen)' }));
        const gl = el('div', { class: 'item-grid' });
        VC.LOOKS.forEach((lk, i) => gl.append(this.item('🎨', lk.name, () => VC.cmd.applyLook(i), { type: 'look', index: i })));
        body.append(gl, el('div', { class: 'sec-h', text: 'Video-effecten' }));
        const ge = el('div', { class: 'item-grid' });
        VC.EFFECTS.forEach((fx) => ge.append(this.item(fx.icon, fx.name, () => VC.cmd.applyEffect(fx.type), { type: 'effect', fx: fx.type })));
        body.append(ge, el('div', { class: 'hint', style: { marginTop: '10px' }, text: 'Klik om toe te passen op de geselecteerde clip(s), of sleep op een clip.' }));
      } else if (S.tab === 'trans') {
        body.append(el('div', { class: 'hint', text: 'Sleep een overgang tussen twee clips, of selecteer een clip en klik (⌘T = Cross Dissolve).' }));
        const g = el('div', { class: 'item-grid' });
        VC.TRANSITIONS.forEach((t) => g.append(this.item(t.icon, t.name, () => VC.cmd.applyTransition(t.type), { type: 'transition', tr: t.type })));
        body.append(g);
      }
    }
  };
})();
