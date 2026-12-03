import './style.css';
import { sfx } from './audio/sfx';
import { RunSnapshot, TowerEngine } from './game/engine';
import { loadSave, persistSave } from './save';
import { BASIC_ATTACKS, CLASS_ORDER, CLASSES, ESSENCES, getClassLevelFromXp } from './sim/classes';
import { RARITY_COLORS, formatGearBonus, getSalvageCoins, rollGear } from './sim/gear';
import { InRunUpgrades, computeTowerStats, getMixDef, getUpgradeCost } from './sim/stats';
import { SKILL_TREES, TIER_REQUIREMENTS, MIX_TREES, getActiveTotalSpent, getSpentPoints, isTierUnlocked } from './sim/tree';
import { BasicAttackId, ClassId, GearItem, WorkshopLevels } from './sim/types';

const app = document.querySelector<HTMLDivElement>('#app')!;
const save = loadSave();
sfx.setMuted(save.muted);

app.innerHTML = `
  <div class="layout">
    <header class="topbar">
      <div class="brand">
        <span class="brand-title">JUST A MIX TOWER</span>
        <span class="class-badge" id="topClassBadge"></span>
      </div>
      <div class="top-stats">
        <span class="pill" id="topWave">Wave 1</span>
        <span class="pill" id="topCoins">🪙 0</span>
        <button class="btn" id="btnSpeed">1x</button>
        <button class="btn" id="btnAuto">Auto: OFF</button>
        <button class="btn" id="btnMute"></button>
        <button class="btn" id="btnMenu">Build / Mix</button>
      </div>
    </header>

    <main class="arena-wrap">
      <canvas id="arena"></canvas>
      <div class="overlay" id="overlay">
        <div class="modal" id="modal"></div>
      </div>
    </main>

    <footer class="bottom-bar">
      <div class="hud-row">
        <div class="hp-wrap">
          <div class="hp-fill" id="hpFill" style="width: 100%"></div>
          <div class="hp-text" id="hpText">HP 175 / 175</div>
        </div>
        <span class="pill" id="hudCash">💵 $30</span>
        <span class="pill" id="hudSig">Skill: Pure Mastery</span>
      </div>
      <div class="upgrade-grid" id="upgradeGrid"></div>
    </footer>
  </div>
`;

const canvas = document.getElementById('arena') as HTMLCanvasElement;
const overlay = document.getElementById('overlay') as HTMLDivElement;
const modal = document.getElementById('modal') as HTMLDivElement;
const topClassBadge = document.getElementById('topClassBadge') as HTMLSpanElement;
const topWave = document.getElementById('topWave') as HTMLSpanElement;
const topCoins = document.getElementById('topCoins') as HTMLSpanElement;
const btnSpeed = document.getElementById('btnSpeed') as HTMLButtonElement;
const btnAuto = document.getElementById('btnAuto') as HTMLButtonElement;
const btnMute = document.getElementById('btnMute') as HTMLButtonElement;
const btnMenu = document.getElementById('btnMenu') as HTMLButtonElement;
const hpFill = document.getElementById('hpFill') as HTMLDivElement;
const hpText = document.getElementById('hpText') as HTMLDivElement;
const hudCash = document.getElementById('hudCash') as HTMLSpanElement;
const hudSig = document.getElementById('hudSig') as HTMLSpanElement;
const upgradeGrid = document.getElementById('upgradeGrid') as HTMLDivElement;

let activeTab: 'mix' | 'tree' | 'gear' | 'workshop' = 'mix';
let lastEndedSnap: RunSnapshot | null = null;

const engine = new TowerEngine(
  canvas,
  save,
  (snap) => {
    save.coins += snap.coinsEarned;
    save.bestWave = Math.max(save.bestWave, snap.wave);
    save.totalKills += snap.kills;
    save.classXp[save.mainClass] = (save.classXp[save.mainClass] || 0) + snap.xpEarned;
    if (save.secondClass) {
      save.classXp[save.secondClass] = (save.classXp[save.secondClass] || 0) + Math.round(snap.xpEarned * 0.5);
      const mixKey = `${save.mainClass}_${save.secondClass}`;
      save.mixXp[mixKey] = (save.mixXp[mixKey] || 0) + snap.xpEarned;
    }
    if (save.thirdClass) {
      save.classXp[save.thirdClass] = (save.classXp[save.thirdClass] || 0) + Math.round(snap.xpEarned * 0.5);
    }
    persistSave(save);
    lastEndedSnap = snap;
    renderModal();
    overlay.classList.remove('hidden');
  },
  (item: GearItem) => {
    save.inventory.unshift(item);
    if (save.inventory.length > 30) save.inventory.pop();
    persistSave(save);
  }
);

window.addEventListener('resize', () => engine.resize());

const SPEEDS = [1, 2, 3, 5, 10, 20];
let speedIdx = 0;
btnSpeed.addEventListener('click', () => {
  speedIdx = (speedIdx + 1) % SPEEDS.length;
  engine.speedMult = SPEEDS[speedIdx];
  btnSpeed.textContent = `${engine.speedMult}x`;
  sfx.playClick();
});

let autoBuy = false;
btnAuto.addEventListener('click', () => {
  autoBuy = !autoBuy;
  btnAuto.textContent = autoBuy ? 'Auto: ON' : 'Auto: OFF';
  btnAuto.classList.toggle('btn-primary', autoBuy);
  sfx.playClick();
});

function refreshMuteBtn(): void {
  btnMute.textContent = save.muted ? '🔇 Muted' : '🔊 SFX';
}
refreshMuteBtn();
btnMute.addEventListener('click', () => {
  save.muted = !save.muted;
  sfx.setMuted(save.muted);
  persistSave(save);
  refreshMuteBtn();
});

btnMenu.addEventListener('click', () => {
  sfx.playClick();
  if (overlay.classList.contains('hidden')) {
    renderModal();
    overlay.classList.remove('hidden');
  } else {
    overlay.classList.add('hidden');
  }
});

interface InRunDef {
  key: keyof InRunUpgrades;
  label: string;
  baseCost: number;
  growth: number;
  fmt: (s: RunSnapshot) => string;
}

const IN_RUN_DEFS: InRunDef[] = [
  { key: 'atk', label: 'ATK', baseCost: 12, growth: 1.26, fmt: (s) => `${Math.round(s.stats.atk)}` },
  { key: 'atkSpeed', label: 'SPD', baseCost: 15, growth: 1.3, fmt: (s) => `${s.stats.atkSpeed.toFixed(2)}/s` },
  { key: 'maxHp', label: 'MAX HP', baseCost: 12, growth: 1.25, fmt: (s) => `${s.maxHp}` },
  { key: 'range', label: 'RANGE', baseCost: 14, growth: 1.28, fmt: (s) => `${Math.round(s.stats.rangePx)}` },
  { key: 'cashMult', label: 'CASH x', baseCost: 20, growth: 1.35, fmt: (s) => `×${s.stats.cashMult.toFixed(2)}` },
];

function renderUpgradeButtons(snap: RunSnapshot): void {
  if (upgradeGrid.children.length === 0) {
    for (const def of IN_RUN_DEFS) {
      const btn = document.createElement('button');
      btn.className = 'upg-btn';
      btn.dataset.key = def.key;
      btn.innerHTML = `
        <div class="upg-top"><span>${def.label}</span><span class="upg-lv">Lv 0</span></div>
        <div class="upg-val">0</div>
        <div class="upg-cost">$10</div>
      `;
      btn.addEventListener('click', () => {
        const s = engine.getSnapshot();
        const cost = getUpgradeCost(def.baseCost, s.inRun[def.key], def.growth);
        engine.tryBuyInRun(def.key, cost);
      });
      upgradeGrid.appendChild(btn);
    }
  }

  for (let i = 0; i < IN_RUN_DEFS.length; i++) {
    const def = IN_RUN_DEFS[i];
    const btn = upgradeGrid.children[i] as HTMLButtonElement;
    const lv = snap.inRun[def.key];
    const cost = getUpgradeCost(def.baseCost, lv, def.growth);
    btn.querySelector('.upg-lv')!.textContent = `Lv ${lv}`;
    btn.querySelector('.upg-val')!.textContent = def.fmt(snap);
    btn.querySelector('.upg-cost')!.textContent = `$${cost}`;
    btn.disabled = !snap.running || snap.ended || snap.cash < cost;
  }
}

function renderModal(): void {
  const preview = computeTowerStats(save, { atk: 0, atkSpeed: 0, maxHp: 0, range: 0, cashMult: 0 });
  const mix = getMixDef(save.mainClass, save.secondClass);
  const ess = save.thirdClass ? ESSENCES[save.thirdClass] : null;

  const endBanner = lastEndedSnap
    ? `<div class="mix-preview" style="border-color: var(--danger);">
         <div>
           <div style="font-weight:800; color: var(--danger);">TOWER DESTROYED — WAVE ${lastEndedSnap.wave}</div>
           <div style="font-size:13px; color: var(--muted);">Kills: ${lastEndedSnap.kills} · Earned: +${lastEndedSnap.coinsEarned} 🪙 · +${lastEndedSnap.xpEarned} Class XP</div>
         </div>
         <div style="font-size:13px; font-weight:700;">Best Wave: ${save.bestWave}</div>
       </div>`
    : '';

  const mainLv = getClassLevelFromXp(save.classXp[save.mainClass] || 0);
  const treeState = save.trees[save.mainClass] || { ranks: {} };
  const spentPts = getActiveTotalSpent(save);
  const availPts = Math.max(0, mainLv - spentPts);

  const tabsHtml = `
    <div class="modal-header">
      <div class="tabs" style="flex-wrap:wrap;">
        <button class="btn ${activeTab === 'mix' ? 'btn-primary' : ''}" id="tabMix">Class Mixer</button>
        <button class="btn ${activeTab === 'tree' ? 'btn-primary' : ''}" id="tabTree">Skill Tree (${availPts} pts)</button>
        <button class="btn ${activeTab === 'gear' ? 'btn-primary' : ''}" id="tabGear">Gear (${save.inventory.length})</button>
        <button class="btn ${activeTab === 'workshop' ? 'btn-primary' : ''}" id="tabWorkshop">Workshop (🪙 ${save.coins})</button>
      </div>
      <button class="btn btn-accent" id="btnStartRun">${engine.getSnapshot().running ? 'Restart Run' : 'Start Run'}</button>
    </div>
  `;

  if (activeTab === 'mix') {
    const mainCards = CLASS_ORDER.map((id) => {
      const c = CLASSES[id];
      const lv = getClassLevelFromXp(save.classXp[id] || 0);
      return `<button class="class-card ${save.mainClass === id ? 'active' : ''}" data-main="${id}">
        <div class="name">${c.icon} ${c.name} <span style="color:var(--accent)">Lv.${lv}</span></div>
        <div class="sub">${c.passiveSummary}</div>
      </button>`;
    }).join('');

    const curBasic = save.basicAttacks?.[save.mainClass] ?? BASIC_ATTACKS[save.mainClass][0].id;
    const basicCards = BASIC_ATTACKS[save.mainClass]
      .map(
        (b) => `<button class="class-card ${curBasic === b.id ? 'active' : ''}" data-basic="${b.id}">
          <div class="name">${b.name}</div>
          <div class="sub">${b.desc}</div>
        </button>`
      )
      .join('');

    const secondCards = [
      `<button class="class-card ${save.secondClass === null ? 'active' : ''}" data-sub="none">
        <div class="name">⭐ None (Pure Mastery)</div>
        <div class="sub">+1.5% HP/ATK per Lv · Stronger Passives</div>
      </button>`,
      ...CLASS_ORDER.map((id) => {
        const c = CLASSES[id];
        const m = getMixDef(save.mainClass, id)!;
        const mLv = getClassLevelFromXp(save.mixXp?.[`${save.mainClass}_${id}`] || 0);
        return `<button class="class-card ${save.secondClass === id ? 'active' : ''}" data-sub="${id}">
          <div class="name">${c.icon} ${m.name} <span style="color:var(--accent)">Lv.${mLv}</span></div>
          <div class="sub">Sig: ${m.signature.name} (${m.signature.cooldown}s)</div>
        </button>`;
      }),
    ].join('');

    const thirdCards = save.secondClass
      ? [
          `<button class="class-card ${save.thirdClass === null ? 'active' : ''}" data-third="none">
            <div class="name">None</div>
            <div class="sub">2-Class Awakened</div>
          </button>`,
          ...CLASS_ORDER.map((id) => {
            const e = ESSENCES[id];
            const tLv = getClassLevelFromXp(save.classXp[id] || 0);
            return `<button class="class-card ${save.thirdClass === id ? 'active' : ''}" data-third="${id}">
              <div class="name">${CLASSES[id].icon} ${e.prefix} <span style="color:var(--accent)">Lv.${tLv}</span></div>
              <div class="sub">${e.echo.desc}</div>
            </button>`;
          }),
        ].join('')
      : `<div style="font-size:12px; color:var(--muted);">Select a Second Class first to unlock Third-Class Essence (64 mixes).</div>`;

    modal.innerHTML = `
      ${tabsHtml}
      ${endBanner}
      <div class="mix-preview">
        <div>
          <div style="font-size:12px; color:var(--muted);">ACTIVE BUILD</div>
          <div style="font-size:18px; font-weight:800; color:var(--accent);">${preview.titleName} <span style="font-size:13px; color:var(--text);">Lv.${save.secondClass ? preview.mixLevel : preview.mainLevel}</span></div>
          <div style="font-size:12px; color:var(--muted); margin-top:2px;">
            ${mix ? `Signature: ${mix.signature.name} — ${mix.signature.desc}` : 'Pure Single-Class Mastery Active'}
            ${ess ? ` · ${ess.echo.desc}` : ''}
          </div>
        </div>
        <div style="font-size:12px; text-align:right; color:var(--primary); font-weight:700;">
          HP ${preview.maxHp} · ATK ${Math.round(preview.atk)}<br/>
          SPD ${preview.atkSpeed.toFixed(2)}/s · RNG ${Math.round(preview.rangePx)}
        </div>
      </div>

      <div>
        <div class="section-label">1. Main Class (Attack Shape & Rules)</div>
        <div class="class-grid">${mainCards}</div>
      </div>
      <div>
        <div class="section-label">1b. Basic Attack Style (Free Swap)</div>
        <div class="class-grid">${basicCards}</div>
      </div>
      <div>
        <div class="section-label">2. Second Class (16 Awakened Mixes or Pure Mastery)</div>
        <div class="class-grid">${secondCards}</div>
      </div>
      <div>
        <div class="section-label">3. Third Class Essence (64 Ascended Mixes)</div>
        <div class="class-grid">${thirdCards}</div>
      </div>
    `;

    modal.querySelectorAll<HTMLButtonElement>('[data-main]').forEach((b) =>
      b.addEventListener('click', () => {
        save.mainClass = b.dataset.main as ClassId;
        persistSave(save);
        engine.setSave(save);
        sfx.playClick();
        renderModal();
      })
    );

    modal.querySelectorAll<HTMLButtonElement>('[data-basic]').forEach((b) =>
      b.addEventListener('click', () => {
        save.basicAttacks[save.mainClass] = b.dataset.basic as BasicAttackId;
        persistSave(save);
        engine.setSave(save);
        sfx.playClick();
        renderModal();
      })
    );

    modal.querySelectorAll<HTMLButtonElement>('[data-sub]').forEach((b) =>
      b.addEventListener('click', () => {
        const val = b.dataset.sub!;
        save.secondClass = val === 'none' ? null : (val as ClassId);
        if (!save.secondClass) save.thirdClass = null;
        persistSave(save);
        engine.setSave(save);
        sfx.playClick();
        renderModal();
      })
    );

    modal.querySelectorAll<HTMLButtonElement>('[data-third]').forEach((b) =>
      b.addEventListener('click', () => {
        const val = b.dataset.third!;
        save.thirdClass = val === 'none' ? null : (val as ClassId);
        persistSave(save);
        engine.setSave(save);
        sfx.playClick();
        renderModal();
      })
    );
  } else if (activeTab === 'tree') {
    const mainDef = CLASSES[save.mainClass];
    const nodes = SKILL_TREES[save.mainClass];
    const tiers: (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];

    const tierBlocks = tiers
      .map((tier) => {
        const req = TIER_REQUIREMENTS[tier];
        const unlocked = isTierUnlocked(treeState, tier);
        const tierNodes = nodes.filter((n) => n.tier === tier);
        const cards = tierNodes
          .map((n) => {
            const rank = treeState.ranks[n.id] || 0;
            const maxed = rank >= n.maxRank;
            const canBuy = unlocked && !maxed && availPts > 0;
            return `<button class="class-card ${rank > 0 ? 'active' : ''}" data-node="${n.id}" ${canBuy ? '' : 'disabled'} style="opacity:${unlocked ? 1 : 0.45};">
              <div class="name">${n.name} <span style="color:var(--accent)">${rank}/${n.maxRank}</span></div>
              <div class="sub">${n.desc}</div>
            </button>`;
          })
          .join('');
        return `<div>
          <div class="section-label">Tier ${tier} ${unlocked ? '(Unlocked)' : `(Requires ${req} pts spent)`}</div>
          <div class="class-grid">${cards}</div>
        </div>`;
      })
      .join('');

    let mixBlock = '';
    if (save.secondClass) {
      const mixKey = `${save.mainClass}_${save.secondClass}`;
      const mNodes = MIX_TREES[mixKey] || [];
      const mRanks = save.mixTrees?.[mixKey] || {};
      const mCards = mNodes
        .map((mn) => {
          const rank = mRanks[mn.id] || 0;
          const unlocked = mn.tier === 1 || spentPts >= 3;
          const canBuy = unlocked && rank < mn.maxRank && availPts > 0;
          return `<button class="class-card ${rank > 0 ? 'active' : ''}" data-mnode="${mn.id}" ${canBuy ? '' : 'disabled'} style="opacity:${unlocked ? 1 : 0.45}; border-color:${rank > 0 ? 'var(--accent)' : 'var(--primary)'};">
            <div class="name">${mn.name} <span style="color:var(--accent)">${rank}/${mn.maxRank}</span></div>
            <div class="sub">${mn.desc}</div>
          </button>`;
        })
        .join('');
      mixBlock = `<div>
        <div class="section-label">Mix Layer — ${mix?.name ?? ''} Unique Skills (Tier 3 requires 3+ pts spent)</div>
        <div class="class-grid">${mCards}</div>
      </div>`;
    }

    let thirdBlock = '';
    if (save.thirdClass) {
      const tNodes = SKILL_TREES[save.thirdClass].filter((n) => n.tier <= 2);
      const tRanks = save.thirdTrees?.[save.thirdClass] || {};
      const tCards = tNodes
        .map((tn) => {
          const rank = tRanks[tn.id] || 0;
          const canBuy = rank < tn.maxRank && availPts > 0;
          return `<button class="class-card ${rank > 0 ? 'active' : ''}" data-tnode="${tn.id}" ${canBuy ? '' : 'disabled'}>
            <div class="name">${tn.name} <span style="color:var(--accent)">${rank}/${tn.maxRank}</span></div>
            <div class="sub">${tn.desc}</div>
          </button>`;
        })
        .join('');
      thirdBlock = `<div>
        <div class="section-label">Third-Class Layer — ${ess?.prefix ?? ''} (Tiers 1–2)</div>
        <div class="class-grid">${tCards}</div>
      </div>`;
    }

    modal.innerHTML = `
      ${tabsHtml}
      ${endBanner}
      <div class="mix-preview">
        <div>
          <div style="font-size:12px; color:var(--muted);">CLASS SKILL TREE (POINTS = MAIN CLASS LEVEL)</div>
          <div style="font-size:17px; font-weight:800; color:${mainDef.color};">${mainDef.icon} ${preview.titleName} Lv.${mainLv} · Available: ${availPts} pts</div>
        </div>
        <button class="btn" id="btnRespecTree">Free Respec (${spentPts} pts)</button>
      </div>
      ${mixBlock}
      ${thirdBlock}
      ${tierBlocks}
    `;

    modal.querySelectorAll<HTMLButtonElement>('[data-mnode]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!save.secondClass) return;
        const mixKey = `${save.mainClass}_${save.secondClass}`;
        const mn = (MIX_TREES[mixKey] || []).find((x) => x.id === b.dataset.mnode);
        if (!mn) return;
        const mRanks = save.mixTrees[mixKey] || {};
        const cur = mRanks[mn.id] || 0;
        if (cur >= mn.maxRank || availPts <= 0) return;
        mRanks[mn.id] = cur + 1;
        save.mixTrees[mixKey] = mRanks;
        persistSave(save);
        engine.setSave(save);
        sfx.playClick();
        renderModal();
      })
    );

    modal.querySelectorAll<HTMLButtonElement>('[data-tnode]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!save.thirdClass) return;
        const tn = SKILL_TREES[save.thirdClass].find((x) => x.id === b.dataset.tnode);
        if (!tn) return;
        const tRanks = save.thirdTrees[save.thirdClass] || {};
        const cur = tRanks[tn.id] || 0;
        if (cur >= tn.maxRank || availPts <= 0) return;
        tRanks[tn.id] = cur + 1;
        save.thirdTrees[save.thirdClass] = tRanks;
        persistSave(save);
        engine.setSave(save);
        sfx.playClick();
        renderModal();
      })
    );

    modal.querySelectorAll<HTMLButtonElement>('[data-node]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.node!;
        const node = nodes.find((n) => n.id === id);
        if (!node) return;
        const cur = treeState.ranks[id] || 0;
        if (cur >= node.maxRank || availPts <= 0 || !isTierUnlocked(treeState, node.tier)) return;
        treeState.ranks[id] = cur + 1;
        save.trees[save.mainClass] = treeState;
        persistSave(save);
        engine.setSave(save);
        sfx.playClick();
        renderModal();
      })
    );

    document.getElementById('btnRespecTree')?.addEventListener('click', () => {
      save.trees[save.mainClass] = { ranks: {} };
      if (save.secondClass) save.mixTrees[`${save.mainClass}_${save.secondClass}`] = {};
      if (save.thirdClass) save.thirdTrees[save.thirdClass] = {};
      persistSave(save);
      engine.setSave(save);
      sfx.playClick();
      renderModal();
    });
  } else if (activeTab === 'gear') {
    const eqW = save.equipped.weapon ? save.inventory.find((g) => g.id === save.equipped.weapon) : null;
    const eqR = save.equipped.relic ? save.inventory.find((g) => g.id === save.equipped.relic) : null;

    const forgeCost = 25;
    const invHtml =
      save.inventory.length === 0
        ? `<div style="font-size:12px; color:var(--muted);">No gear yet. Defeat a Boss (every 5 waves) or Forge gear with Coins!</div>`
        : save.inventory
            .map((item) => {
              const isEq = save.equipped[item.slot] === item.id;
              const col = RARITY_COLORS[item.rarity];
              return `<div class="class-card ${isEq ? 'active' : ''}" style="display:flex; flex-direction:column; justify-content:space-between; gap:6px; border-color:${isEq ? 'var(--accent)' : col};">
                <div>
                  <div class="name" style="color:${col};">${item.name}</div>
                  <div class="sub">${item.slot.toUpperCase()} · ${item.rarity.toUpperCase()} Lv.${item.level}</div>
                  <div class="sub" style="color:var(--text); margin-top:4px;">${formatGearBonus(item)}</div>
                </div>
                <div style="display:flex; gap:6px;">
                  <button class="btn btn-primary" data-eq="${item.id}" style="flex:1;">${isEq ? 'Equipped' : 'Equip'}</button>
                  <button class="btn" data-salv="${item.id}">+${getSalvageCoins(item)} 🪙</button>
                </div>
              </div>`;
            })
            .join('');

    modal.innerHTML = `
      ${tabsHtml}
      ${endBanner}
      <div class="mix-preview">
        <div>
          <div style="font-size:12px; color:var(--muted);">EQUIPPED LOADOUT</div>
          <div style="font-size:13px; margin-top:4px;">
            <strong>Weapon:</strong> ${eqW ? `<span style="color:${RARITY_COLORS[eqW.rarity]}">${eqW.name}</span> (${formatGearBonus(eqW)})` : 'None'}<br/>
            <strong>Relic:</strong> ${eqR ? `<span style="color:${RARITY_COLORS[eqR.rarity]}">${eqR.name}</span> (${formatGearBonus(eqR)})` : 'None'}
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn btn-accent" id="btnForgeW" ${save.coins < forgeCost ? 'disabled' : ''}>Forge Weapon (🪙 ${forgeCost})</button>
          <button class="btn btn-accent" id="btnForgeR" ${save.coins < forgeCost ? 'disabled' : ''}>Forge Relic (🪙 ${forgeCost})</button>
          <button class="btn" id="btnSalvageAll">Salvage Extras</button>
        </div>
      </div>
      <div class="section-label">Inventory (Bosses every 5 waves drop Gear)</div>
      <div class="class-grid">${invHtml}</div>
    `;

    document.getElementById('btnForgeW')?.addEventListener('click', () => {
      if (save.coins < forgeCost) return;
      save.coins -= forgeCost;
      save.inventory.unshift(rollGear(save.bestWave, 'weapon'));
      persistSave(save);
      sfx.playClick();
      renderModal();
    });

    document.getElementById('btnForgeR')?.addEventListener('click', () => {
      if (save.coins < forgeCost) return;
      save.coins -= forgeCost;
      save.inventory.unshift(rollGear(save.bestWave, 'relic'));
      persistSave(save);
      sfx.playClick();
      renderModal();
    });

    document.getElementById('btnSalvageAll')?.addEventListener('click', () => {
      const kept: GearItem[] = [];
      let gained = 0;
      for (const item of save.inventory) {
        if (save.equipped.weapon === item.id || save.equipped.relic === item.id) {
          kept.push(item);
        } else {
          gained += getSalvageCoins(item);
        }
      }
      save.inventory = kept;
      save.coins += gained;
      persistSave(save);
      sfx.playClick();
      renderModal();
    });

    modal.querySelectorAll<HTMLButtonElement>('[data-eq]').forEach((b) =>
      b.addEventListener('click', () => {
        const item = save.inventory.find((g) => g.id === b.dataset.eq);
        if (!item) return;
        save.equipped[item.slot] = save.equipped[item.slot] === item.id ? null : item.id;
        persistSave(save);
        engine.setSave(save);
        sfx.playClick();
        renderModal();
      })
    );

    modal.querySelectorAll<HTMLButtonElement>('[data-salv]').forEach((b) =>
      b.addEventListener('click', () => {
        const idx = save.inventory.findIndex((g) => g.id === b.dataset.salv);
        if (idx < 0) return;
        const item = save.inventory[idx];
        if (save.equipped[item.slot] === item.id) save.equipped[item.slot] = null;
        save.coins += getSalvageCoins(item);
        save.inventory.splice(idx, 1);
        persistSave(save);
        engine.setSave(save);
        sfx.playClick();
        renderModal();
      })
    );
  } else {
    const wsItems: { key: keyof WorkshopLevels; label: string; desc: string; base: number }[] = [
      { key: 'atk', label: 'Base ATK', desc: '+8% ATK per level', base: 10 },
      { key: 'atkSpeed', label: 'Base Attack Speed', desc: '+6% Speed per level', base: 12 },
      { key: 'maxHp', label: 'Base Max HP', desc: '+10% HP per level', base: 10 },
      { key: 'range', label: 'Base Range', desc: '+10 Range per level', base: 14 },
      { key: 'cashMult', label: 'Cash Bonus', desc: '+12% In-Run Cash', base: 16 },
      { key: 'coinMult', label: 'Coin Bonus', desc: '+15% Workshop Coins', base: 20 },
    ];

    const cards = wsItems
      .map((item) => {
        const lv = save.workshop[item.key];
        const cost = getUpgradeCost(item.base, lv, 1.32);
        const can = save.coins >= cost;
        return `<div class="class-card" style="display:flex; flex-direction:column; justify-content:space-between; gap:8px;">
          <div>
            <div class="name">${item.label} <span style="color:var(--primary)">Lv.${lv}</span></div>
            <div class="sub">${item.desc}</div>
          </div>
          <button class="btn btn-accent" data-ws="${item.key}" data-cost="${cost}" ${can ? '' : 'disabled'}>Upgrade (🪙 ${cost})</button>
        </div>`;
      })
      .join('');

    modal.innerHTML = `
      ${tabsHtml}
      ${endBanner}
      <div class="section-label">Permanent Workshop Upgrades (Persists Across Runs)</div>
      <div class="class-grid">${cards}</div>
    `;

    modal.querySelectorAll<HTMLButtonElement>('[data-ws]').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.ws as keyof WorkshopLevels;
        const cost = Number(b.dataset.cost);
        if (save.coins >= cost) {
          save.coins -= cost;
          save.workshop[k]++;
          persistSave(save);
          engine.setSave(save);
          sfx.playClick();
          renderModal();
        }
      })
    );
  }

  document.getElementById('tabMix')?.addEventListener('click', () => {
    activeTab = 'mix';
    sfx.playClick();
    renderModal();
  });
  document.getElementById('tabTree')?.addEventListener('click', () => {
    activeTab = 'tree';
    sfx.playClick();
    renderModal();
  });
  document.getElementById('tabGear')?.addEventListener('click', () => {
    activeTab = 'gear';
    sfx.playClick();
    renderModal();
  });
  document.getElementById('tabWorkshop')?.addEventListener('click', () => {
    activeTab = 'workshop';
    sfx.playClick();
    renderModal();
  });
  document.getElementById('btnStartRun')?.addEventListener('click', () => {
    sfx.playClick();
    lastEndedSnap = null;
    overlay.classList.add('hidden');
    engine.startRun();
  });
}

renderModal();

let lastTime = performance.now();
function loop(now: number): void {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  engine.tick(dt);
  let snap = engine.getSnapshot();

  if (autoBuy && snap.running && !snap.ended) {
    for (let k = 0; k < 5; k++) {
      let cheapest: { def: InRunDef; cost: number } | null = null;
      for (const def of IN_RUN_DEFS) {
        const cost = getUpgradeCost(def.baseCost, snap.inRun[def.key], def.growth);
        if (snap.cash >= cost && (!cheapest || cost < cheapest.cost)) {
          cheapest = { def, cost };
        }
      }
      if (!cheapest) break;
      engine.tryBuyInRun(cheapest.def.key, cheapest.cost);
      snap = engine.getSnapshot();
    }
  }

  topClassBadge.textContent = `${snap.stats.titleName} Lv.${save.secondClass ? snap.stats.mixLevel : snap.stats.mainLevel}`;
  topWave.textContent = `Wave ${snap.wave} (${snap.waveKills}/${snap.waveTarget})`;
  topCoins.textContent = `🪙 ${save.coins}`;

  const hpPct = snap.maxHp > 0 ? Math.max(0, Math.min(100, (snap.hp / snap.maxHp) * 100)) : 0;
  hpFill.style.width = `${hpPct}%`;
  hpText.textContent = `HP ${snap.hp} / ${snap.maxHp}${snap.shield > 0 ? ` (+${snap.shield} Shield)` : ''}`;
  hudCash.textContent = `💵 $${snap.cash}`;
  hudSig.textContent =
    snap.sigMaxCooldown > 0
      ? `${snap.sigName}: ${snap.sigCooldown > 0 ? snap.sigCooldown.toFixed(1) + 's' : 'READY'}`
      : 'Pure Mastery';

  renderUpgradeButtons(snap);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
