import { world, system } from "@minecraft/server";

const cd = {
  blaze: new Map(),
  shield: new Map(),
  dragon: new Map(),
  pearl: new Map(),
  shell: new Map(),
  vortex: new Map(),
  blind: new Map(),
  world: new Map(),
  repulse: new Map(),
  reflect: new Map(),
  lightning: new Map()
};

const dragonClouds = [];
const soulAuras = [];
const timeStops = [];
const vortexProjectiles = [];

const TICKS = () => system.currentTick;

function itemInMainhand(player) {
  try { return player.getComponent("minecraft:equippable")?.getEquipment("Mainhand"); } catch { return undefined; }
}
function holding(player, id) {
  const item = itemInMainhand(player);
  return !!item && item.typeId === id;
}
function hasInInventory(player, id) {
  try {
    const inv = player.getComponent("minecraft:inventory")?.container;
    if (!inv) return false;
    for (let i = 0; i < inv.size; i++) {
      const item = inv.getItem(i);
      if (item?.typeId === id) return true;
    }
  } catch {}
  return false;
}
function sneaking(player) {
  try { return !!player.isSneaking; } catch { return false; }
}
function dir(player) {
  try {
    const v = player.getViewDirection();
    const len = Math.sqrt(v.x*v.x + v.y*v.y + v.z*v.z) || 1;
    return { x: v.x/len, y: v.y/len, z: v.z/len };
  } catch {
    return { x: 0, y: 0, z: 1 };
  }
}
function add(a,b){ return {x:a.x+b.x,y:a.y+b.y,z:a.z+b.z}; }
function mul(v,n){ return {x:v.x*n,y:v.y*n,z:v.z*n}; }
function dist(a,b){ const dx=a.x-b.x,dy=a.y-b.y,dz=a.z-b.z; return Math.sqrt(dx*dx+dy*dy+dz*dz); }

function hasFullHunterArmor(player) {
  try {
    const eq = player.getComponent("minecraft:equippable");
    if (!eq) return false;
    const head = eq.getEquipment("Head");
    const chest = eq.getEquipment("Chest");
    const legs = eq.getEquipment("Legs");
    const feet = eq.getEquipment("Feet");
    return head?.typeId === "reliquias:casco_cacador" &&
           chest?.typeId === "reliquias:peitoral_cacador" &&
           legs?.typeId === "reliquias:perneiras_cacador" &&
           feet?.typeId === "reliquias:botas_cacador";
  } catch { return false; }
}

function particleLine(dimension, origin, direction, max, particle, step=0.5, yOff=1) {
  for (let s = 1; s <= max; s += step) {
    const p = add(origin, mul(direction, s));
    try { dimension.spawnParticle(particle, { x:p.x, y:p.y+yOff, z:p.z }); } catch {}
  }
}

function entitiesNearLine(player, range, radius, callback) {
  const dimension = player.dimension;
  const origin = player.location;
  const direction = dir(player);
  const entities = dimension.getEntities({ location: origin, maxDistance: range + 2, excludeTypes: ["minecraft:item", "minecraft:xp_orb"] });
  for (const e of entities) {
    if (e.id === player.id) continue;
    const ep = e.location;
    let hit = false;
    for (let s = 2.5; s <= range; s += 0.35) {
      const p = add(origin, mul(direction, s));
      if (dist({ x:p.x, y:p.y+1, z:p.z }, ep) <= radius) { hit = true; break; }
    }
    if (hit) callback(e, direction);
  }
}

function useBlaze(player) {
  const d = player.dimension;
  const o = player.location;
  const v = dir(player);
  try { player.runCommand(`playsound mob.blaze.shoot @a ${o.x} ${o.y} ${o.z} 0.35 1.25`); } catch {}
  particleLine(d, o, v, 8, "minecraft:basic_flame_particle", 0.22, 1);
  particleLine(d, o, v, 8, "minecraft:lava_particle", 0.6, 1);
  entitiesNearLine(player, 8, 1.3, (e) => {
    try { e.applyDamage(4); } catch {}
    try { e.setOnFire(4, true); } catch {}
  });
  for (let s = 4; s <= 8; s += 1) {
    const p = add(o, mul(v, s));
    const x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z);
    try { d.runCommand(`setblock ${x} ${y} ${z} fire [] keep`); } catch {}
    try { d.runCommand(`setblock ${x} ${y-1} ${z} fire [] keep`); } catch {}
  }
  // Custo: usuário pega fogo 5s
  try { player.setOnFire(5, true); } catch {}
}

function useWardenStaff(player) {
  const d = player.dimension;
  const o = player.location;
  const v = dir(player);
  try { player.runCommand(`playsound mob.warden.sonic_boom @a ${o.x} ${o.y} ${o.z} 1 1`); } catch {}
  particleLine(d, o, v, 8, "minecraft:sonic_explosion", 0.45, 1.1);
  particleLine(d, o, v, 8, "minecraft:endrod", 0.7, 1.0);
  entitiesNearLine(player, 8, 1.6, (e, dv) => {
    try { e.applyDamage(12); } catch {}
    try { e.applyKnockback(dv.x, dv.z, 1.4, 0.3); } catch {}
  });
  // Custo: náusea 6s + lentidão 6s
  try { player.addEffect("nausea", 120, { amplifier: 0, showParticles: true }); } catch {}
  try { player.addEffect("slowness", 120, { amplifier: 0, showParticles: true }); } catch {}
}

function useDragon(player) {
  const o = player.location;
  const v = dir(player);
  const side = { x: -v.z, y: 0, z: v.x };
  for (let s = 2; s <= 8; s += 2) {
    const c = add(o, mul(v, s));
    for (const off of [-1.75, 0, 1.75]) {
      const p = add(c, mul(side, off));
      dragonClouds.push({ ownerId: player.id, dimensionId: player.dimension.id, x: p.x, y: p.y, z: p.z, until: TICKS() + 100, next: TICKS() });
    }
  }
  try { player.runCommand(`playsound random.potion.brewed @a ${o.x} ${o.y} ${o.z} 0.9 0.7`); } catch {}
  try { player.runCommand(`playsound mob.enderdragon.growl @a ${o.x} ${o.y} ${o.z} 0.25 1.4`); } catch {}
  // Custo: lentidão 8s
  try { player.addEffect("slowness", 160, { amplifier: 0, showParticles: true }); } catch {}
}

function tickDragonClouds() {
  for (let i = dragonClouds.length - 1; i >= 0; i--) {
    const c = dragonClouds[i];
    if (TICKS() >= c.until) { dragonClouds.splice(i, 1); continue; }
    const d = world.getDimension(c.dimensionId);
    try { d.spawnParticle("minecraft:dragon_breath_fire", { x:c.x, y:c.y+0.15, z:c.z }); } catch {}
    try { d.spawnParticle("minecraft:dragon_breath_trail", { x:c.x, y:c.y+0.2, z:c.z }); } catch {}
    if (TICKS() < c.next) continue;
    c.next = TICKS() + 12;
    const entities = d.getEntities({ location: {x:c.x,y:c.y,z:c.z}, maxDistance: 4, excludeTypes: ["minecraft:item", "minecraft:xp_orb"] });
    for (const e of entities) {
      if (e.id === c.ownerId) continue;
      const ep = e.location;
      const flat = Math.sqrt((ep.x-c.x)**2 + (ep.z-c.z)**2);
      if (flat <= 2.3 && Math.abs(ep.y-c.y) <= 2.2) {
        try { e.applyDamage(2); } catch {}
      }
    }
  }
}

function usePearl(player) {
  const d = player.dimension;
  const o = player.location;
  const v = dir(player);
  let dest = null;

  for (let s = 5; s <= 25; s += 0.5) {
    const p = add(o, mul(v, s));
    try { d.spawnParticle("minecraft:portal_directional", { x:p.x, y:p.y+0.5, z:p.z }); } catch {}
    try { d.spawnParticle("minecraft:endrod", { x:p.x, y:p.y+0.7, z:p.z }); } catch {}

    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    const z = Math.floor(p.z);

    try {
      const feet = d.getBlock({ x, y, z });
      const head = d.getBlock({ x, y: y + 1, z });
      const floor = d.getBlock({ x, y: y - 1, z });
      if ((feet?.isAir ?? true) && (head?.isAir ?? true) && !(floor?.isAir ?? true)) {
        dest = { x: x + 0.5, y, z: z + 0.5 };
      }
      if (!(feet?.isAir ?? true)) break;
    } catch {}
  }

  if (!dest) {
    const fallback = add(o, mul(v, 8));
    dest = { x: fallback.x, y: Math.floor(fallback.y), z: fallback.z };
  }

  try { player.runCommand(`playsound mob.endermen.portal @a ${o.x} ${o.y} ${o.z} 1 0.8`); } catch {}
  try { d.spawnParticle("minecraft:portal_reverse_particle", { x:o.x, y:o.y+1, z:o.z }); } catch {}
  try { player.teleport(dest, { dimension: d }); } catch {}
  try { player.runCommand(`playsound mob.endermen.portal @a ${dest.x} ${dest.y} ${dest.z} 1 1.2`); } catch {}
  try {
    d.spawnParticle("minecraft:portal_reverse_particle", { x:dest.x, y:dest.y+1, z:dest.z });
    d.spawnParticle("minecraft:endrod", { x:dest.x, y:dest.y+1, z:dest.z });
  } catch {}
}

function useShell(player) {
  const d = player.dimension;
  const o = player.location;
  const entities = d.getEntities({ location: o, maxDistance: 50, excludeTypes: ["minecraft:item", "minecraft:xp_orb"] });
  let nearest = null, nearestD = Infinity;
  for (const e of entities) {
    if (e.id === player.id) continue;
    const dd = dist(o, e.location);
    if (dd < nearestD) { nearestD = dd; nearest = e; }
  }
  if (!nearest) return;
  const p1 = { x: player.location.x, y: player.location.y, z: player.location.z };
  const p2 = { x: nearest.location.x, y: nearest.location.y, z: nearest.location.z };
  try { player.runCommand(`playsound mob.shulker.teleport @a ${p1.x} ${p1.y} ${p1.z} 1 0.8`); } catch {}
  try { player.teleport(p2, { dimension: d }); } catch {}
  try { nearest.teleport(p1, { dimension: d }); } catch {}
}

function useVortex(player) {
  const d = player.dimension;
  const o = player.location;
  const v = dir(player);
  vortexProjectiles.push({ ownerId: player.id, dimensionId: d.id, pos: { x:o.x, y:o.y+1, z:o.z }, dir: v, until: TICKS() + 60 });
  try { player.runCommand(`playsound mob.breeze.shoot @a ${o.x} ${o.y} ${o.z} 1 1`); } catch {}
  // Custo: lentidão 6s
  try { player.addEffect("slowness", 120, { amplifier: 0, showParticles: true }); } catch {}
}

function tickVortexProjectiles() {
  for (let i = vortexProjectiles.length - 1; i >= 0; i--) {
    const pr = vortexProjectiles[i];
    if (TICKS() >= pr.until) { vortexProjectiles.splice(i, 1); continue; }
    const d = world.getDimension(pr.dimensionId);
    pr.pos = add(pr.pos, mul(pr.dir, 1.2));
    try { d.spawnParticle("minecraft:wind_explosion_emitter", { x:pr.pos.x, y:pr.pos.y, z:pr.pos.z }); } catch {}
    try { d.spawnParticle("minecraft:endrod", { x:pr.pos.x, y:pr.pos.y, z:pr.pos.z }); } catch {}

    const entities = d.getEntities({ location: pr.pos, maxDistance: 2.2, excludeTypes: ["minecraft:item", "minecraft:xp_orb"] });
    let impacted = false;
    for (const e of entities) {
      if (e.id === pr.ownerId) continue;
      impacted = true;
      try { e.applyKnockback(pr.dir.x, pr.dir.z, 2.8, 0.9); } catch {}
      try { e.applyDamage(2); } catch {}
    }
    if (impacted) {
      try { d.spawnParticle("minecraft:huge_explosion_emitter", { x:pr.pos.x, y:pr.pos.y, z:pr.pos.z }); } catch {}
      vortexProjectiles.splice(i, 1);
    }
  }
}

function useBlind(player) {
  const d = player.dimension;
  const o = player.location;
  try { player.runCommand(`playsound mob.endermen.stare @a ${o.x} ${o.y} ${o.z} 1 0.6`); } catch {}
  try { player.runCommand(`playsound mob.enderdragon.growl @a ${o.x} ${o.y} ${o.z} 0.2 0.7`); } catch {}
  const entities = d.getEntities({ location: o, maxDistance: 30, excludeTypes: ["minecraft:item", "minecraft:xp_orb"] });
  for (const e of entities) {
    if (e.id === player.id) continue;
    try { e.addEffect("blindness", 120, { amplifier: 0, showParticles: true }); } catch {}
  }
  // Custo: fraqueza 12s
  try { player.addEffect("weakness", 240, { amplifier: 0, showParticles: true }); } catch {}
}

function activateTheWorld(player) {
  let restoreTime = 18000;
  try {
    const res = player.dimension.runCommand(`time query daytime`);
    const match = res?.statusMessage?.match(/(\d+)/);
    if (match) restoreTime = parseInt(match[1]);
  } catch {}
  timeStops.push({ ownerId: player.id, dimensionId: player.dimension.id, until: TICKS() + 200, restoreTime });
  try { player.dimension.runCommand(`time set night`); } catch {}
  try { player.runCommand(`playsound random.totem @a ${player.location.x} ${player.location.y} ${player.location.z} 1 0.5`); } catch {}
  try { player.dimension.spawnParticle("minecraft:totem_particle", { x:player.location.x, y:player.location.y+1, z:player.location.z }); } catch {}
  try { player.runCommand(`tellraw @a {"rawtext":[{"text":"§6THE WORLD!"}]}`); } catch {}
}

function tickTimeStops() {
  for (let i = timeStops.length - 1; i >= 0; i--) {
    const t = timeStops[i];
    const d = world.getDimension(t.dimensionId);
    try { d.runCommand(`time set night`); } catch {}
    const entities = d.getEntities({ excludeTypes: ["minecraft:item", "minecraft:xp_orb"] });
    for (const e of entities) {
      if (e.id === t.ownerId) continue;
      try { e.addEffect("slowness", 10, { amplifier: 255, showParticles: false }); } catch {}
    }
    if (TICKS() >= t.until) {
      try { d.runCommand(`time set ${t.restoreTime}`); } catch {}
      timeStops.splice(i, 1);
    }
  }
}

world.afterEvents.entityHitEntity.subscribe((ev) => {
  try {
    const attacker = ev.damagingEntity;
    const target = ev.hitEntity;
    if (!attacker || !target) return;

    // Brasa Eterna - aspecto flamejante nos ataques
    if (hasInInventory(attacker, "reliquias:brasa_eterna")) {
      try { target.setOnFire(5, true); } catch {}
      try { attacker.dimension.spawnParticle("minecraft:basic_flame_particle", { x: target.location.x, y: target.location.y + 1, z: target.location.z }); } catch {}
      try { attacker.dimension.spawnParticle("minecraft:basic_flame_particle", { x: target.location.x + 0.3, y: target.location.y + 1.2, z: target.location.z + 0.3 }); } catch {}
      try { attacker.dimension.spawnParticle("minecraft:lava_particle", { x: target.location.x, y: target.location.y + 1.5, z: target.location.z }); } catch {}
      try { attacker.dimension.spawnParticle("minecraft:basic_flame_particle", { x: attacker.location.x, y: attacker.location.y + 1, z: attacker.location.z }); } catch {}
      try { attacker.runCommand(`playsound mob.blaze.shoot @s ~ ~ ~ 0.3 1.5`); } catch {}
    }

    // Cajado da Repulsão
    if (holding(attacker, "reliquias:cajado_da_repulsao")) {
      const ready = cd.repulse.get(attacker.id) ?? 0;
      if (TICKS() >= ready) {
        cd.repulse.set(attacker.id, TICKS() + 8);
        const v = dir(attacker);
        try { target.applyKnockback(v.x, v.z, 10, 0.6); } catch {}
        try { attacker.addEffect("slowness", 160, { amplifier: 0, showParticles: true }); } catch {}
        soulAuras.push({ playerId: attacker.id, until: TICKS() + 100 });
      }
    }
  } catch {}
});

// Reação Total - reflete metade do dano recebido
world.afterEvents.entityHurt.subscribe((ev) => {
  try {
    const hurt = ev.hurtEntity;
    const damager = ev.damageSource?.damagingEntity;
    if (!hurt || !damager || hurt.id === damager.id) return;
    if (!hasInInventory(hurt, "reliquias:reacao_total")) return;
    // Cooldown de 3s entre reflexões
    const ready = cd.reflect.get(hurt.id) ?? 0;
    if (TICKS() < ready) return;
    cd.reflect.set(hurt.id, TICKS() + 60);
    const dmg = ev.damage * 0.5;
    if (dmg < 0.5) return;
    try { damager.applyDamage(dmg); } catch {}
    // Partículas de reflexão no atacante
    try { damager.dimension.spawnParticle("minecraft:endrod", { x: damager.location.x, y: damager.location.y + 1, z: damager.location.z }); } catch {}
    try { damager.dimension.spawnParticle("minecraft:endrod", { x: damager.location.x + 0.3, y: damager.location.y + 1.3, z: damager.location.z + 0.3 }); } catch {}
    try { damager.dimension.spawnParticle("minecraft:totem_particle", { x: damager.location.x, y: damager.location.y + 0.5, z: damager.location.z }); } catch {}
    // Partículas no usuário
    try { hurt.dimension.spawnParticle("minecraft:endrod", { x: hurt.location.x, y: hurt.location.y + 1, z: hurt.location.z }); } catch {}
    // Som
    try { hurt.runCommand(`playsound random.orb @s ~ ~ ~ 0.5 0.3`); } catch {}
    try { damager.runCommand(`playsound random.glass @a ${damager.location.x} ${damager.location.y} ${damager.location.z} 0.8 1.2`); } catch {}
    // Custo: fraqueza 6s
    try { hurt.addEffect("weakness", 120, { amplifier: 0, showParticles: true }); } catch {}
  } catch {}
});

function useLightning(player) {
  const d = player.dimension;
  const o = player.location;
  const v = dir(player);
  const playerId = player.id;

  // Trilha de raios ao longo de 10 blocos na direção mirada
  // Spawn lightning bolts a cada 2.5 blocos
  for (let s = 2.5; s <= 10; s += 2.5) {
    const p = add(o, mul(v, s));
    const x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z);
    // Find surface level
    let spawnY = p.y;
    for (let checkY = Math.floor(p.y) + 10; checkY >= Math.floor(p.y) - 5; checkY--) {
      try {
        const block = d.getBlock({ x, y: checkY, z });
        const above = d.getBlock({ x, y: checkY + 1, z });
        if (block && !block.isAir && above && above.isAir) {
          spawnY = checkY + 1;
          break;
        }
      } catch {}
    }
    try { d.runCommand(`summon lightning_bolt ${p.x} ${spawnY} ${p.z}`); } catch {}
  }

  // Dano em entidades ao longo da trilha (não afeta o usuário)
  entitiesNearLine(player, 10, 2.0, (e) => {
    if (e.id === playerId) return;
    try { e.applyDamage(6); } catch {}
  });

  // Partículas da trilha
  particleLine(d, o, v, 10, "minecraft:endrod", 0.3, 1.5);
  particleLine(d, o, v, 10, "minecraft:basic_flame_particle", 0.5, 1.3);

  // Som
  try { player.runCommand(`playsound random.explode @a ${o.x} ${o.y} ${o.z} 0.8 1.0`); } catch {}

  // Custo: lentidão 5s
  try { player.addEffect("slowness", 100, { amplifier: 0, showParticles: true }); } catch {}
}

function tickSoulAuras() {
  for (let i = soulAuras.length - 1; i >= 0; i--) {
    const a = soulAuras[i];
    if (TICKS() >= a.until) { soulAuras.splice(i, 1); continue; }
    const p = world.getAllPlayers().find(x => x.id === a.playerId);
    if (!p) { soulAuras.splice(i, 1); continue; }
    const d = p.dimension;
    const b = p.location;
    for (const off of [[0,0],[0.6,0],[-0.6,0],[0,0.6],[0,-0.6],[1,0],[-1,0],[0,1],[0,-1]]) {
      try { d.spawnParticle("minecraft:soul", { x:b.x+off[0], y:b.y+0.3, z:b.z+off[1] }); } catch {}
    }
  }
}

system.runInterval(() => {
  tickDragonClouds();
  tickSoulAuras();
  tickTimeStops();
  tickVortexProjectiles();

  for (const p of world.getAllPlayers()) {
    // Passivos de inventário
    if (hasInInventory(p, "reliquias:coracao_de_ametista")) {
      try { p.addEffect("resistance", 40, { amplifier: 0, showParticles: false }); } catch {}
      try { p.addEffect("speed", 40, { amplifier: 1, showParticles: false }); } catch {}
    }
    if (hasInInventory(p, "reliquias:totem_do_coracao_vital")) {
      try { p.addEffect("regeneration", 40, { amplifier: 1, showParticles: false }); } catch {}
      try { p.addEffect("health_boost", 40, { amplifier: 1, showParticles: false }); } catch {}
    }
    if (hasInInventory(p, "reliquias:ancora_do_tita")) {
      try { p.addEffect("slowness", 40, { amplifier: 1, showParticles: false }); } catch {}
      try { p.addEffect("strength", 40, { amplifier: 1, showParticles: false }); } catch {}
      try { p.addEffect("resistance", 40, { amplifier: 1, showParticles: false }); } catch {}
    }
    if (hasInInventory(p, "reliquias:brasa_eterna")) {
      try { p.addEffect("fire_resistance", 40, { amplifier: 0, showParticles: false }); } catch {}
    }
    // Armadura do Caçador — conjunto completo
    if (hasFullHunterArmor(p)) {
      try { p.addEffect("speed", 40, { amplifier: 1, showParticles: false }); } catch {}
      try { p.addEffect("strength", 40, { amplifier: 1, showParticles: false }); } catch {}
    }

    // Ativos na mão
    if (holding(p, "reliquias:bastao_solar") && TICKS() >= (cd.blaze.get(p.id) ?? 0)) {
      cd.blaze.set(p.id, TICKS() + 15);
      useBlaze(p);
    }

    if (!sneaking(p)) continue;

    if (holding(p, "reliquias:escudo_encantado") && TICKS() >= (cd.shield.get(p.id) ?? 0)) {
      cd.shield.set(p.id, TICKS() + 60);
      useWardenStaff(p);
    }
    if (holding(p, "reliquias:frasco_abissal") && TICKS() >= (cd.dragon.get(p.id) ?? 0)) {
      cd.dragon.set(p.id, TICKS() + 100);
      useDragon(p);
    }
    if (holding(p, "reliquias:perola_do_vazio") && TICKS() >= (cd.pearl.get(p.id) ?? 0)) {
      cd.pearl.set(p.id, TICKS() + 80);
      usePearl(p);
    }
    if (holding(p, "reliquias:concha_do_intercambio") && TICKS() >= (cd.shell.get(p.id) ?? 0)) {
      cd.shell.set(p.id, TICKS() + 60);
      useShell(p);
    }
    if (holding(p, "reliquias:bastao_do_vortice") && TICKS() >= (cd.vortex.get(p.id) ?? 0)) {
      cd.vortex.set(p.id, TICKS() + 60);
      useVortex(p);
    }
    if (holding(p, "reliquias:abobora_do_pesadelo") && TICKS() >= (cd.blind.get(p.id) ?? 0)) {
      cd.blind.set(p.id, TICKS() + 300);
      useBlind(p);
    }
    if (holding(p, "reliquias:cajado_raios") && TICKS() >= (cd.lightning.get(p.id) ?? 0)) {
      cd.lightning.set(p.id, TICKS() + 100);
      useLightning(p);
    }
    if (holding(p, "reliquias:the_world") && TICKS() >= (cd.world.get(p.id) ?? 0)) {
      cd.world.set(p.id, TICKS() + 900);
      activateTheWorld(p);
    }
  }
}, 1);