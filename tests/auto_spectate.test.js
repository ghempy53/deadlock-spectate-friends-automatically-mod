'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '../src/auto_spectate.js'), 'utf8');
const version = source.match(/^\s*const version = '(v\d+)';/m)?.[1];
assert.ok(version, 'the HUD script must declare its release version');
const loaded = '[Auto Spectate] Loaded. Diagnostics ' + version + '.';
const noProbe = where => '[Auto Spectate] Camera probe ' + where +
    ' controls=unavailable top=skipped slot=skipped solo=0 bots=0';

class Panel {
    constructor(parent, id, paneltype = 'Panel', ...classes) {
        this.parent = parent;
        this.id = id;
        this.paneltype = paneltype;
        this.classes = new Set(classes);
        this.children = [];
        this.actualxoffset = 0;
        if (parent) parent.children.push(this);
    }
    GetParent() { return this.parent; }
    IsValid() { return true; }
    Children() { return this.children.slice(); }
    BHasClass(name) { return this.classes.has(name); }
    FindChild(id) { return this.children.find(p => p.id === id) || null; }
    FindChildTraverse(id) {
        for (const child of this.children) {
            const found = child.id === id ? child : child.FindChildTraverse(id);
            if (found) return found;
        }
        return null;
    }
    FindChildrenWithClassTraverse(name) {
        const found = [];
        for (const child of this.children) {
            if (child.BHasClass(name)) found.push(child);
            found.push(...child.FindChildrenWithClassTraverse(name));
        }
        return found;
    }
}

function match(...allies) {
    return matchWithStorage(undefined, ...allies);
}

function matchWithStorage(persistentStorage, ...allies) {
    const root = new Panel(null, '', 'Panel', 'WindowRoot');
    const hud = new Panel(root, 'Hud', 'CitadelHud', 'WindowRoot');
    const core = new Panel(hud, '', 'Panel', 'HudCore');
    const top = new Panel(core, 'TopBar', 'CitadelHudTopBar');
    const teams = new Panel(top, 'TeamsContainer');
    function team(id, side, players, base) {
        const group = new Panel(teams, id, 'CitadelHudTopBarTeam', side);
        const contents = new Panel(group, 'PlayerContents', 'Panel', 'PlayerContents');
        const container = new Panel(contents, 'PlayersContainer');
        return players.map(([name, ...classes], index) => {
            const card = new Panel(container, 'TopBarPlayer' + (base + index), 'CitadelHudTopBarPlayer', ...classes);
            card.actualxoffset = index * 88;
            new Panel(card, 'SpectatePlayerButtonPanel');
            const names = new Panel(card, 'PlayerNameNWContainer');
            const info = new Panel(names, '', 'Panel', 'PlayerInfoContainer');
            new Panel(info, '', 'Label', 'PlayerName').text = name;
            return card;
        });
    }
    const cards = team('TeamFriendly', 'friend', [['Me', 'LocalPlayer'], ...allies], 0);
    const enemies = team('TeamEnemy', 'enemy', [['Aardvark'], ['Abe']], 6);
    const commands = []; // Portrait positions for the existing selection assertions.
    const activations = [];
    const messages = [];
    const queue = [];
    let now = 100000;

    function watch(card) {
        for (const player of [...cards, ...enemies]) player.classes.delete('SpectatorTarget');
        if (card) card.classes.add('SpectatorTarget');
    }
    function advance(ms = 1000) {
        const stop = now + ms;
        while (queue.length && queue[0].at <= stop) {
            const next = queue.shift();
            now = next.at;
            next.callback();
        }
        now = stop;
    }
    const $ = {
        persistentStorage,
        GetContextPanel: () => root,
        Msg(message) { messages.push(message); },
        Schedule(seconds, callback) {
            queue.push({ at: now + Math.max(game.frameMs, seconds * 1000), callback });
            queue.sort((a, b) => a.at - b.at);
        },
        DispatchEvent(event, button, source) {
            activations.push([event, button, source]);
            // Decode the actual button's parent. The same ID appears on both
            // teams. Record an invalid event rather than throwing into the mod.
            if (event !== 'Activated' || source !== 'mouse' || button?.id !== 'SpectatePlayerButtonPanel') {
                commands.push('unexpected event');
                return;
            }
            const card = button.GetParent();
            const row = card.GetParent();
            const ordered = row.Children().sort((a, b) => a.actualxoffset - b.actualxoffset);
            commands.push(ordered.indexOf(card) + 1);
            if (game.confirm) $.Schedule(0.016, () => watch(card));
        }
    };
    const game = { cards, enemies, root, hud, core, top, commands, activations, messages,
        advance, watch, die, respawn, reload, $, confirm: true, frameMs: 1 };
    function reload() {
        vm.runInNewContext(source, { $, Date: class extends Date { static now() { return now; } } });
    }
    reload();
    advance();
    assert.deepEqual(commands, [], 'no camera actions while alive');
    function die() {
        cards[0].classes.add('Dead');
        hud.classes.add('dead');
        hud.classes.add('spec_mode');
        advance();
    }
    function respawn() {
        cards[0].classes.delete('Dead');
        hud.classes.delete('dead');
        hud.classes.delete('spec_mode');
        watch(null);
        advance();
    }
    return game;
}

function scores(card, kills, souls) {
    const names = card.FindChild('PlayerNameNWContainer').children[0];
    const kda = new Panel(names, 'KDAContainer');
    kda.visible = false; // The labels can be populated with Tab closed.
    const stats = new Panel(kda, '', 'Panel', 'KDAStats');
    const killLabel = new Panel(stats, '', 'Label', 'PlayerStat', 'kills');
    killLabel.text = kills;
    new Panel(stats, '', 'Label', 'PlayerStat', 'deaths').text = '33';
    const hero = new Panel(card, 'HeroContents');
    const soulLabel = new Panel(hero, 'SoulsValue', 'Label');
    soulLabel.text = souls;
    return { killLabel, soulLabel };
}

function laneMatch(time = '1:00') {
    const g = match(['Zoe'], ['Amy', 'InParty'], ['Ben', 'InParty'], ['Cal'], ['Dee']);
    g.clock = new Panel(new Panel(g.top, '', 'Panel', 'GameClock'), 'GameTime', 'Label');
    g.clock.text = time;
    scores(g.cards[1], '0', '600');
    scores(g.cards[2], '5', '11k');
    scores(g.cards[3], '5', '12k');
    scores(g.cards[4], '9', '22k');
    scores(g.cards[5], '6', '20k');
    return g;
}

test('pairs all six allied positions at one minute before reading scores or filtering dead players', () => {
    for (let i = 0; i < 6; i++) {
        const g = laneMatch('0:59');
        const row = g.cards.slice(1);
        row.splice(i, 0, g.cards[0]);
        const partner = row[i ^ 1];
        row.forEach((card, j) => { card.actualxoffset = j * 88; });
        row[(i + 2) % 6].classes.add('Dead');
        row[(i + 4) % 6].classes.add('Disconnected');
        let reads = 0;
        for (const card of g.cards.slice(1)) {
            for (const label of [card.FindChildTraverse('SoulsValue'), card.FindChildrenWithClassTraverse('kills')[0]]) {
                Object.defineProperty(label, 'text', { get() { reads++; return '9'; } });
            }
        }
        g.advance();
        assert.doesNotMatch(g.messages.join('\n'), /Lane partner locked/);
        g.clock.text = ' 01:00 ';
        g.advance();
        assert.equal(g.messages.filter(m => m.includes('Lane partner locked')).length, 1);
        g.clock.text = '9:59';
        g.die();
        assert.deepEqual(g.commands, [(i ^ 1) + 1]);
        assert.ok(partner.BHasClass('SpectatorTarget'));
        assert.equal(reads, 0);
        assert.match(g.messages.join('\n'), /Chose lane partner/);
    }
});

test('uses the current pair before one minute and remembers the one-minute partner across reorders and deaths', () => {
    const g = laneMatch('0:30');
    g.die();
    assert.deepEqual(g.commands, [2]);
    g.respawn();
    g.cards[5].actualxoffset = 44;
    g.clock.text = '1:00';
    g.advance();
    g.cards[5].actualxoffset = 440;
    g.clock.text = '2:00';
    g.die();
    g.respawn();
    g.clock.text = '{s:game_clock}';
    g.die();
    assert.deepEqual(g.commands, [2, 6, 6]);
    assert.equal(g.messages.filter(m => m.includes('Lane partner locked')).length, 1);
});

test('captures a dead partner on the first usable layout after 1:00, then resumes them after fallback', () => {
    const g = laneMatch();
    g.cards[1].classes.add('Dead');
    g.cards[1].actualxoffset = 0;
    g.advance();
    assert.doesNotMatch(g.messages.join('\n'), /Lane partner locked/);
    g.cards[1].actualxoffset = 88;
    g.clock.text = '1:01';
    g.advance();
    g.cards[1].actualxoffset = 490;
    g.die();
    assert.deepEqual(g.commands, [3]);
    g.cards[1].classes.delete('Dead');
    g.advance();
    assert.deepEqual(g.commands, [3, 6]);
    g.cards[1].classes.add('Disconnected');
    g.cards[3].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [3, 6, 2]);
    g.cards[2].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [3, 6, 2, 4]);
});

test('an empty lane slot and a disabled score leader both yield to an available teammate', () => {
    const g = laneMatch();
    g.cards[1].FindChildrenWithClassTraverse('PlayerName')[0].text = '{s:player_name}';
    g.cards[1].FindChildTraverse('SoulsValue').text = '{s:gold}';
    g.cards[3].FindChild('SpectatePlayerButtonPanel').enabled = false;
    g.die();
    g.advance(5000);
    assert.deepEqual(g.commands, [3]);
    g.respawn();
    g.cards[1].classes.add('Dead');
    g.die();
    assert.deepEqual(g.commands, [3, 3]);
});

test('an unconfirmed fallback does not block a returning partner or cause endless retries', () => {
    const g = laneMatch();
    g.confirm = false;
    g.cards[1].classes.add('Dead');
    g.die();
    g.advance(4000);
    g.cards[1].classes.delete('Dead');
    g.advance(8000);
    assert.deepEqual(g.commands, [4, 4, 2, 2]);
});

test('an ignored partner return stays bounded across button changes until the watched fallback dies', () => {
    const g = laneMatch('3:00');
    const button = g.cards[1].FindChild('SpectatePlayerButtonPanel');
    button.enabled = false;
    g.die();
    g.advance();
    assert.deepEqual(g.commands, [4]);
    assert.ok(g.cards[3].BHasClass('SpectatorTarget'));

    g.confirm = false;
    for (let i = 0; i < 5; i++) {
        button.enabled = true;
        g.advance(300);
        button.enabled = false;
        g.advance(1200);
    }
    assert.deepEqual(g.commands, [4, 2, 2]);
    g.confirm = true;
    g.cards[3].classes.add('Dead');
    g.advance(2000);
    assert.deepEqual(g.commands, [4, 2, 2, 3]);
});

test('reranking to the already watched ally does not confirm a click sent to someone else', () => {
    const g = laneMatch('12:00');
    g.watch(g.cards[2]);
    g.confirm = false;
    g.die();
    assert.deepEqual(g.commands, [4]);
    g.cards[2].FindChildrenWithClassTraverse('kills')[0].text = '15';
    g.advance(2500);
    g.respawn();
    assert.deepEqual(g.commands, [4]);
    assert.match(g.messages.join('\n'), /Last death .*Already watching portrait 3/);
    assert.doesNotMatch(g.messages.join('\n'), /Confirmed portrait 3/);
});

for (const confirmed of [true, false]) {
    test('a missing camera marker cannot restart a partner return from a ' +
         (confirmed ? 'confirmed' : 'presumed') + ' fallback', () => {
        const g = laneMatch('3:00');
        g.frameMs = 8;
        g.confirm = confirmed;
        const button = g.cards[1].FindChild('SpectatePlayerButtonPanel');
        button.enabled = false;
        g.die();
        g.advance(3000);
        g.confirm = false;
        g.watch(null);
        for (let i = 0; i < 5; i++) {
            button.enabled = true;
            g.advance(300);
            button.enabled = false;
            g.advance(1200);
        }
        assert.deepEqual(g.commands, confirmed ? [4, 2, 2] : [4, 4, 2, 2]);
    });
}

test('a partner retry waits for a populated portrait and respects a switch after a missing marker', () => {
    const g = laneMatch('3:00');
    const button = g.cards[1].FindChild('SpectatePlayerButtonPanel');
    button.enabled = false;
    g.die();
    g.confirm = false;
    g.watch(null);
    button.enabled = true;
    g.advance(300);
    const name = g.cards[1].FindChildrenWithClassTraverse('PlayerName')[0];
    name.text = '{s:player_name}';
    g.cards[1].FindChildTraverse('SoulsValue').text = '{s:gold}';
    g.advance(2000);
    assert.deepEqual(g.commands, [4, 2]);
    g.watch(g.cards[4]);
    name.text = 'Zoe';
    g.advance(2500);
    assert.deepEqual(g.commands, [4, 2]);
    assert.match(g.messages.at(-1), /Camera changed/);
});

test('the lane snapshot survives a death replay and resets between matches', () => {
    const g = laneMatch();
    g.advance();
    g.hud.classes.add('deathReplayActive');
    g.advance();
    g.cards[5].actualxoffset = 44;
    g.hud.classes.delete('deathReplayActive');
    g.die();
    assert.deepEqual(g.commands, [3]);
    g.respawn();
    g.hud.classes.add('InHideout');
    g.advance();
    g.hud.classes.delete('InHideout');
    g.clock.text = '1:05';
    g.die();
    assert.deepEqual(g.commands, [3, 2]);
    assert.equal(g.messages.filter(m => m.includes('Lane partner locked')).length, 2);
});

test('a manual choice survives a partner revival and a clock boundary', () => {
    const g = laneMatch('0:59');
    g.cards[1].classes.add('Dead');
    g.die();
    g.watch(g.cards[5]);
    g.clock.text = '1:00';
    g.cards[1].classes.delete('Dead');
    g.advance(2500);
    assert.deepEqual(g.commands, [4]);
    g.cards[5].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [4, 2]);
    g.watch(g.cards[4]);
    g.advance();
    g.clock.text = '10:00';
    g.advance(2500);
    assert.deepEqual(g.commands, [4, 2]);
    g.cards[4].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [4, 2, 4]);
});

test('a lane partner with an unusable button yields to the party score leader', () => {
    for (const state of [{ enabled: false }, { visible: false }, { actuallayoutheight: 0 },
        { id: 'Missing' }, { IsValid: () => false }]) {
        const g = laneMatch('4:00');
        Object.assign(g.cards[1].FindChild('SpectatePlayerButtonPanel'), state);
        g.die();
        assert.deepEqual(g.commands, [4]);
        assert.match(g.messages.join('\n'), /Ranked by souls/);
    }
});

test('a collapsed button row during the death camera waits for the partner without ranking', () => {
    const g = laneMatch();
    const buttons = g.cards.map(p => p.FindChild('SpectatePlayerButtonPanel'));
    buttons.forEach(b => { b.visible = false; });
    g.cards[0].classes.add('Dead');
    g.advance(3900);
    assert.deepEqual(g.commands, []);
    buttons.forEach(b => { b.visible = true; });
    g.hud.classes.add('spec_mode');
    g.advance(1);
    assert.deepEqual(g.commands, [2]);
    assert.doesNotMatch(g.messages.join('\n'), /Ranked by/);
});

function staggeredLaneEntry() {
    const g = laneMatch();
    g.frameMs = 8;
    const [local, partner, friend, leader, initial, other] = g.cards;
    [leader, friend, local, partner, initial, other].forEach((p, i) => { p.actualxoffset = i * 88; });
    g.advance(); // Lock portraits 3 and 4.
    const button = card => card.FindChild('SpectatePlayerButtonPanel');
    for (const card of g.cards) button(card).actuallayoutheight = 0;
    local.classes.add('Dead');
    g.advance(3900);
    g.watch(initial); // Portrait 5 is already selected when only 1 and 5 have laid out.
    g.hud.classes.add('spec_mode');
    for (const card of [leader, initial]) button(card).actuallayoutheight = 125;
    g.advance(48);
    return { g, partner, leader, partnerButton: button(partner) };
}

test('a late lane button goes straight to portrait 4 without clicking party portrait 1 first', () => {
    const { g, partnerButton } = staggeredLaneEntry();
    assert.deepEqual(g.commands, []);
    assert.match(g.messages.at(-1), /Waiting for lane partner button/);
    partnerButton.actuallayoutheight = 125;
    g.advance(g.frameMs);
    assert.deepEqual(g.commands, [4]);
    g.advance(2000);
    assert.deepEqual(g.commands, [4]);
    assert.doesNotMatch(g.messages.join('\n'), /Ranked by|Chose party member/);
});

test('a temporarily empty partner portrait keeps the pending choice until it repopulates', () => {
    const { g, partner, partnerButton } = staggeredLaneEntry();
    const label = partner.FindChildrenWithClassTraverse('PlayerName')[0];
    label.text = '';
    partner.FindChildTraverse('SoulsValue').text = '';
    partnerButton.actuallayoutheight = 125;
    g.advance(256);
    assert.deepEqual(g.commands, []);
    assert.match(g.messages.at(-1), /Waiting for lane partner portrait/);
    label.text = 'Back';
    g.advance(g.frameMs);
    assert.deepEqual(g.commands, [4]);
});

test('a manual switch during staggered spectator entry cancels the pending lane choice', () => {
    const { g, leader, partnerButton } = staggeredLaneEntry();
    g.watch(leader);
    partnerButton.actuallayoutheight = 125;
    g.advance(2000);
    assert.deepEqual(g.commands, []);
    assert.ok(leader.BHasClass('SpectatorTarget'));
});

test('only a usable fallback button starts the lane timeout on a HUD without spec_mode', () => {
    const g = laneMatch();
    g.cards[1].FindChild('SpectatePlayerButtonPanel').actuallayoutheight = 0;
    g.cards[0].classes.add('Dead');
    g.advance(3900);
    const button = g.cards[3].FindChild('SpectatePlayerButtonPanel');
    button.visible = true;
    button.actuallayoutheight = 125;
    g.advance(400);
    assert.deepEqual(g.commands, []);
    g.advance(g.frameMs);
    assert.deepEqual(g.commands, [4]);
    assert.match(g.messages.join('\n'), /First click attempt 400ms/);
});

test('a partner death or disconnect ends the wait immediately and a stuck button eventually yields', () => {
    for (const state of ['Dead', 'Disconnected', null]) {
        const { g, partner } = staggeredLaneEntry();
        assert.deepEqual(g.commands, []);
        if (state) partner.classes.add(state);
        g.advance(state ? g.frameMs : 400);
        assert.deepEqual(g.commands, [1]);
    }
});

test('respawn and 10:00 cancel a lane wait without a delayed click back to the partner', () => {
    for (const respawn of [true, false]) {
        const { g, partnerButton } = staggeredLaneEntry();
        if (respawn) g.respawn();
        else g.clock.text = '10:00';
        g.advance(g.frameMs);
        partnerButton.actuallayoutheight = 125;
        g.advance(2000);
        assert.deepEqual(g.commands, respawn ? [] : [1]);
    }
});

test('at 10:00 a new selection or a still-waiting click uses scores', () => {
    const g = laneMatch('9:59');
    g.die();
    g.respawn();
    g.clock.text = '10:00';
    g.die();
    assert.deepEqual(g.commands, [2, 4]);
    const h = laneMatch('9:59');
    h.cards[0].classes.add('Dead');
    h.advance(3900);
    h.clock.text = '10:00';
    h.hud.classes.add('spec_mode');
    h.advance(1);
    assert.deepEqual(h.commands, [4]);
});

for (const time of ['0:27', '5:00', '10:00']) {
    test('the first healthy HUD poll uses the current match clock at ' + time, () => {
        const g = laneMatch(time === '10:00' ? '9:59' : time);
        if (time === '10:00') g.advance(600);
        const find = g.top.FindChild;
        g.top.FindChild = () => { throw new Error('rebuilding team'); };
        g.advance(450);
        assert.match(g.messages.at(-1), /HUD read failed/);
        g.top.FindChild = find;
        g.clock.text = time;
        g.die();
        g.advance(2000);
        assert.deepEqual(g.commands, time === '10:00' ? [4] : [2]);
        if (time === '5:00') assert.match(g.messages.join('\n'), /Lane partner locked/);
    });
}

for (const time of ['0:27', '10:00']) {
    test('a single failed clock read at ' + time + ' does not send a click based on stale scores or lanes', () => {
        const g = laneMatch(time === '10:00' ? '9:59' : time);
        if (time === '10:00') g.advance(600);
        let reads = 0;
        Object.defineProperty(g.clock, 'text', { get() {
            if (++reads === 1) throw new Error('clock not ready');
            return time;
        } });
        g.die();
        assert.deepEqual(g.commands, time === '10:00' ? [4] : [2]);
    });
}

test('a manual switch while waiting for the clock takes priority over a recovered lane', () => {
    const g = laneMatch('5:00');
    g.clock.text = '';
    g.watch(g.cards[3]);
    g.cards[0].classes.add('Dead');
    g.hud.classes.add('spec_mode');
    g.advance(300);
    assert.match(g.messages.at(-1), /Local death detected/);
    g.clock.text = '5:00';
    g.watch(g.cards[4]);
    g.advance(3000);
    assert.deepEqual(g.commands, []);
    assert.match(g.messages.at(-1), /Camera changed/);
});

test('mode exclusions, nonstandard teams and invalid clocks retain score selection', () => {
    for (const mode of ['gPVE', 'connectedToHeroTesting', 'connectedToTutorial']) {
        const g = laneMatch();
        g.hud.classes.add(mode);
        g.die();
        assert.deepEqual(g.commands, [4], mode);
        assert.doesNotMatch(g.messages.join('\n'), /lane partner/i);
    }
    const g = match(['Zoe'], ['Amy'], ['Ben', 'InParty']);
    new Panel(g.top, 'GameTime', 'Label').text = '2:00';
    g.die();
    assert.deepEqual(g.commands, [4]);
    const h = laneMatch('2:65');
    h.die();
    assert.deepEqual(h.commands, [4]);
});

test('both Street Brawl markers bypass lane and soul priority, even with six allied portraits', () => {
    for (const marker of ['gStreetBrawl', 'gamemode_streetbrawl']) {
        const g = laneMatch();
        (marker === 'gStreetBrawl' ? g.top : g.hud).classes.add(marker);
        g.die();
        g.advance(5000);
        assert.deepEqual(g.commands, [], marker); // Two party members have five kills and different souls.
        const log = g.messages.join('\n');
        assert.match(log, /Street Brawl\. Top kills tied\. No automatic selection/);
        assert.doesNotMatch(log, /lane partner|Ranked by|Chose |Activating|leftmost/i);
    }
});

test('Street Brawl compares kills inside the party first, then among other living allies', () => {
    const g = match(['Amy', 'InParty'], ['Ben', 'InParty'], ['Zoe']);
    g.top.classes.add('gStreetBrawl');
    scores(g.cards[1], '2', '23k');
    scores(g.cards[2], '3', '12k');
    scores(g.cards[3], '9', '45k');
    g.die();
    assert.deepEqual(g.commands, [3]);
    assert.match(g.messages.join('\n'), /Street Brawl\. Ranked by kills\. Kills 3\./);
    g.cards[2].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [3, 2]);
    g.cards[1].classes.add('Disconnected');
    g.advance();
    assert.deepEqual(g.commands, [3, 2, 4]);
});

test('Street Brawl never reads souls, including for an empty slot or a tie below the lead', () => {
    const g = match(['Amy'], ['Ben'], ['Zoe'], ['{s:player_name}']);
    g.hud.classes.add('gamemode_streetbrawl');
    let reads = 0;
    ['3', '3', '10', '99'].forEach((kills, i) => {
        const { soulLabel } = scores(g.cards[i + 1], kills, '1k');
        Object.defineProperty(soulLabel, 'text', { get() { reads++; return '99k'; } });
    });
    g.die();
    assert.deepEqual(g.commands, [4]);
    g.cards[3].classes.add('Dead');
    g.advance(3000);
    assert.deepEqual(g.commands, [4, 2]); // Dead leader still marked, both remaining allies tied.
    assert.match(g.messages.join('\n'), /rule=team\/tie/);
    assert.equal(reads, 0);
    assert.doesNotMatch(g.messages.join('\n'), /souls/i);
});

test('a zero-kill Street Brawl tie leaves native and manual spectating alone', () => {
    const g = match(['Amy'], ['Zoe'], ['Ben']);
    g.top.classes.add('gStreetBrawl');
    const a = scores(g.cards[1], '0', '50k');
    scores(g.cards[2], '0', '10k');
    scores(g.cards[3], '0', '11k');
    g.watch(g.cards[3]);
    g.die();
    g.watch(g.cards[2]);
    g.advance();
    a.killLabel.text = '1';
    g.advance(3000);
    assert.deepEqual(g.activations, []);
    g.cards[2].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [2]);
});

test('a Street Brawl tie cancels an earlier choice before the button opens or a retry runs', () => {
    for (const clicked of [false, true]) {
        const g = match(['Zoe'], ['Amy']);
        g.top.classes.add('gStreetBrawl');
        g.confirm = false;
        scores(g.cards[1], '4', '9k');
        const a = scores(g.cards[2], '3', '21k');
        g.cards[0].classes.add('Dead');
        if (clicked) g.hud.classes.add('spec_mode');
        g.advance(450);
        assert.ok(g.messages.some(m => m.includes('Chose teammate')));
        a.killLabel.text = '4';
        g.hud.classes.add('spec_mode');
        g.advance(5000);
        assert.deepEqual(g.commands, clicked ? [2] : []);
        assert.equal(g.messages.filter(m => m.includes('Top kills tied')).length, 1);
        g.respawn();
        assert.match(g.messages.join('\n'), /Last death .*Top kills tied/);
    }
});

test('Street Brawl waits for comparable kills when there are multiple contenders', () => {
    const g = match(['Amy'], ['Zoe']);
    g.hud.classes.add('gamemode_streetbrawl');
    scores(g.cards[1], '4', '16k');
    const z = scores(g.cards[2], '{i:kills}', '12k');
    g.die();
    assert.deepEqual(g.commands, []);
    assert.match(g.messages.at(-1), /Kill counts unavailable/);
    z.killLabel.text = '5';
    g.advance();
    assert.deepEqual(g.commands, [3]);
});

test('leaving Street Brawl restores lane and soul decisions in a standard match on the same HUD', () => {
    const g = laneMatch();
    g.top.classes.add('gStreetBrawl');
    g.die();
    g.respawn();
    g.top.classes.delete('gStreetBrawl');
    g.die();
    g.respawn();
    g.clock.text = '10:00';
    g.die();
    assert.deepEqual(g.commands, [2, 4]);
    assert.match(g.messages.join('\n'), /Ranked by souls/);
});

test('prefers total kills over souls, streaks and alphabetical position with Tab closed', () => {
    const g = match(['Amy'], ['Zoe'], ['Bob', 'Dead'], ['Cal', 'Disconnected']);
    new Panel(g.cards[1], '', 'Label', 'KillStreakNum').text = '25';
    scores(g.cards[1], '9', '35k');
    scores(g.cards[2], '10', '21,500');
    for (const card of [g.cards[0], g.enemies[0], g.cards[3], g.cards[4]]) scores(card, '40', '50k');
    g.die();
    assert.deepEqual(g.commands, [3]);
    assert.ok(g.messages.includes('[Auto Spectate] Ranked by kills. Kills 10. Souls 21500.'));
    assert.ok(!g.hud.BHasClass('wants_scoreboard'));
});

test('breaks a kill tie using only the tied leaders’ souls, including zero kills', () => {
    for (const [low, high] of [['950', '1k'], ['12,400', '12.5K'], ['12.345', '12,4k'],
        ['9.9k', '10\u202f100'], ['10 100', '10<span class="demote">.2k</span>']]) {
        const g = match(['Amy'], ['Zoe']);
        scores(g.cards[1], '0', low);
        scores(g.cards[2], '0', high);
        g.die();
        assert.deepEqual(g.commands, [3], high);
        assert.match(g.messages.join('\n'), /Ranked by souls\. Kills 0\./);
    }
    const g = match(['Amy'], ['Bob'], ['Zoe']);
    scores(g.cards[1], '1', undefined);
    scores(g.cards[2], '3', '15k');
    scores(g.cards[3], '3', '17k');
    g.die();
    assert.deepEqual(g.commands, [4]);
});

test('uses comparable souls for incomplete kills and the leftmost portrait for an exact tie', () => {
    const g = match(['Bob'], ['amy'], ['Zoe']);
    scores(g.cards[1], '7', '9k');
    const amy = scores(g.cards[2], '1', '9,000');
    scores(g.cards[3], '{i:kills}', '11k');
    g.die();
    assert.deepEqual(g.commands, [4]);
    amy.killLabel.text = '7';
    g.cards[3].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [4, 2]);
    assert.match(g.messages.join('\n'), /Scores tied or unavailable. Using leftmost tied portrait/);
});

test('keeps the camera on a tied leader in either group regardless of display names', () => {
    for (const flags of [[], ['InParty']]) {
        const g = match(['Amy', ...flags], ['Zoe', ...flags]);
        scores(g.cards[1], '0', '600');
        scores(g.cards[2], '0', '600');
        g.watch(g.cards[2]);
        g.die();
        assert.deepEqual(g.commands, []);
        assert.match(g.messages.join('\n'), /Scores tied or unavailable. Keeping current target/);
        g.cards[2].classes.add('Dead');
        g.advance();
        assert.deepEqual(g.commands, [2]);
    }
});

test('a watched outsider or lower scorer cannot displace the leftmost tied leader', () => {
    for (const flags of [[], ['InParty']]) {
        const g = match(['Amy', ...flags], ['Zoe', ...flags], ['Aaron']);
        scores(g.cards[1], '4', '15k');
        scores(g.cards[2], '4', '15k');
        scores(g.cards[3], flags.length ? '10' : '3', '30k');
        g.cards[2].actualxoffset = 44; // Ahead of Amy despite child order.
        g.watch(g.cards[3]);
        g.die();
        assert.deepEqual(g.commands, [2]);
        assert.ok(g.cards[2].BHasClass('SpectatorTarget'));
    }
});

test('uses kills alone when souls are missing and souls alone without a KDA row', () => {
    const g = match(['Amy'], ['Zoe']);
    scores(g.cards[1], '2', '{s:gold}');
    const z = scores(g.cards[2], '8', '');
    Object.defineProperty(z.soulLabel, 'text', { get() { throw new TypeError('private'); } });
    g.die();
    assert.deepEqual(g.commands, [3]);
    assert.match(g.messages.join('\n'), /Ranked by kills\. Kills 8\. Souls unavailable\./);
    assert.doesNotMatch(g.messages.join('\n'), /HUD read failed|private/);

    const h = match(['Amy'], ['Zoe']);
    new Panel(h.cards[1], 'SoulsValue', 'Label').text = '995';
    new Panel(h.cards[2], 'SoulsValue', 'Label').text = '1,015';
    h.die();
    assert.deepEqual(h.commands, [3]);
    assert.match(h.messages.join('\n'), /Ranked by souls\. Kills unavailable\. Souls 1015\./);
});

test('an empty slot cannot suppress the kill leader, even with a placeholder score', () => {
    const g = match(['{s:player_name}'], ['Amy'], ['Zoe']);
    scores(g.cards[1], '99', '{s:gold}');
    scores(g.cards[2], '3', '23k');
    scores(g.cards[3], '4', '15k');
    g.die();
    assert.deepEqual(g.commands, [4]);
});

test('unreadable or malformed scores never become zero or leak into F7', () => {
    const g = match(['Amy'], ['Zoe']);
    const a = scores(g.cards[1], 'private 100', '40k');
    scores(g.cards[2], '0', '12k');
    Object.defineProperty(a.killLabel, 'text', { get() { throw new Error('private details'); } });
    g.die();
    assert.deepEqual(g.commands, [2]);
    assert.match(g.messages.join('\n'), /Ranked by souls\. Kills unavailable\./);
    assert.doesNotMatch(g.messages.join('\n'), /HUD read failed|private/);

    const h = match(['Zoe'], ['Amy']);
    scores(h.cards[1], '19 kills', '40k forged');
    scores(h.cards[2], '{i:kills}', '{s:gold}');
    h.die();
    assert.deepEqual(h.commands, [2]);
    assert.doesNotMatch(h.messages.join('\n'), /forged|HUD read failed/);
});

test('ranks friends by kills before any teammate, then respects a manual choice', () => {
    const g = match(['Amy'], ['Zoe'], ['Sean', 'InParty'], ['Kai', 'InParty']);
    const a = scores(g.cards[1], '3', '29k');
    scores(g.cards[2], '8', '15k');
    scores(g.cards[3], '7', '21k');
    scores(g.cards[4], '1', '39k');
    g.die();
    assert.deepEqual(g.commands, [4]);
    g.cards[3].classes.add('Dead');
    g.advance();
    g.cards[4].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [4, 5, 3]);
    a.killLabel.text = '9';
    g.advance(3000);
    assert.deepEqual(g.commands, [4, 5, 3]);
    g.watch(g.cards[1]);
    a.killLabel.text = '3';
    g.advance(3000);
    assert.deepEqual(g.commands, [4, 5, 3]);
    g.cards[1].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [4, 5, 3, 3]);
});

test('breaks a party kill tie by souls, then rechecks scores when that friend dies', () => {
    const g = match(['Amy', 'InParty'], ['Ben', 'InParty'], ['Zoe', 'InParty'], ['Cal']);
    scores(g.cards[1], '9', '18k');
    const ben = scores(g.cards[2], '7', '39k');
    scores(g.cards[3], '9', '21k');
    scores(g.cards[4], '20', '55k');
    g.die();
    assert.deepEqual(g.commands, [4]);
    assert.ok(g.messages.includes('[Auto Spectate] Ranked by souls. Kills 9. Souls 21000.'));
    ben.killLabel.text = '11';
    g.advance(3000);
    assert.deepEqual(g.commands, [4]);
    g.cards[3].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [4, 3]);
});

test('missing party kills fall back to party souls without consulting outsiders', () => {
    const g = match(['Amy', 'InParty'], ['Zoe', 'InParty'], ['Ben']);
    scores(g.cards[1], undefined, '10k');
    scores(g.cards[2], undefined, '13k');
    scores(g.cards[3], '20', '35k');
    g.die();
    assert.deepEqual(g.commands, [3]);
});

test('uses the latest scores at spectator entry without delaying the first click', () => {
    const g = match(['Amy'], ['Zoe']);
    scores(g.cards[1], '8', '24k');
    const z = scores(g.cards[2], '7', '18k');
    g.frameMs = 8;
    g.cards[0].classes.add('Dead');
    g.advance(3900);
    z.killLabel.text = '9';
    g.hud.classes.add('spec_mode');
    g.advance(8);
    assert.deepEqual(g.commands, [3]);
    assert.equal(g.messages.filter(m => m.includes('Ranked by')).length, 2);
});

test('missing scores preserve portrait order within each group even with reversed names', () => {
    const g = match(['Zack'], ['Zoe', 'InParty'], ['Bella'], ['mia', 'InParty'], ['Amy', 'InParty', 'Dead']);
    g.die();
    g.cards[2].classes.add('Dead');
    g.advance();
    g.cards[4].classes.add('Dead');
    g.advance();
    g.cards[1].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [3, 5, 2, 4]);
    assert.doesNotMatch(g.messages.join('\n'), /Ranked by name/);
});

test('without a party, ignores enemies and unavailable allies, preserving slot numbers', () => {
    const g = match(['Ada', 'Dead'], ['Amy', 'Disconnected'], ['Zach'], ['bob']);
    scores(g.cards[3], '4', '10k');
    scores(g.cards[4], '5', '9k');
    g.die();
    assert.deepEqual(g.commands, [5]);
});

test('uses left-to-right positions even if the card tree is in a different order', () => {
    const g = match(['Zoe'], ['Amy', 'InParty']);
    g.cards[2].actualxoffset = 0;
    g.cards[0].actualxoffset = 176;
    g.die();
    assert.deepEqual(g.commands, [1]);
    assert.ok(g.cards[2].BHasClass('SpectatorTarget'));
});

test('accepts a party marker enclosing the player name inside a card', () => {
    const g = match(['Amy'], ['Zoe']);
    g.cards[2].FindChild('PlayerNameNWContainer').classes.add('InParty');
    g.die();
    assert.deepEqual(g.commands, [3]);
});

test('waits during a team wipe and starts watching when someone revives', () => {
    const g = match(['Amy', 'Dead'], ['Bob', 'Dead', 'InParty']);
    g.die();
    assert.deepEqual(g.commands, []);
    g.cards[1].classes.delete('Dead');
    g.advance();
    assert.deepEqual(g.commands, [2]);
});

test('a confirmed target stays selected until unavailable, then priority is recomputed', () => {
    const g = match(['Zoe'], ['Amy', 'InParty', 'Dead'], ['Ben']);
    scores(g.cards[1], '3', '9k');
    scores(g.cards[3], '3', '12k');
    g.die();
    g.cards[2].classes.delete('Dead');
    g.advance(5000);
    assert.deepEqual(g.commands, [4]);
    g.cards[3].classes.add('Disconnected');
    g.advance();
    assert.deepEqual(g.commands, [4, 3]);
});

test('respects a manual switch and resumes party selection when that player dies', () => {
    const g = match(['Zoe', 'InParty'], ['Amy'], ['Ben']);
    g.die();
    g.watch(g.cards[3]);
    g.advance(2000);
    assert.deepEqual(g.commands, [2]);
    g.cards[3].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [2, 2]);
});

function deathTimer(card, seconds) {
    card.classes.add('Dead');
    const hero = card.FindChildTraverse('HeroContents') || new Panel(card, 'HeroContents');
    const inner = new Panel(hero, '', 'Panel', 'HeroInnerContent');
    const status = new Panel(inner, '', 'Panel', 'DeathStatus');
    new Panel(status, '', 'Label', 'DeadLabel').text = '2'; // Hero level, not the timer.
    const container = new Panel(status, '', 'Panel', 'RespawnContainer');
    const label = new Panel(container, '', 'Label', 'RespawnTimer');
    label.text = seconds;
    return label;
}

test('a watched death immediately moves to a living ally regardless of the countdown', () => {
    for (const text of ['0', '1', ' 2 ', '3', '4', '13', '', '{d:respawn_time}', '3x', null]) {
        const g = match(['Zoe', 'InParty'], ['Amy']);
        g.die();
        if (text === null) g.cards[1].classes.add('Dead');
        else deathTimer(g.cards[1], text);
        g.advance(150);
        assert.deepEqual(g.commands, [2, 3], String(text));
    }
});

test('a manual target dying with a short timer yields to a living ally unless the local player respawns', () => {
    for (const respawn of [false, true]) {
        const g = match(['Zoe', 'InParty'], ['Amy'], ['Ben']);
        g.die();
        g.watch(g.cards[2]);
        g.advance();
        deathTimer(g.cards[2], '0');
        if (respawn) g.respawn();
        g.advance();
        assert.deepEqual(g.commands, respawn ? [2] : [2, 2]);
    }
});

test('an unconfirmed target dying with two seconds left loses its retry', () => {
    const g = match(['Zoe', 'InParty'], ['Amy']);
    g.confirm = false;
    g.die();
    g.confirm = true;
    deathTimer(g.cards[1], '2');
    g.advance(3000);
    assert.deepEqual(g.commands, [2, 3]);
});

test('a permanent death is enough to exclude an ally before the Dead flag arrives', () => {
    const g = match(['Zoe', 'InParty', 'PermaDeath'], ['Amy'], ['Ben']);
    g.die();
    assert.deepEqual(g.commands, [3]);
    g.cards[2].classes.add('PermaDeath');
    g.advance();
    assert.deepEqual(g.commands, [3, 4]);
});

test('a target dying during the button check cannot receive a stale activation', () => {
    const g = match(['Zoe', 'InParty'], ['Amy']);
    const button = g.cards[1].FindChild('SpectatePlayerButtonPanel');
    Object.defineProperty(button, 'enabled', { get() {
        g.cards[1].classes.add('Dead');
        return true;
    } });
    g.die();
    assert.deepEqual(g.commands, [3]);
});

function wipedTeam(time = '18:00') {
    const g = rankedPartyMatch();
    g.clock.text = time;
    for (const card of g.cards.slice(1)) card.classes.add('Dead');
    return g;
}

test('a full wipe permits one local request, even if ignored across a replay and a short roster gap', () => {
    for (const signal of ['marker', 'bar']) {
        const g = wipedTeam();
        g.confirm = false;
        if (signal === 'marker') g.watch(g.row[4]);
        else spectateBar(g, 'Fourth');
        g.die();
        assert.deepEqual(g.commands, [5]);
        assert.equal(g.activations[0][1], g.cards[0].FindChild('SpectatePlayerButtonPanel'));
        g.cards[0].classes.delete('LocalPlayer');
        g.advance(200);
        g.cards[0].classes.add('LocalPlayer');
        g.hud.classes.add('deathReplayActive');
        g.advance(2000);
        g.hud.classes.delete('deathReplayActive');
        g.advance(5000);
        assert.deepEqual(g.commands, [5]);
        g.confirm = true;
        g.row[3].classes.delete('Dead');
        g.advance(300);
        assert.deepEqual(g.commands, [5, 3]);
        deathTimer(g.row[3], '2');
        g.advance(3000);
        assert.deepEqual(g.commands, [5, 3, 5], 'a second wipe has its own local request');
    }
});

test('self selection requires a full visible dead team and a known camera away from self', () => {
    for (const state of ['self', 'self bar', 'self marker', 'unknown', 'partial', 'hidden',
        'disconnected', 'living', 'no mode', 'wrong team size']) {
        const g = wipedTeam();
        g.watch(g.row[4]);
        if (state === 'self') g.watch(g.cards[0]);
        if (state === 'self bar') spectateBar(g, 'Me');
        if (state === 'self marker') {
            g.watch(g.cards[0]);
            spectateBar(g, 'Fourth');
        }
        if (state === 'unknown') g.watch(null);
        if (state === 'partial') g.cards[0].GetParent().children.pop();
        if (state === 'hidden') g.row[6].visible = false;
        if (state === 'disconnected') {
            g.row[6].classes.delete('Dead');
            g.row[6].classes.add('Disconnected');
        }
        if (state === 'living') {
            g.row[6].classes.delete('Dead');
            g.row[6].FindChild('SpectatePlayerButtonPanel').enabled = false;
        }
        if (state === 'wrong team size') g.hud.classes.add('gStreetBrawl');
        if (state === 'no mode') {
            g.cards[0].classes.add('Dead');
            Object.assign(g.cards[0].FindChild('SpectatePlayerButtonPanel'), { visible: true, actuallayoutheight: 125 });
        } else g.die();
        g.advance(5000);
        assert.deepEqual(g.commands, [], state);
    }
});

test('a blocked local button is used only if the wipe still holds when it opens', () => {
    for (const next of ['still wiped', 'ally', 'self']) {
        const g = wipedTeam();
        const button = g.cards[0].FindChild('SpectatePlayerButtonPanel');
        button.enabled = false;
        g.watch(g.row[1]);
        g.die();
        assert.deepEqual(g.commands, []);
        if (next === 'ally') g.row[4].classes.delete('Dead');
        if (next === 'self') g.respawn();
        button.enabled = true;
        g.advance(3000);
        assert.deepEqual(g.commands, next === 'ally' ? [4] : next === 'self' ? [] : [5], next);
    }
});

test('first return survives a delayed button and later lane or party priority until that ally is unavailable', () => {
    for (const time of ['6:00', '18:00']) {
        const g = wipedTeam(time);
        g.watch(g.cards[0]);
        g.die();
        const button = g.row[4].FindChild('SpectatePlayerButtonPanel');
        button.enabled = false;
        g.row[4].classes.delete('Dead');
        g.advance(300);
        g.row[1].classes.delete('Dead');
        g.row[6].classes.delete('Dead');
        g.advance(600);
        assert.deepEqual(g.commands, []);
        button.enabled = true;
        g.advance(3000);
        assert.deepEqual(g.commands, [4], time);
        g.row[4].classes.add('Disconnected');
        g.advance();
        assert.deepEqual(g.commands, [4, time === '6:00' ? 6 : 1]);
    }
});

test('a first return keeps the same bounded retry when the party respawns and the first click is ignored', () => {
    const g = wipedTeam();
    g.die();
    g.confirm = false;
    g.row[4].classes.delete('Dead');
    g.advance(300);
    assert.deepEqual(g.commands, [4]);
    g.row[1].classes.delete('Dead');
    g.advance(500);
    assert.deepEqual(g.commands, [4]);
    g.advance(5000);
    assert.deepEqual(g.commands, [4, 4]);
    g.watch(g.row[4]);
    g.advance(2000);
    assert.deepEqual(g.commands, [4, 4]);
});

test('first return respects a manual change through replay and resets on local respawn', () => {
    const g = wipedTeam();
    g.die();
    g.row[4].classes.delete('Dead');
    g.watch(g.row[4]);
    g.advance(300);
    g.row[1].classes.delete('Dead');
    g.advance(600);
    assert.deepEqual(g.commands, [], 'already following the first return');
    g.row[3].classes.delete('Dead');
    g.watch(g.row[3]);
    g.advance(300);
    g.hud.classes.add('deathReplayActive');
    g.row[4].classes.add('Dead');
    g.advance(1000);
    g.hud.classes.delete('deathReplayActive');
    g.advance(2000);
    assert.deepEqual(g.commands, []);
    g.respawn();
    g.die();
    assert.deepEqual(g.commands, [1]);
});

test('simultaneous returns keep a living camera or use the leftmost populated portrait, including a Brawl tie', () => {
    for (const brawl of [false, true]) for (const initial of ['self', 'watching', 'empty']) {
        const g = brawl ? match(['A', 'Dead'], ['B', 'Dead'], ['C', 'Dead']) : wipedTeam();
        if (brawl) {
            g.hud.classes.add('gStreetBrawl');
            for (const card of g.cards.slice(1)) scores(card, '3', '12k');
        }
        g.watch(brawl ? g.cards[2] : g.cards[0]);
        g.die();
        const expected = brawl ? [1] : [];
        assert.deepEqual(g.commands, expected);
        // In Standard the leftmost return scores lower and comes later in the panel tree.
        const [first, second] = brawl ? [g.cards[1], g.cards[2]] : [g.row[6], g.row[4]];
        if (!brawl) [first.actualxoffset, second.actualxoffset] = [second.actualxoffset, first.actualxoffset];
        first.classes.delete('Dead');
        second.classes.delete('Dead');
        if (initial === 'empty') {
            first.FindChildrenWithClassTraverse('PlayerName')[0].text = '{s:player_name}';
            first.FindChildTraverse('SoulsValue').text = '{s:gold}';
            expected.push(brawl ? 3 : 6);
        } else if (initial === 'watching') g.watch(second);
        else expected.push(brawl ? 2 : 4);
        g.advance(2000);
        assert.deepEqual(g.commands, expected, initial);
    }
});

test('respawning stops selection and a second death starts a fresh selection', () => {
    const g = match(['Zoe'], ['Amy', 'InParty']);
    g.die();
    g.respawn();
    g.cards[2].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [3]);
    g.die();
    assert.deepEqual(g.commands, [3, 2]);
});

test('duplicate display names remain distinct by card and party membership', () => {
    const g = match(['Alex'], ['Alex', 'InParty']);
    g.die();
    assert.deepEqual(g.commands, [3]);
    g.cards[2].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [3, 2]);
});

test('a late party name cannot delay the first click or change the score leader', () => {
    const g = match(['Abel'], ['Zoe', 'InParty'], ['{s:player_name}', 'InParty']);
    scores(g.cards[2], '1', '20k');
    scores(g.cards[3], '2', '10k');
    g.cards[0].classes.add('Dead');
    g.hud.classes.add('spec_mode');
    g.advance(300);
    assert.deepEqual(g.commands, [4]);
    g.cards[3].FindChildrenWithClassTraverse('PlayerName')[0].text = 'Zzz';
    g.advance(2000);
    assert.deepEqual(g.commands, [4]);
});

test('keeps display names out of events and breaks ties by portrait', () => {
    const g = match(['Alex";quit', 'InParty'], ['alex";quit', 'InParty']);
    g.die();
    assert.deepEqual(g.commands, [2]);
});

test('uses the prior watched card even if the game immediately switches after a death', () => {
    const g = match(['Amy', 'InParty'], ['Bob', 'InParty'], ['Abel']);
    g.watch(g.cards[1]);
    g.die();
    assert.deepEqual(g.commands, [], 'already watching the right person');
    g.cards[1].classes.add('Dead');
    g.watch(g.cards[3]);
    g.advance();
    assert.deepEqual(g.commands, [3]);
});

test('an unconfirmed portrait activation gets one retry', () => {
    const g = match(['Amy'], ['Zoe', 'InParty']);
    g.confirm = false;
    g.die();
    assert.deepEqual(g.commands, [3]);
    g.watch(g.cards[1]);
    g.confirm = true;
    g.advance(4000);
    assert.deepEqual(g.commands, [3, 3]);
    assert.ok(g.cards[2].BHasClass('SpectatorTarget'));
    assert.deepEqual(g.messages.filter(m => /Chose|Activating|Confirmed/.test(m)), [
        '[Auto Spectate] Chose party member in portrait 3.',
        '[Auto Spectate] Activating portrait 3 (attempt 1/2).',
        '[Auto Spectate] Activating portrait 3 (attempt 2/2).',
        '[Auto Spectate] Confirmed portrait 3 via SpectatorTarget.'
    ]);
});

test('a missing spectator marker never causes blind cycling or endless retries', () => {
    const g = match(['Zoe']);
    g.confirm = false;
    g.die();
    g.advance(30000);
    assert.deepEqual(g.commands, [2, 2]);
    assert.equal(g.messages.filter(m => m.includes('Could not confirm')).length, 1);
    assert.match(g.messages.at(-1), /No watched portrait detected/);
    assert.ok(!g.messages.some(m => m.includes('Confirmed portrait')));
    g.watch(g.cards[1]);
    g.advance(10000);
    assert.equal(g.messages.filter(m => m.includes('confirmed the target after retries')).length, 1);
    assert.deepEqual(g.commands, [2, 2]);
});

test('uses only the chosen portrait button, even with duplicate IDs and an existing watched player', () => {
    const g = match(['Amy'], ['Ben'], ['Zoe', 'InParty']);
    g.watch(g.cards[1]);
    g.confirm = false;
    g.die();
    g.advance(30000);
    const button = g.cards[3].FindChild('SpectatePlayerButtonPanel');
    assert.equal(g.activations.length, 2);
    for (const [event, target, source] of g.activations) {
        assert.equal(event, 'Activated');
        assert.equal(target, button);
        assert.equal(source, 'mouse');
    }
    assert.match(g.messages.at(-1), /Another portrait is selected/);
});

test('missing or unavailable buttons never redirect the click to a different ally', () => {
    for (const state of ['missing', 'invalid', 'disabled', 'hidden', 'collapsed']) {
        const g = match(['Amy'], ['Zoe', 'InParty']);
        const button = g.cards[2].FindChild('SpectatePlayerButtonPanel');
        if (state === 'missing') button.id = 'OtherControl';
        if (state === 'invalid') button.IsValid = () => false;
        if (state === 'disabled') button.enabled = false;
        if (state === 'hidden') button.visible = false;
        if (state === 'collapsed') button.actuallayoutheight = 0;
        g.die();
        g.advance(4000);
        assert.deepEqual(g.activations, [], state);
        g.respawn();
        assert.deepEqual(g.activations, [], state);
    }
});

test('respawning cancels a pending retry', () => {
    const g = match(['Zoe']);
    g.confirm = false;
    g.die();
    g.respawn();
    g.advance(15000);
    assert.deepEqual(g.commands, [2]);
});

// A passive follow-up sample can come after the final selection message.
function lastSelectionMessage(g) {
    return g.messages.filter(m => !m.startsWith('[Auto Spectate] Follow +')).at(-1);
}

function spectateBar(g, name) {
    const gameplay = new Panel(g.core, 'gameplay_hud');
    const container = new Panel(gameplay, 'spectate_container');
    const spec = new Panel(container, 'spectate_bar', 'CitadelHudSpectateBar', 'spectatingUnit');
    const label = new Panel(spec, '', 'Label', 'playerName');
    label.text = name;
    return { spec, label };
}

test('recognizes a unique watched name when only the spectate bar updates', () => {
    const g = match(['Zoe'], ['Amy']);
    spectateBar(g, 'Amy');
    g.die();
    assert.deepEqual(g.commands, []);
    assert.match(lastSelectionMessage(g), /Already watching portrait 3 via spectate bar/);
    g.cards[2].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [2]);
});

test('a name left over between deaths cannot turn the initial camera into a manual switch', () => {
    const g = match(['Zoe'], ['Amy'], ['Ben']);
    scores(g.cards[1], '1', '12k');
    scores(g.cards[2], '3', '10k');
    scores(g.cards[3], '2', '11k');
    const { label } = spectateBar(g, 'Amy');
    g.die();
    g.respawn();
    g.cards[0].classes.add('Dead');
    g.advance(600); // The old name and spectatingUnit class remain outside spec_mode.
    assert.deepEqual(g.commands, []);
    g.hud.classes.add('spec_mode');
    label.text = 'Zoe';
    g.watch(g.cards[1]);
    g.advance();
    assert.deepEqual(g.commands, [3]);
    assert.match(lastSelectionMessage(g), /Confirmed portrait 3 via SpectatorTarget/);
    g.watch(g.cards[3]); // A later manual switch still wins.
    g.advance(2500);
    assert.deepEqual(g.commands, [3]);
    assert.match(g.messages.at(-1), /Following that choice/);
});

test('a hidden or collapsed spectate bar cannot confirm a click in spectator mode', () => {
    for (const state of [{ visible: false }, { actuallayoutheight: 0 }]) {
        const g = match(['Amy']);
        g.confirm = false;
        const { spec } = spectateBar(g, 'Amy');
        Object.assign(spec, state);
        g.die();
        assert.deepEqual(g.commands, [2]);
        assert.doesNotMatch(g.messages.join('\n'), /Already watching|Confirmed/);
        Object.assign(spec, { visible: true, actuallayoutheight: 100 });
        g.advance();
        assert.match(lastSelectionMessage(g), /Confirmed portrait 2 via spectate bar/);
        assert.deepEqual(g.commands, [2]);
    }
});

test('a visible laid-out bar still identifies the target without a mode class', () => {
    const g = match(['Amy']);
    const { spec } = spectateBar(g, 'Amy');
    Object.assign(spec, { visible: true, actuallayoutheight: 100 });
    g.cards[0].classes.add('Dead');
    g.advance();
    assert.match(lastSelectionMessage(g), /Already watching portrait 2 via spectate bar/);
    assert.deepEqual(g.commands, []);
});

test('standalone spectators, replays and post-game screens never change targets', () => {
    for (const state of ['TeamSpectator', 'deathReplayActive', 'replay_playback', 'GameStatePostGame',
        'connectedToHideout', 'InHideout', 'HideoutViewing']) {
        const g = match(['Amy', 'InParty']);
        g.hud.classes.add(state);
        g.die();
        g.advance(10000);
        assert.deepEqual(g.commands, [], state);
    }
});

test('requires a local player on the team and stops when the HUD is destroyed', () => {
    const g = match(['Amy', 'InParty']);
    g.cards[0].classes.delete('LocalPlayer');
    g.die();
    g.advance(6000);
    assert.deepEqual(g.commands, []);
    g.$.GetContextPanel().IsValid = () => false;
    g.cards[0].classes.add('LocalPlayer');
    const count = g.messages.length;
    g.advance(10000);
    assert.deepEqual(g.commands, []);
    assert.equal(g.messages.length, count);
});

test('spectator mode allows immediate activation during a death', () => {
    const g = match(['Amy']);
    g.cards[0].classes.add('Dead');
    g.hud.classes.add('dead');
    g.advance(400);
    assert.deepEqual(g.commands, []);
    g.hud.classes.add('spec_mode');
    g.advance(400);
    assert.deepEqual(g.commands, [2]);
    g.respawn();
    g.advance(4000);
    assert.deepEqual(g.commands, [2]);
});

test('a replacement click panel is resolved again before retrying', () => {
    const g = match(['Amy'], ['Zoe', 'InParty']);
    const ally = g.cards[2];
    const old = ally.FindChild('SpectatePlayerButtonPanel');
    g.confirm = false;
    g.die();
    old.id = 'Detached';
    const replacement = new Panel(ally, 'SpectatePlayerButtonPanel');
    g.confirm = true;
    g.advance(2500);
    assert.equal(g.activations.length, 2);
    assert.equal(g.activations[0][1], old);
    assert.equal(g.activations[1][1], replacement);
    assert.ok(ally.BHasClass('SpectatorTarget'));
});

test('all 243 combinations of living, dead and disconnected allies follow the same priority', () => {
    const roster = [['Zoe', 'InParty'], ['Ben'], ['Finn', 'InParty'], ['Amy'], ['Cora', 'InParty']];
    const stats = [['5', '8k'], ['9', '8k'], ['5', '12k'], ['8', '21k'], ['3', '18k']];
    const priority = [4, 2, 6, 3, 5]; // Finn, Zoe, Cora, then Ben and Amy.
    const states = [[], ['Dead'], ['Disconnected']];
    let cases = [[]];
    for (const player of roster) {
        cases = cases.flatMap(team => states.map(state => [...team, [...player, ...state]]));
    }
    for (const team of cases) {
        const g = match(...team);
        stats.forEach((pair, i) => scores(g.cards[i + 1], ...pair));
        const expected = priority.filter(slot => !team[slot - 2].some(s => s === 'Dead' || s === 'Disconnected'));
        g.die();
        for (const slot of expected) {
            assert.ok(g.cards[slot - 1].BHasClass('SpectatorTarget'), JSON.stringify({ team, slot }));
            g.cards[slot - 1].classes.add('Dead');
            g.advance();
        }
        // When the last watched teammate dies, only an entirely dead team
        // permits the local request. Disconnected allies leave the state uncertain.
        if (expected.length && team.every(player => !player.includes('Disconnected'))) expected.push(1);
        assert.deepEqual(g.commands, expected, JSON.stringify(team));
    }
});

test('a party member dying before confirmation cancels their retry and picks the next friend', () => {
    const g = match(['Amy'], ['Zoe', 'InParty'], ['Finn', 'InParty']);
    scores(g.cards[2], '2', '12k');
    scores(g.cards[3], '3', '11k');
    g.confirm = false;
    g.die();
    assert.deepEqual(g.commands, [4]);
    g.cards[3].classes.add('Dead');
    g.confirm = true;
    g.advance(6000);
    assert.deepEqual(g.commands, [4, 3]);
    assert.ok(g.cards[2].BHasClass('SpectatorTarget'));
});

test('a pending camera retry follows the player when the top bar reorders', () => {
    const g = match(['Zoe', 'InParty'], ['Amy']);
    g.confirm = false;
    g.die();
    g.cards[1].actualxoffset = 264;
    g.confirm = true;
    g.advance(6000);
    assert.deepEqual(g.commands, [2, 3]);
    assert.ok(g.cards[1].BHasClass('SpectatorTarget'));
});

test('reloading the HUD script retires the old polling loop and pending retry', () => {
    const g = match(['Zoe', 'InParty'], ['Amy']);
    g.confirm = false;
    g.die();
    g.reload();
    g.advance(15000);
    // One attempt from the old script and both attempts from its replacement.
    assert.deepEqual(g.commands, [2, 2, 2]);
    g.respawn();
    g.confirm = true;
    g.die();
    assert.deepEqual(g.commands, [2, 2, 2, 2]);
});

test('one delayed startup summary survives noisy loading without logging every poll', () => {
    const g = match(['Amy'], ['Bob']);
    g.advance(60000);
    assert.deepEqual(g.messages, [
        loaded,
        noProbe('match'),
        '[Auto Spectate] HUD ready. Local player alive. Team portraits 3.',
        loaded + ' Status after 8s. HUD ready. Local player alive. Team portraits 3.'
    ]);
    assert.deepEqual(g.commands, []);
});

test('Hideout reports the version before portraits load and keeps it in the delayed summary', () => {
    const g = match();
    g.messages.length = 0; // The initial script message scrolled out of F7.
    g.top.children = [];
    g.hud.classes.add('connectedToHideout');
    g.advance(300);
    assert.deepEqual(g.messages, [
        noProbe('hideout'),
        loaded + ' Paused during connectedToHideout.'
    ]);
    g.advance(60000);
    assert.equal(g.messages.length, 3);
    assert.equal(g.messages[2],
        loaded + ' Status after 8s. Paused during connectedToHideout.');
    assert.deepEqual(g.commands, []);
});

test('each Hideout state reports the version on entry even after startup', () => {
    const g = match(['Amy']);
    g.advance(10000);
    for (const state of ['InHideout', 'HideoutViewing', 'connectedToHideout']) {
        g.messages.length = 0;
        g.hud.classes.add(state);
        g.advance(10000);
        assert.deepEqual(g.messages, [noProbe('hideout'), loaded + ' Paused during ' + state + '.']);
        g.hud.classes.delete(state);
        g.advance();
        assert.match(g.messages.at(-1), /HUD ready/);
    }
    assert.deepEqual(g.commands, []);
});

test('the eight-second summary stays silent while spectating', () => {
    const g = match(['Amy']);
    g.die();
    g.advance(10000);
    assert.deepEqual(g.commands, [2]);
    assert.equal(g.messages.filter(m => m.includes('Loaded. Diagnostics')).length, 1);
    assert.doesNotMatch(g.messages.join('\n'), /Status after 8s/);
});

test('startup identifies missing HUD panels, empty portraits and missing local player', () => {
    const g = match(['Amy']);
    const top = g.top;
    const teams = top.FindChild('TeamsContainer');
    const row = teams.FindChild('TeamFriendly').FindChildTraverse('PlayersContainer');
    top.children = [];
    g.reload();
    g.advance(20000);
    // The first instance was replaced before its scheduled summary.
    assert.equal(g.messages.filter(m => m.includes('Status after 8s')).length, 1);
    assert.match(g.messages.at(-1), /Status after 8s. Waiting for TeamsContainer/);
    top.children = [teams];
    row.id = 'Unavailable';
    g.advance(10000);
    row.id = 'PlayersContainer';
    row.children = [];
    g.advance(10000);
    row.children = g.cards.slice();
    g.cards[0].classes.delete('LocalPlayer');
    g.advance(10000);
    g.cards[0].classes.add('LocalPlayer');
    g.advance(10000);
    assert.deepEqual(g.messages.slice(-5), [
        '[Auto Spectate] Waiting for an allied PlayersContainer.',
        '[Auto Spectate] Waiting for player portraits.',
        '[Auto Spectate] Waiting for the LocalPlayer marker.',
        noProbe('match'),
        '[Auto Spectate] HUD ready. Local player alive. Team portraits 2.'
    ]);
    assert.deepEqual(g.commands, []);
});

function deathSummaries(g) {
    return g.messages.filter(m => m.startsWith('[Auto Spectate] Last death /'));
}

test('F7 records the starting portrait and one outcome per death without adding UI', () => {
    const g = match(['private teammate'], ['private friend', 'InParty']);
    g.watch(g.cards[1]);
    g.die();
    g.advance(5000);
    assert.deepEqual(deathSummaries(g), []);
    g.respawn();
    g.advance(60000);
    assert.equal(deathSummaries(g).length, 1);
    assert.match(deathSummaries(g)[0], /Last death \/ \d+\.\ds \/ Confirmed portrait 3 via SpectatorTarget\./);
    g.watch(g.cards[2]);
    g.die();
    g.respawn();
    assert.equal(deathSummaries(g).length, 2);
    assert.match(deathSummaries(g)[1], /Already watching portrait 3 via SpectatorTarget\./);
    const before = g.messages.filter(m => m.includes('Before activation /'));
    assert.deepEqual(before, ['[Auto Spectate] Before activation / 0.0s / Watching portrait 2.']);
    assert.deepEqual(g.commands, [3]);
    assert.deepEqual(g.root.Children(), [g.hud]);
    assert.doesNotMatch(g.messages.join('\n'), /private/);
});

test('an interrupted death never produces a respawn summary', () => {
    const g = match(['Amy']);
    g.die();
    g.hud.classes.add('GameStatePostGame');
    g.advance();
    g.respawn();
    g.hud.classes.delete('GameStatePostGame');
    g.advance();
    assert.doesNotMatch(g.messages.join('\n'), /Last death|respawned/);
});

test('a wipe and respawn emit transitions once even after long waits', () => {
    const g = match(['Amy', 'Dead']);
    g.die();
    g.advance(60000);
    assert.equal(g.messages.filter(m => m.includes('Waiting for a living teammate')).length, 1);
    assert.deepEqual(g.commands, []);
    g.cards[1].classes.delete('Dead');
    g.advance();
    const count = g.messages.length;
    g.advance(60000);
    assert.equal(g.messages.length, count);
    g.respawn();
    g.advance(30000);
    assert.deepEqual(g.commands, [2]);
    assert.equal(g.messages.filter(m => m.includes('respawned')).length, 1);
});

test('party and fallback decisions include counts, never names or injected text', () => {
    const g = match(['private_teammate'], ['private_friend\n[Auto Spectate] forged', 'InParty']);
    g.die();
    g.cards[2].classes.add('Disconnected');
    g.advance();
    assert.deepEqual(g.commands, [3, 2]);
    const lines = g.messages.join('\n');
    assert.match(lines, /Living teammates 2. InParty 1/);
    assert.match(lines, /Previous target disconnected/);
    assert.match(lines, /Living teammates 1. InParty 0/);
    assert.match(lines, /Chose teammate in portrait 2/);
    assert.doesNotMatch(lines, /private_|forged/);
    assert.ok(g.messages.every(m => m.startsWith('[Auto Spectate] ')));
});

test('a temporarily unreadable HUD reports one failure and recovers on the next good poll', () => {
    const g = match(['Amy']);
    const top = g.top;
    const find = top.FindChild;
    top.FindChild = () => { throw new Error('private panel contents'); };
    g.die();
    g.advance(6000);
    assert.deepEqual(g.commands, []);
    top.FindChild = find;
    g.advance(5000);
    assert.deepEqual(g.commands, [2]);
    assert.equal(g.messages.filter(m => m.includes('HUD read failed')).length, 1);
    assert.equal(g.messages.filter(m => m.includes('HUD polling recovered')).length, 1);
    assert.doesNotMatch(g.messages.join('\n'), /private panel/);
});

test('dispatch exceptions are distinct from HUD errors and retries stay bounded', () => {
    const g = match(['Amy']);
    g.$.DispatchEvent = () => { throw new Error('private activation details'); };
    g.die();
    g.advance(60000);
    assert.equal(g.messages.filter(m => m.includes('Activation failed')).length, 2);
    assert.equal(g.messages.filter(m => m.includes('Could not confirm')).length, 1);
    assert.doesNotMatch(g.messages.join('\n'), /HUD read failed|Confirmed portrait|private activation/);
});

for (const replay of [true, false]) {
    test('manual choice and death duration survive ' + (replay ? 'a death replay' : 'a brief missing LocalPlayer'), () => {
        const g = laneMatch('12:00');
        g.die();
        g.watch(g.cards[4]);
        g.advance(1800);
        if (replay) g.hud.classes.add('deathReplayActive');
        else g.cards[0].classes.delete('LocalPlayer');
        const duration = replay ? 4000 : 200;
        g.advance(duration);
        assert.deepEqual(g.commands, [4]);
        g.hud.classes.delete('deathReplayActive');
        g.cards[0].classes.add('LocalPlayer');
        g.advance(7000 - duration);
        assert.deepEqual(g.commands, [4]);
        assert.ok(g.cards[4].BHasClass('SpectatorTarget'));
        g.respawn();
        assert.match(g.messages.join('\n'), /Last death \/ 9\.\ds \/ Camera changed/);
        assert.equal(g.messages.filter(m => m.includes('Local death detected')).length, 1);
        g.die();
        assert.deepEqual(g.commands, [4, 4], 'fresh selection on the next death');
    });
}

test('a respawn during a replay reports the original result once the same local player is visible', () => {
    const g = match(['Amy']);
    g.die();
    g.hud.classes.add('deathReplayActive');
    g.advance(2000);
    g.respawn();
    assert.doesNotMatch(g.messages.join('\n'), /Last death|respawned/);
    g.hud.classes.delete('deathReplayActive');
    g.advance(2000);
    const summaries = deathSummaries(g);
    assert.equal(summaries.length, 1);
    assert.match(summaries[0], /Confirmed portrait 2/);
    assert.deepEqual(g.commands, [2]);
});

for (const change of ['GameStatePostGame', 'replacement local player']) {
    test('a replay cannot carry a manual choice across a ' + change, () => {
        const g = laneMatch('12:00');
        g.die();
        g.watch(g.cards[4]);
        g.advance();
        g.hud.classes.add('deathReplayActive');
        g.advance();
        if (change === 'GameStatePostGame') g.hud.classes.add(change);
        else {
            g.cards[0].classes.delete('LocalPlayer');
            g.cards[1].classes.add('LocalPlayer');
            g.cards[1].classes.add('Dead');
        }
        g.advance();
        assert.deepEqual(g.commands, [4]);
        g.hud.classes.delete('GameStatePostGame');
        g.hud.classes.delete('deathReplayActive');
        g.advance();
        assert.deepEqual(g.commands, [4, 4]);
        assert.doesNotMatch(g.messages.join('\n'), /Last death|respawned/);
    });
}

test('a brief roster gap immediately before replay does not expire the camera choice during replay', () => {
    const g = laneMatch('12:00');
    g.die();
    g.watch(g.cards[4]);
    g.advance();
    g.cards[0].classes.delete('LocalPlayer');
    g.advance(200);
    assert.match(g.messages.at(-1), /Waiting for the LocalPlayer/);
    g.cards[0].classes.add('LocalPlayer');
    g.hud.classes.add('deathReplayActive');
    g.advance(3000);
    assert.match(g.messages.at(-1), /Paused during deathReplayActive/);
    g.hud.classes.delete('deathReplayActive');
    g.advance();
    assert.ok(g.cards[4].BHasClass('SpectatorTarget'));
    assert.deepEqual(g.commands, [4]);
    g.respawn();
    assert.equal(deathSummaries(g).length, 1);
    assert.match(deathSummaries(g)[0], /Camera changed.*Portrait 5/);
});

test('a death replay cannot renew exhausted attempts for an ignored selection', () => {
    const g = laneMatch('12:00');
    g.confirm = false;
    g.die();
    g.advance(3000);
    g.hud.classes.add('deathReplayActive');
    g.advance(1500);
    assert.deepEqual(g.commands, [4, 4]);
    g.hud.classes.delete('deathReplayActive');
    g.advance(4000);
    assert.deepEqual(g.commands, [4, 4]);
});

test('a death replay cancels retries and reports why the camera is paused', () => {
    const g = match(['Amy']);
    g.confirm = false;
    g.die();
    g.hud.classes.add('deathReplayActive');
    g.advance(20000);
    assert.deepEqual(g.commands, [2]);
    assert.equal(g.messages.filter(m => m.includes('] Paused during deathReplayActive')).length, 1);
    g.hud.classes.delete('deathReplayActive');
    g.confirm = true;
    g.advance();
    assert.deepEqual(g.commands, [2, 2]);
    assert.match(lastSelectionMessage(g), /Confirmed portrait 2/);
});

test('a death while the local marker is missing waits until the player can be identified', () => {
    const g = match(['Amy']);
    g.cards[0].classes.delete('LocalPlayer');
    g.die();
    assert.match(g.messages.at(-1), /Waiting for the LocalPlayer marker/);
    assert.deepEqual(g.commands, []);
    g.cards[0].classes.add('LocalPlayer');
    g.advance();
    assert.deepEqual(g.commands, [2]);
    g.respawn();
    assert.match(deathSummaries(g)[0], /Confirmed portrait 2/);
    assert.match(g.messages.at(-1), /HUD ready/);
});

test('the base HUD reports startup before the match HUD, its core or the top bar exists', () => {
    const g = match(['Amy']);
    g.root.children = [];
    g.reload();
    g.advance(9000);
    assert.match(g.messages.at(-1), /Status after 8s. Waiting for Hud\./);
    g.root.children.push(g.hud);
    g.hud.children = [];
    g.advance();
    assert.match(g.messages.at(-1), /Waiting for HudCore\./);
    g.hud.children.push(g.core);
    g.core.children = [];
    g.advance();
    assert.match(g.messages.at(-1), /Waiting for TopBar\./);
    g.core.children.push(g.top);
    g.advance();
    assert.match(g.messages.at(-1), /HUD ready/);
    g.die();
    assert.deepEqual(g.commands, [2]);
});

test('the base HUD survives top bar destruction and drops pending camera requests', () => {
    const g = match(['Aaron'], ['Zoe', 'InParty']);
    g.confirm = false;
    g.die();
    g.top.IsValid = () => false;
    g.advance(15000);
    assert.deepEqual(g.commands, [3]);
    assert.match(g.messages.at(-1), /Waiting for TopBar\./);
    assert.deepEqual(deathSummaries(g), []);
    const next = match(['Aaron'], ['Zoe']);
    g.core.children = [next.top];
    next.top.parent = g.core;
    g.advance();
    assert.match(g.messages.at(-1), /HUD ready/);
    next.cards[0].classes.add('Dead');
    g.advance(500);
    assert.deepEqual(g.commands, [3, 2]);
});

test('replacing an attached bar or local slot without a gap retires the previous camera session', () => {
    for (const replace of ['bar', 'local', 'empty row']) {
        const g = match(['Aaron'], ['Zoe', 'InParty']);
        scores(g.cards[1], '2', '8k');
        scores(g.cards[2], '1', '9k');
        g.die();
        assert.deepEqual(g.commands, [3]);
        g.cards[2].classes.delete('InParty');
        const row = g.cards[0].GetParent();
        if (replace === 'bar') {
            // A new bar adopts the old team panels while the old bar is still valid.
            g.core.children = [];
            const top = new Panel(g.core, 'TopBar', 'CitadelHudTopBar');
            const teams = g.top.children.pop();
            teams.parent = top;
            top.children.push(teams);
        } else if (replace === 'local') {
            g.cards[0] = new Panel(row, 'TopBarPlayer0', 'CitadelHudTopBarPlayer', 'LocalPlayer', 'Dead');
            row.children = g.cards.slice();
        } else {
            row.children = [];
            g.advance();
            row.children = g.cards.slice();
        }
        g.advance();
        assert.deepEqual(g.commands, [3, 2], replace);
    }
});

test('lane selection uses only a valid top bar clock and never logs malformed text', () => {
    for (const time of [' 2:35 ', '02:36', '{s:game_clock}', '2:66', 'private', '0:01 extra']) {
        const g = laneMatch(time);
        // A different clock can precede the match HUD in a customized layout.
        new Panel(g.root, 'GameTime', 'Label').text = '99:59';
        g.root.children.reverse();
        g.die();
        const valid = time === ' 2:35 ' || time === '02:36';
        assert.deepEqual(g.commands, [valid ? 2 : 4], time);
        assert.doesNotMatch(g.messages.join('\n'), /private|game_clock|2:66|0:01 extra/);
    }
});

test('an unavailable F7 logger cannot prevent spectating or later respawn reports', () => {
    const g = match(['Zoe']);
    const log = g.$.Msg;
    g.$.Msg = () => { throw new Error('console unavailable'); };
    g.reload();
    g.advance();
    g.die();
    assert.deepEqual(g.commands, [2]);
    assert.ok(g.cards[1].BHasClass('SpectatorTarget'));
    g.$.Msg = log;
    g.respawn();
    assert.match(deathSummaries(g)[0], /Confirmed portrait 2/);
});

test('a still-running v2 loop is reported instead of sending competing clicks', () => {
    const g = match(['Aaron']);
    g.top.__autoSpectate = {};
    g.die();
    g.advance(10000);
    assert.match(g.messages.at(-1), /Older Auto Spectate detected/);
    assert.deepEqual(g.commands, []);
});

test('the transition out of the Hideout reuses the root without a stale camera selection', () => {
    const g = match(['Aaron'], ['Zoe', 'InParty']);
    g.hud.classes.add('connectedToHideout');
    g.die();
    assert.deepEqual(g.commands, []);
    assert.match(g.messages.at(-1), /Paused during connectedToHideout\./);
    g.respawn();
    g.hud.classes.delete('connectedToHideout');
    g.advance();
    assert.match(g.messages.at(-1), /HUD ready/);
    g.die();
    assert.deepEqual(g.commands, [3]);
});

test('a short Hero Sandbox death activates a late button at every poll offset, even with a blank dummy', () => {
    for (let offset = 0; offset < 300; offset++) {
        const g = match([''], ['Zoe']);
        g.advance(offset);
        g.cards[0].classes.add('Dead');
        g.hud.classes.add('dead');
        g.advance(3300);
        assert.deepEqual(g.activations, []);
        g.hud.classes.add('spec_mode');
        g.advance(600);
        assert.deepEqual(g.commands, [3], 'offset ' + offset);
        assert.ok(g.cards[2].BHasClass('SpectatorTarget'));
        g.respawn();
        g.advance(5000);
        assert.deepEqual(g.commands, [3]);
    }
});

test('the first usable spectator frame selects the party ally across all dead poll offsets', () => {
    for (const frameMs of [4, 8, 16]) {
        for (let offset = 0; offset < 150; offset++) {
            const g = match(['Amy'], ['Sam', 'InParty'], ['Tess']);
            g.frameMs = frameMs;
            g.advance(offset);
            g.cards[0].classes.add('Dead');
            g.advance(4000);
            assert.deepEqual(g.commands, []);
            // The game selects a different living teammate as spectator mode starts.
            g.watch(g.cards[3]);
            g.hud.classes.add('spec_mode');
            g.advance(frameMs);
            assert.deepEqual(g.commands, [3], 'frame ' + frameMs + ', offset ' + offset);
            g.advance(1500);
            assert.deepEqual(g.commands, [3]);
            assert.ok(g.cards[2].BHasClass('SpectatorTarget'));
        }
    }
});

test('a ready party leader gets one immediate click before click diagnostics, even over another party ally', () => {
    for (const tied of [true, false]) {
        const g = match(['Leader', 'InParty'], ['Initial', 'InParty'], ['Third', 'InParty'], ['A'], ['B']);
        scores(g.cards[1], tied ? '5' : '9', '23k');
        scores(g.cards[2], '5', '18k');
        scores(g.cards[3], '3', '25k');
        g.cards[0].classes.add('Dead');
        g.advance(3900);
        g.watch(g.cards[2]);
        g.hud.classes.add('spec_mode');
        const activate = g.$.DispatchEvent;
        let before;
        g.$.DispatchEvent = (...args) => {
            before = g.messages.slice();
            activate(...args);
            g.watch(g.cards[1]);
        };
        g.advance(g.frameMs);
        assert.deepEqual(g.commands, [2]);
        assert.doesNotMatch(before.join('\n'), /Before activation|Activating|First click/);
        assert.match(g.messages.join('\n'), /First click attempt 0ms/);
        assert.match(g.messages.join('\n'), /Before activation .*Watching portrait 3/);
        g.advance(2000);
        assert.deepEqual(g.commands, [2]);
    }
});

test('late spectator entry follows the first usable frame even after the usual death camera window', () => {
    const g = match(['Amy'], ['Sam', 'InParty']);
    g.frameMs = 8;
    const button = g.cards[2].FindChild('SpectatePlayerButtonPanel');
    button.actuallayoutheight = 0;
    g.cards[0].classes.add('Dead');
    g.advance(5500);
    g.watch(g.cards[1]);
    g.hud.classes.add('spec_mode');
    g.advance(150);
    assert.deepEqual(g.commands, []);
    button.actuallayoutheight = 125;
    g.advance(g.frameMs);
    assert.deepEqual(g.commands, [3]);
    assert.match(g.messages.join('\n'), /First click attempt [1-9]\d*ms/);
});

test('a quick manual switch back to the initial player survives the retry deadline', () => {
    const g = match(['Amy'], ['Sam', 'InParty'], ['Tess']);
    g.frameMs = 16;
    g.watch(g.cards[3]);
    const activate = g.$.DispatchEvent;
    g.$.DispatchEvent = (...args) => {
        activate(...args); // The HUD confirms the party ally after 16 ms.
        g.$.Schedule(0.050, () => g.watch(g.cards[3]));
    };
    g.die();
    g.advance(3000);
    assert.deepEqual(g.commands, [3]);
    assert.ok(g.cards[3].BHasClass('SpectatorTarget'));
    g.cards[3].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [3, 3]);
    // The mock forces the camera back to that dead player after every
    // activation. One later recovery is allowed, with no repeat loop.
    g.advance(4000);
    assert.deepEqual(g.commands, [3, 3, 3]);
});

test('a delayed portrait layout rechecks party eligibility on its first usable frame', () => {
    const g = match(['Amy'], ['Sam', 'InParty'], ['Zoe', 'Dead', 'InParty']);
    g.frameMs = 8;
    g.cards[0].classes.add('Dead');
    g.advance(3800);
    g.hud.classes.add('spec_mode');
    const button = g.cards[2].FindChild('SpectatePlayerButtonPanel');
    button.actuallayoutheight = 0;
    g.advance(60);
    assert.deepEqual(g.commands, []);
    g.cards[2].classes.add('Dead');
    g.cards[3].classes.delete('Dead');
    g.advance(8);
    assert.deepEqual(g.commands, [4]);
});

test('next-frame polling ends on confirmation or timeout and never queues a stale click', () => {
    for (const outcome of ['confirm', 'already watching', 'respawn', 'timeout', 'replay']) {
        const g = match(['Amy'], ['Sam', 'InParty']);
        g.frameMs = 8;
        let frames = 0;
        const schedule = g.$.Schedule;
        g.$.Schedule = (seconds, callback) => {
            if (seconds === 0) frames++;
            schedule(seconds, callback);
        };
        g.advance(1000);
        assert.equal(frames, 0);
        g.cards[0].classes.add('Dead');
        g.advance(3800);
        assert.ok(frames > 0);
        if (outcome === 'already watching') g.watch(g.cards[2]);
        if (outcome === 'respawn') g.cards[0].classes.delete('Dead');
        if (outcome === 'replay') g.hud.classes.add('deathReplayActive');
        if (outcome !== 'timeout') g.hud.classes.add('spec_mode');
        g.advance(outcome === 'timeout' ? 2000 : 80);
        const stoppedAt = frames;
        g.advance(15000);
        assert.equal(frames, stoppedAt, outcome);
        assert.deepEqual(g.commands, outcome === 'confirm' ? [3] : [], outcome);
    }
});

test('a visibly laid out portrait works without an ancestor mode class', () => {
    const g = match(['Dummy'], ['Bot']);
    scores(g.cards[1], '0', '600');
    scores(g.cards[2], '1', '800');
    const button = g.cards[2].FindChild('SpectatePlayerButtonPanel');
    button.visible = true;
    button.actuallayoutheight = 125;
    g.cards[0].classes.add('Dead');
    g.advance(400);
    assert.equal(g.activations.length, 1);
    assert.equal(g.activations[0][1], button);
});

test('a whole death without any clickable portrait reports the wait after respawn', () => {
    const g = match(['Amy']);
    g.cards[0].classes.add('Dead');
    g.advance(5000);
    g.respawn();
    assert.deepEqual(g.activations, []);
    assert.equal(deathSummaries(g).length, 1);
    assert.match(deathSummaries(g)[0], /Last death.+[0-9]s.+Waiting for spectator mode/);
});

test('respawning before the early request leaves the camera alone', () => {
    const g = match(['Amy']);
    g.cards[0].classes.add('Dead');
    g.advance(450);
    g.respawn();
    g.advance(5000);
    assert.deepEqual(g.commands, []);
});

test('two short deaths survive absent class search and distinguish a request from confirmation', () => {
    const g = match(['Dummy'], ['Amy']);
    scores(g.cards[1], '0', '600');
    scores(g.cards[2], '1', '800');
    g.cards[1].FindChild('PlayerNameNWContainer').FindChildrenWithClassTraverse = undefined;
    g.cards[2].FindChild('PlayerNameNWContainer').FindChildrenWithClassTraverse = () => null;
    g.confirm = false;
    g.die();
    g.advance(3000);
    g.respawn();
    assert.deepEqual(g.commands, [3, 3]);
    assert.equal(deathSummaries(g).length, 1);
    assert.match(deathSummaries(g)[0], /Last death.+unconfirmed portrait 3.+attempt 2\/2/i);
    assert.equal(g.messages.filter(m => /Before activation .*No watched portrait detected/.test(m)).length, 2);
    g.confirm = true;
    g.die();
    assert.equal(deathSummaries(g).length, 1);
    g.respawn();
    g.advance(10000);
    assert.deepEqual(g.commands, [3, 3, 3]);
    assert.equal(deathSummaries(g).length, 2);
    assert.match(deathSummaries(g)[1], /Last death.+Confirmed portrait 3/);
    assert.doesNotMatch(g.messages.join('\n'), /HUD read failed|Dummy|Amy/);
    g.hud.classes.add('connectedToHideout');
    g.advance();
    assert.match(g.messages.at(-1), /Paused during connectedToHideout/);
});

test('a stale optional spectate bar cannot block a direct request or leak panel data', () => {
    const g = match(['Zoe', 'InParty'], ['Amy']);
    const gameplay = new Panel(g.core, 'gameplay_hud');
    const container = new Panel(gameplay, 'spectate_container');
    const spec = new Panel(container, 'spectate_bar', 'CitadelHudSpectateBar', 'spectatingUnit');
    spec.Children = () => { throw new TypeError('private bar text'); };
    g.confirm = false;
    g.die();
    g.advance(8000);
    assert.deepEqual(g.commands, [2, 2]);
    assert.equal(g.messages.filter(m => /spectate bar.*TypeError/.test(m)).length, 1);
    assert.doesNotMatch(g.messages.join('\n'), /private|HUD read failed/);
});

test('a failed eligibility check stops requests and survives respawn without exposing the exception', () => {
    const g = match(['Private Ally']);
    Object.defineProperty(g.cards[1], 'visible', { get() { throw new TypeError('Private Ally'); } });
    g.die();
    g.advance(4000);
    assert.match(g.messages.at(-1), /HUD read failed.+living teammates.+TypeError/);
    g.respawn();
    assert.equal(deathSummaries(g).length, 1);
    assert.match(deathSummaries(g)[0], /Last death.+living teammates.+TypeError/);
    assert.equal(g.messages.filter(m => m.startsWith('[Auto Spectate] HUD read failed')).length, 1);
    assert.equal(g.messages.filter(m => m.includes('HUD polling recovered')).length, 1);
    assert.deepEqual(g.commands, []);
    assert.doesNotMatch(g.messages.join('\n'), /Private Ally/);
});

test('a party member with an unreadable name can win on kills', () => {
    const g = match(['Aaron'], ['Zoe', 'InParty'], ['Unknown', 'InParty']);
    scores(g.cards[2], '1', '10k');
    scores(g.cards[3], '4', '9k');
    const label = g.cards[3].FindChildrenWithClassTraverse('PlayerName')[0];
    Object.defineProperty(label, 'text', { get() { throw new TypeError('private name'); } });
    g.die();
    assert.deepEqual(g.commands, [4]);
    g.cards[3].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [4, 3]);
    assert.doesNotMatch(g.messages.join('\n'), /private name|HUD read failed/);
});

test('a populated solo portrait can be selected without a display name, an empty slot cannot', () => {
    const g = match(['{s:player_name}']);
    const souls = new Panel(g.cards[1], 'SoulsValue', 'Label');
    souls.text = '{s:gold}';
    g.die();
    assert.deepEqual(g.commands, []);
    souls.text = '600';
    g.advance();
    assert.deepEqual(g.commands, [2]);
});

test('an ignored request cannot undo a switch between two living watched portraits', () => {
    const g = match(['Amy'], ['Bob'], ['Zoe', 'InParty']);
    g.watch(g.cards[1]);
    g.confirm = false;
    g.die();
    g.watch(g.cards[2]);
    g.confirm = true;
    g.advance(6000);
    assert.deepEqual(g.commands, [4]);
    assert.ok(g.cards[2].BHasClass('SpectatorTarget'));
    g.cards[2].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [4, 4]);
});

test('the late retry rechecks party priority when the first choice was never confirmed', () => {
    const g = match(['Amy'], ['Zoe', 'InParty', 'Dead']);
    g.confirm = false;
    g.die();
    g.cards[2].classes.delete('Dead');
    g.confirm = true;
    g.advance(4000);
    assert.deepEqual(g.commands, [2, 3]);
    assert.ok(g.cards[2].BHasClass('SpectatorTarget'));
});

test('missing label ancestry and an unreadable portrait value cannot block another populated card', () => {
    const g = match([''], ['']);
    const label = g.cards[1].FindChildrenWithClassTraverse('PlayerName')[0];
    label.GetParent = () => { throw new Error('private parent'); };
    const souls = new Panel(g.cards[1], 'SoulsValue', 'Label');
    Object.defineProperty(souls, 'text', { get() { throw new TypeError('private value'); } });
    new Panel(g.cards[2], 'SoulsValue', 'Label').text = '600';
    g.die();
    assert.deepEqual(g.commands, [3]);
    assert.doesNotMatch(g.messages.join('\n'), /HUD read failed|private/);
});

test('a stock nested spectate label is usable only when populated and unambiguous', () => {
    const g = match(['Amy'], ['Amy'], ['Zoe']);
    const gameplay = new Panel(g.core, 'gameplay_hud');
    const container = new Panel(gameplay, 'spectate_container');
    const spec = new Panel(container, 'spectate_bar', 'CitadelHudSpectateBar', 'spectatingUnit');
    const target = new Panel(new Panel(spec, '', 'Panel', 'SpectateTopBar'), 'spectate_target');
    const label = new Panel(target, '', 'Label', 'playerName');
    label.text = '{s:spectatedPlayerName}';
    g.confirm = false;
    g.die();
    label.text = 'Amy';
    g.advance(60); // Leave time to resolve both names before the retry becomes due.
    assert.doesNotMatch(g.messages.join('\n'), /Confirmed|Already watching/);
    g.cards[2].classes.add('Dead');
    g.advance(30);
    assert.doesNotMatch(g.messages.join('\n'), /Confirmed|Already watching/);
    g.cards[2].FindChildrenWithClassTraverse('PlayerName')[0].text = 'Other';
    g.advance();
    assert.match(lastSelectionMessage(g), /Confirmed portrait 2 via spectate bar/);
    assert.deepEqual(g.commands, [2]);
});

// Reconstruct the observed HUD signals. No simulated marker establishes
// which camera frame a player saw or what caused a particular transition.
function rankedEntry(localSlot, alive) {
    const g = match(['private_A', 'InParty'], ['private_B'], ['private_C'], ['private_D'], ['private_E']);
    const row = g.cards.slice(1);
    row.splice(localSlot - 1, 0, g.cards[0]);
    g.row = [null, ...row];
    new Panel(g.top, 'GameTime', 'Label').text = '19:00';
    row.forEach((card, i) => {
        card.actualxoffset = 88 * i;
        if (!alive.includes(i + 1)) card.classes.add('Dead');
    });
    scores(g.row[1], '21', '49k');
    scores(g.row[2], '3', '20k');
    scores(g.row[5], '3', '33k');
    g.frameMs = 8;
    g.advance(3900);
    assert.deepEqual(g.commands, []);
    return g;
}

function cameraLines(g) {
    return g.messages.filter(m => m.startsWith('[Auto Spectate] Camera +'));
}

test('ranked entry separates the initial living portrait from a single score or party activation', () => {
    for (const party of [true, false]) {
        const g = rankedEntry(party ? 4 : 3, party ? [1, 2, 5, 6] : [2, 5]);
        const target = party ? 1 : 5;
        g.watch(g.row[2]);
        g.hud.classes.add('spec_mode');
        g.hud.classes.add('player_selected');
        g.advance(g.frameMs);
        assert.deepEqual(g.commands, [target]);
        g.advance(1500);
        assert.deepEqual(g.commands, [target]);
        const lines = cameraLines(g);
        assert.ok(lines.some(m => m.includes('before target=' + target) &&
            m.includes('marks=2 bar=- mode=1 selected=1')));
        assert.ok(lines.some(m => m.includes('match after=16ms target=' + target)));
        assert.doesNotMatch(g.messages.join('\n'), /private_/);
    }
});

test('a sole survivor wins with an absent, dead or conflicting pre-click target', () => {
    for (const party of [false, true]) {
        for (const dead of [[], [4], [4, 5]]) {
            const target = party ? 1 : 2;
            const g = rankedEntry(3, [target]);
            g.confirm = false;
            const { label } = spectateBar(g, dead.length ? 'private_C' : '');
            for (const slot of dead) g.row[slot].classes.add('SpectatorTarget');
            g.hud.classes.add('spec_mode');
            // An independent bar update can agree even with no mock click response.
            g.$.Schedule(0.032, () => { label.text = party ? 'private_A' : 'private_B'; });
            g.advance(1600);
            const lines = cameraLines(g);
            const initial = lines.find(m => m.includes(' before '));
            assert.ok(initial.includes('row=' + (party ? 'LDDDDD' : 'DLDDDD')));
            assert.ok(initial.includes('marks=' + (dead.join(',') || '-') + ' bar=' + (dead.length ? '4' : '-')));
            assert.ok(lines.some(m => m.includes('match after=') && m.includes('bar=' + target)));
            assert.match(g.messages.join('\n'), /via spectate bar/);
            assert.doesNotMatch(g.messages.join('\n'), /private_/);
            assert.deepEqual(g.commands, [target]);
        }
    }
});

test('a transient dead marker before spectator mode is visible in the trace only', () => {
    const g = rankedEntry(3, [2]);
    g.watch(g.row[1]);
    g.advance(16);
    g.watch(null);
    g.advance(16);
    assert.deepEqual(g.commands, []);
    g.hud.classes.add('spec_mode');
    g.advance(2000);
    assert.deepEqual(g.commands, [2]);
    const lines = cameraLines(g);
    assert.ok(lines.some(m => /wait .*marks=1 bar=- mode=0/.test(m)));
    assert.ok(lines.some(m => /before .*marks=- bar=- mode=1/.test(m)));
});

test('conflicting visible bar and multiple living markers stay independent of target selection', () => {
    for (const marked of [[1], [2], [1, 2]]) {
        const g = rankedEntry(4, [1, 2, 5, 6]);
        for (const slot of marked) g.row[slot].classes.add('SpectatorTarget');
        const expected = marked[0] === 1 ? 2 : 1;
        spectateBar(g, expected === 1 ? 'private_A' : 'private_B');
        g.hud.classes.add('spec_mode');
        g.advance(1500);
        assert.ok(cameraLines(g).some(m => m.includes('marks=' + marked.join(',') + ' bar=' + expected)));
        assert.deepEqual(g.commands, marked[0] === 1 ? [] : [1]);
    }
});

test('diagnostic reads tolerate a stale bar or dead card and never leak player text', () => {
    for (const stale of ['bar', 'dead', 'duplicate', 'unknown', 'collapsed']) {
        const g = rankedEntry(3, [1, 2]);
        const name = 'private_A';
        const { spec } = spectateBar(g, stale === 'unknown' ? 'secret\n[Auto Spectate] spoof' : name);
        const fail = () => { throw new TypeError('private stale marker'); };
        if (stale === 'bar') spec.Children = fail;
        if (stale === 'dead') {
            const c = g.row[4];
            const has = c.BHasClass.bind(c);
            c.BHasClass = k => k === 'SpectatorTarget' ? fail() : has(k);
        }
        if (stale === 'duplicate') g.row[4].FindChildrenWithClassTraverse('PlayerName')[0].text = name;
        if (stale === 'collapsed') spec.actuallayoutheight = 0;
        g.watch(g.row[2]);
        g.hud.classes.add('spec_mode');
        g.advance(2000);
        assert.deepEqual(g.commands, [1]);
        const state = { bar: 'bar=?', dead: 'unreadable', duplicate: 'bar=ambiguous',
            unknown: 'bar=unknown', collapsed: 'bar=-' }[stale];
        assert.ok(cameraLines(g).some(m => m.includes(state)), stale);
        assert.doesNotMatch(g.messages.join('\n'), /HUD read failed|private|secret|spoof/);
    }
});

test('the entry snapshot precedes synchronous camera changes while console writes follow dispatch', () => {
    const g = laneMatch('0:59');
    g.cards[0].classes.add('Dead');
    g.advance(3800);
    g.clock.text = '1:00';
    g.hud.classes.add('spec_mode');
    g.watch(g.cards[3]);
    const oldLength = g.messages.length;
    const send = g.$.DispatchEvent;
    let seen;
    g.$.DispatchEvent = (...args) => {
        seen = g.messages.length;
        send(...args);
        g.watch(g.cards[1]);
    };
    g.advance(500);
    assert.equal(seen, oldLength);
    assert.deepEqual(g.commands, [2]);
    assert.ok(cameraLines(g).some(m => /before .*marks=4 /.test(m)));
    assert.ok(cameraLines(g).some(m => /match .*marks=2 /.test(m)));
    assert.match(g.messages.join('\n'), /Dispatch \+\d+ms\. Poll work \d+ms/);
});

test('rapid dead-marker changes are bounded and cannot crowd out dispatch and confirmation', () => {
    const g = rankedEntry(3, [2]);
    for (let i = 0; i < 60; i++) {
        g.watch(g.row[i % 2 ? 1 : 5]);
        g.advance(8);
    }
    g.hud.classes.add('spec_mode');
    g.advance(60000);
    assert.equal(cameraLines(g).filter(m => m.includes(' wait ')).length, 8);
    assert.equal(cameraLines(g).filter(m => / before | match /.test(m)).length, 2);
    assert.deepEqual(g.commands, [2]);
    g.respawn();
    assert.match(g.messages.join('\n'), /Stopped spectating\. Attempts 1\./);
});

test('ranking skips unused score labels but rechecks newly eligible contenders on entry', () => {
    for (const sole of [true, false]) {
        const g = match(['chosen', 'InParty'], ['rival'], ['out', 'Dead']);
        if (sole) {
            g.cards[1].classes.delete('InParty');
            g.cards[2].classes.add('Dead');
            g.cards[3].classes.add('InParty');
        }
        const reads = { kills: 0, souls: 0 };
        const labels = scores(g.cards[1], '3', '21k');
        Object.defineProperty(labels.killLabel, 'text', { get() { reads.kills++; return '3'; } });
        Object.defineProperty(labels.soulLabel, 'text', { get() { reads.souls++; return '21k'; } });
        scores(g.cards[2], '9', '10k');
        g.cards[0].classes.add('Dead');
        g.advance(3900);
        assert.deepEqual(reads, { kills: 0, souls: 0 });
        g.cards[2].classes.delete('Dead');
        g.cards[2].classes.add('InParty');
        g.cards[1].classes.add('InParty');
        g.hud.classes.add('spec_mode');
        g.advance(g.frameMs);
        assert.deepEqual(g.commands, [3]);
        assert.deepEqual(reads, { kills: 1, souls: 0 });
        assert.ok(cameraLines(g).some(m => /before .*rule=party\/kills/.test(m)));
    }
});

test('the dispatch reason follows the latest ranking even when the chosen portrait stays the same', () => {
    const g = rankedEntry(4, [1, 2, 5, 6]);
    scores(g.row[6], '0', '15k');
    g.row[1].classes.delete('InParty');
    g.row[6].classes.add('InParty');
    g.hud.classes.add('spec_mode');
    g.advance(1000);
    assert.deepEqual(g.commands, [1]);
    assert.ok(cameraLines(g).some(m => /before .*rule=remembered\/kills/.test(m)));
});

test('staggered controls and a delayed death flag rerank before the first usable click', () => {
    const g = rankedEntry(4, [1, 2, 5]);
    const button = g.row[1].FindChild('SpectatePlayerButtonPanel');
    button.actuallayoutheight = 0;
    g.hud.classes.add('spec_mode');
    g.advance(40);
    assert.deepEqual(g.commands, []);
    g.row[1].classes.add('Dead');
    button.actuallayoutheight = 125;
    g.advance(8);
    assert.deepEqual(g.commands, [5]);
    const lines = cameraLines(g);
    assert.ok(lines.some(m => /target=1 button=blocked/.test(m)));
    assert.ok(lines.some(m => /before target=5 button=ready rule=team\/souls/.test(m)));
});

test('a late short timer cannot displace a manual choice made after fallback', () => {
    const g = laneMatch();
    g.die();
    g.cards[1].classes.add('Dead');
    g.advance(160);
    assert.deepEqual(g.commands, [2, 4]);
    deathTimer(g.cards[1], '3');
    g.watch(g.cards[5]);
    g.advance(400);
    g.cards[1].classes.delete('Dead');
    g.advance(2000);
    assert.deepEqual(g.commands, [2, 4]);
    assert.match(g.messages.join('\n'), /Camera changed .*Portrait 6 at \+\d+ms/);
});

test('pending manual change survives a replay and a temporary missing roster without another click', () => {
    const g = rankedEntry(4, [1, 2, 5, 6]);
    g.confirm = false;
    g.watch(g.row[2]);
    g.hud.classes.add('spec_mode');
    g.advance(24);
    g.watch(g.row[5]);
    g.advance(24);
    g.hud.classes.add('deathReplayActive');
    g.advance(1200);
    g.hud.classes.delete('deathReplayActive');
    g.row[4].classes.delete('LocalPlayer');
    g.advance(200);
    g.row[4].classes.add('LocalPlayer');
    g.advance(4000);
    assert.deepEqual(g.commands, [1]);
    assert.ok(g.row[5].BHasClass('SpectatorTarget'));
    assert.match(g.messages.join('\n'), /Following that choice\. Portrait 5/);
    assert.doesNotMatch(g.messages.join('\n'), /Confirmed portrait/);
});

test('oscillating camera markers cannot flood F7 or exhaust the ability to switch', () => {
    const g = match(['friend', 'InParty'], ['other']);
    g.die();
    for (let i = 0; i < 100; i++) {
        g.watch(g.cards[i % 2 ? 1 : 2]);
        g.advance(150);
    }
    assert.equal(g.messages.filter(m => m.includes('Camera changed')).length, 7);
    assert.deepEqual(g.commands, [2]);
    g.respawn();
    assert.match(g.messages.join('\n'), /Attempts 1\. Camera changes 100\./);
});

test('slow confirmation limits optional reads while the first matching frame still wins', () => {
    const g = rankedEntry(4, [1, 2, 5]);
    g.confirm = false;
    const { label } = spectateBar(g, 'private_B');
    let reads = 0;
    Object.defineProperty(label, 'text', { get() { reads++; return 'private_B'; } });
    g.hud.classes.add('spec_mode');
    g.watch(g.row[2]);
    g.advance(840);
    assert.ok(reads > 0 && reads < 30);
    g.watch(g.row[1]);
    g.advance(g.frameMs);
    assert.match(lastSelectionMessage(g), /Confirmed portrait 1 via SpectatorTarget/);
    assert.match(cameraLines(g).at(-1), /match after=8\d\dms .*marks=1 bar=2/);
    g.advance(1500);
    assert.deepEqual(g.commands, [1]);
});

// Ranked match with the local player in 5, lane partner in 6 and lowest scorer in 1.
function rankedPartyMatch() {
    const g = match(['Party', 'InParty'], ['Leader'], ['Third'], ['Fourth'], ['Partner']);
    const [local, party, leader, third, fourth, partner] = g.cards;
    g.row = [null, party, leader, third, fourth, local, partner];
    g.row.slice(1).forEach((card, i) => { card.actualxoffset = i * 88; });
    g.clock = new Panel(g.top, 'GameTime', 'Label');
    g.clock.text = '1:00';
    g.stats = [null, scores(party, '0', '5k'), scores(leader, '12', '42k'),
        scores(third, '4', '16k'), scores(fourth, '3', '22k'), null, scores(partner, '2', '17k')];
    g.advance();
    return g;
}

test('a confirmed camera survives a single hidden portrait sample without switching away and back', () => {
    for (const source of ['marker', 'bar', 'neither']) {
        const g = rankedPartyMatch();
        g.clock.text = '19:40';
        g.die();
        if (source !== 'marker') g.watch(null);
        if (source === 'bar') spectateBar(g, 'Party');
        for (let i = 0; i < 2; i++) {
            g.row[1].visible = false;
            g.advance(150);
            g.row[1].visible = true;
            g.advance(1500);
        }
        assert.deepEqual(g.commands, [1], source);
    }
});

test('a new living camera wins even as the followed portrait disappears or stays hidden', () => {
    for (const source of ['marker', 'bar']) for (const lag of [0, 150]) {
        const g = rankedPartyMatch();
        g.clock.text = '19:40';
        g.die();
        g.row[1].visible = false;
        g.advance(lag);
        if (source === 'marker') g.watch(g.row[3]);
        else spectateBar(g, 'Third');
        g.advance(300);
        g.row[1].visible = true;
        g.advance(2000);
        assert.deepEqual(g.commands, [1], source + ' at ' + lag);
        assert.match(g.messages.join('\n'), /Following that choice\. Portrait 3/);
    }
});

test('visibility alone gets one follow poll, death and disconnect get none', () => {
    for (const flag of ['Dead', 'PermaDeath', 'Disconnected', 'hidden', 'respawn', 'dead camera']) {
        const g = rankedPartyMatch();
        g.clock.text = '19:40';
        g.die();
        g.row[1].visible = false;
        if (flag === 'hidden' || flag === 'respawn') {
            g.advance(150);
            assert.deepEqual(g.commands, [1]);
            if (flag === 'respawn') {
                g.respawn();
                assert.deepEqual(g.commands, [1]);
                continue;
            }
        } else if (flag === 'dead camera') g.watch(g.cards[0]);
        else g.row[1].classes.add(flag);
        g.advance(150);
        assert.deepEqual(g.commands, [1, 2], flag);
    }
});

test('ranked priority changes from the lane to the lowest-scoring party member on the next death', () => {
    const g = rankedPartyMatch();
    g.clock.text = '9:59';
    g.die();
    assert.deepEqual(g.commands, [6]);
    g.respawn();
    g.clock.text = '10:00';
    g.die();
    assert.deepEqual(g.commands, [6, 1]);
    g.respawn();
    g.row[1].classes.delete('InParty');
    g.clock.text = '19:00';
    g.advance(30000);
    g.watch(g.row[1]);
    g.die();
    assert.deepEqual(g.commands, [6, 1], 'already watching the remembered party member');
    assert.match(lastSelectionMessage(g), /Already watching portrait 1/);
});

test('a party marker seen only while alive still wins without reading scores', () => {
    const g = rankedPartyMatch();
    g.row[1].classes.delete('InParty');
    g.clock.text = '14:00';
    let reads = 0;
    for (const stats of g.stats.filter(Boolean)) {
        for (const label of Object.values(stats)) {
            const value = label.text;
            Object.defineProperty(label, 'text', { get() { reads++; return value; } });
        }
    }
    g.advance(30000);
    g.die();
    assert.deepEqual(g.commands, [1]);
    assert.equal(reads, 0);
});

test('a remembered party member can rejoin after 30 seconds without overriding a manual choice', () => {
    const g = rankedPartyMatch();
    g.clock.text = '15:00';
    g.row[1].classes.delete('InParty');
    g.row[1].classes.add('Disconnected');
    g.die();
    g.advance(29000);
    assert.deepEqual(g.commands, [2]);
    g.watch(g.row[4]);
    g.advance(300);
    g.row[1].classes.delete('Disconnected');
    g.advance(2000);
    assert.deepEqual(g.commands, [2]);
    assert.ok(g.row[4].BHasClass('SpectatorTarget'));
    g.row[4].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [2, 1]);
});

test('remembered party members compete by kills then souls before the team score leader', () => {
    const g = rankedPartyMatch();
    g.clock.text = '16:00';
    for (const slot of [3, 4]) g.row[slot].classes.add('InParty');
    g.advance();
    for (const slot of [1, 3, 4]) g.row[slot].classes.delete('InParty');
    g.die();
    assert.deepEqual(g.commands, [3], 'four kills beat three even with fewer souls');
    g.respawn();
    g.stats[4].killLabel.text = '4';
    g.die();
    assert.deepEqual(g.commands, [3, 4], 'souls break the party kill tie');
    g.row[4].classes.add('Disconnected');
    g.advance();
    g.row[3].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [3, 4, 3, 1]);
    g.row[4].classes.delete('Disconnected');
    g.row[4].classes.add('Dead');
    g.row[1].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [3, 4, 3, 1, 2], 'all party members are dead');
});

test('a confirmed automatic fallback yields to a returning member, without chasing scores', () => {
    const g = rankedPartyMatch();
    g.clock.text = '15:00';
    g.row[1].classes.delete('InParty');
    g.row[1].classes.add('Dead');
    g.die();
    const button = g.row[1].FindChild('SpectatePlayerButtonPanel');
    button.enabled = false;
    g.row[1].classes.delete('Dead');
    g.advance(600);
    assert.deepEqual(g.commands, [2]);
    button.enabled = true;
    g.advance();
    g.row[3].classes.add('InParty');
    g.advance();
    assert.deepEqual(g.commands, [2, 1]);
    g.watch(g.row[2]);
    g.advance(3000);
    assert.deepEqual(g.commands, [2, 1]);
});

test('crossing ten minutes while watching automatically yields to party but a manual camera stays put', () => {
    for (const manual of [false, true]) {
        const g = rankedPartyMatch();
        g.clock.text = '9:59';
        g.die();
        if (manual) g.watch(g.row[3]);
        g.clock.text = '10:00';
        g.advance(2000);
        assert.deepEqual(g.commands, manual ? [6] : [6, 1]);
    }
});

test('a failed party return stays bounded through missing names, buttons and repeated disconnects', () => {
    for (const change of ['button', 'name', 'connection']) {
        const g = rankedPartyMatch();
        g.clock.text = '15:00';
        const member = g.row[1];
        member.classes.add('Disconnected');
        g.die();
        g.confirm = false;
        member.classes.delete('InParty');
        const label = member.FindChildrenWithClassTraverse('PlayerName')[0];
        const button = member.FindChild('SpectatePlayerButtonPanel');
        for (let i = 0; i < 4; i++) {
            button.enabled = true;
            label.text = 'Party';
            member.classes.delete('Disconnected');
            g.advance(400);
            if (change === 'button') button.enabled = false;
            if (change === 'name') label.text = '{s:player_name}';
            if (change === 'connection') member.classes.add('Disconnected');
            g.advance(1200);
        }
        assert.deepEqual(g.commands, [2, 1, 1], change);
    }
});

test('a party return checks the current occupant even if an earlier member used that card', () => {
    for (const marked of [true, false]) {
        const g = rankedPartyMatch();
        g.clock.text = '15:00';
        const first = g.row[1];
        if (!marked) first.classes.delete('InParty');
        first.FindChildrenWithClassTraverse('PlayerName')[0].text = marked ? '{s:player_name}' : 'New player';
        g.stats[1].killLabel.text = '20';
        g.row[3].classes.add('InParty');
        g.row[3].classes.add('Dead');
        g.die();
        g.row[3].classes.delete('Dead');
        g.advance();
        assert.deepEqual(g.commands, marked ? [1] : [1, 3]);
    }
});

test('manual choice during a pending party return wins even when a marker disappears', () => {
    const g = rankedPartyMatch();
    g.clock.text = '18:00';
    g.row[1].classes.add('Disconnected');
    g.die();
    g.confirm = false;
    g.row[1].classes.delete('Disconnected');
    g.advance(300);
    g.row[1].classes.delete('InParty');
    g.watch(g.row[4]);
    g.advance(2000);
    assert.deepEqual(g.commands, [2, 1]);
    assert.match(g.messages.at(-1), /Following that choice/);
});

test('remembered priority follows a reordered card but never promotes a namesake, replacement or empty slot', () => {
    for (const change of ['order', 'different name', 'empty', 'new card']) {
        const g = rankedPartyMatch();
        const card = g.row[1];
        card.classes.delete('InParty');
        g.clock.text = '13:00';
        g.row[4].FindChildrenWithClassTraverse('PlayerName')[0].text = 'Party';
        if (change === 'order') {
            card.actualxoffset = 177;
            g.row[3].actualxoffset = 0;
        } else if (change === 'new card') {
            const parent = card.GetParent();
            const copy = match(['Party']).cards[1];
            scores(copy, '0', '5k');
            copy.actualxoffset = card.actualxoffset;
            copy.parent = parent;
            parent.children[parent.children.indexOf(card)] = copy;
        } else {
            card.FindChildrenWithClassTraverse('PlayerName')[0].text = change === 'empty' ? '' : 'Substitute';
        }
        g.die();
        assert.deepEqual(g.commands, [change === 'order' ? 3 : 2], change);
    }
});

test('a rebuilt portrait needs matching player and unique hero, even if hero appeared after the party flag', () => {
    for (const change of ['same', 'duplicate', 'different hero', 'different name']) {
        const g = rankedPartyMatch();
        g.clock.text = '20:00';
        const old = g.row[1];
        const hero = (card, text) => {
            const info = card.FindChildrenWithClassTraverse('PlayerName')[0].GetParent();
            new Panel(info, '', 'Label', 'HeroName').text = text;
        };
        old.classes.delete('InParty');
        hero(old, 'private_hero');
        g.advance(600);
        const copy = match([change === 'different name' ? 'Other' : 'Party']).cards[1];
        scores(copy, '0', '5k');
        hero(copy, change === 'different hero' ? 'private_other' : 'private_hero');
        if (change === 'duplicate') {
            hero(g.row[4], 'private_hero');
            g.row[4].FindChildrenWithClassTraverse('PlayerName')[0].text = 'Party';
        }
        const parent = old.GetParent();
        parent.children[parent.children.indexOf(old)] = copy;
        copy.parent = parent;
        copy.actualxoffset = old.actualxoffset;
        g.advance();
        g.die();
        assert.deepEqual(g.commands, [change === 'same' ? 1 : 2], change);
        const log = g.messages.join('\n');
        assert.doesNotMatch(log, /private_|\bParty\b|Substitute/);
        if (change === 'same') {
            assert.match(log, /InParty 0\. Remembered 1\./);
            assert.match(log, /rule=remembered\/only/);
        }
    }
});

test('party memory survives a short roster gap followed by replay but never enters a new match or Brawl', () => {
    for (const state of ['deathReplayActive', 'GameStatePostGame', 'connectedToHideout',
        'GameStatePreGameWait', 'gStreetBrawl', 'clock restart', 'local disconnect']) {
        const g = rankedPartyMatch();
        g.clock.text = '18:00';
        g.advance();
        g.row[1].classes.delete('InParty');
        if (state === 'deathReplayActive') {
            g.cards[0].classes.delete('LocalPlayer');
            g.advance(310);
            g.cards[0].classes.add('LocalPlayer');
        }
        if (state === 'clock restart') g.clock.text = '0:01';
        else if (state === 'local disconnect') g.cards[0].classes.add('Disconnected');
        else g.hud.classes.add(state);
        g.advance(3500);
        g.clock.text = '18:00';
        g.cards[0].classes.delete('Disconnected');
        if (state !== 'gStreetBrawl') g.hud.classes.delete(state);
        g.die();
        assert.deepEqual(g.commands, [state === 'deathReplayActive' ? 1 : 2], state);
    }
});

test('losing the automatic fallback during a pending party return cannot double-click the returning ally', () => {
    const g = rankedPartyMatch();
    g.clock.text = '20:00';
    g.row[1].classes.add('Dead');
    g.die();
    g.confirm = false;
    g.row[1].classes.delete('Dead');
    g.advance(300);
    g.row[2].classes.add('Dead');
    g.advance(300);
    g.watch(g.row[1]);
    g.advance(2000);
    assert.deepEqual(g.commands, [2, 1]);
});

// These are observations of simulated HUD updates, never rendered frames.
test('entry records the available party scores and both initial indicators without logging identities', () => {
    const g = match(['private_A'], ['private_B', 'Dead'], ['private_C'],
        ['private_D', 'InParty'], ['private_E', 'InParty']);
    const [local, a, b, c, d, e] = g.cards;
    [a, b, c, local, d, e].forEach((p, i) => { p.actualxoffset = i * 88; });
    new Panel(g.top, 'GameTime', 'Label').text = '31:05';
    scores(a, '3', '30k');
    scores(c, '2', '33k');
    scores(d, '16', '39k');
    const { soulLabel } = scores(e, '6', '34k');
    let extraReads = 0;
    Object.defineProperty(soulLabel, 'text', { get() { extraReads++; return '34k'; } });
    g.watch(c);
    spectateBar(g, 'private_C');
    g.hud.classes.add('wants_scoreboard');
    g.die();
    const lines = g.messages.join('\n');
    assert.match(lines, new RegExp('Death 1 / ' + version + ' / clockSeconds=1865 pollGapMs=300'));
    assert.match(lines, /before target=5 button=ready rule=party\/kills row=LDLDLL marks=3 bar=3 .*barState=open scoreboard=1/);
    assert.match(lines, /Entry .*target=5 .*rankAgeMs=0 contenders=5p\/16\/39000,6p\/6\/-/);
    assert.match(lines, /Feedback click=1 end=match .*firstMarkMs=16 firstBarMs=-/);
    assert.match(lines, /Follow .*target=5 .*marks=5 bar=3/);
    assert.equal(extraReads, 0);
    assert.deepEqual(g.commands, [5]);
    assert.doesNotMatch(lines, /private_|undefined|NaN|HUD read failed/);
});

test('each failed button check identifies the last wait and never clicks a blocked portrait', () => {
    for (const gate of ['absent', 'invalid', 'invisible', 'disabled', 'collapsed']) {
        const g = rankedEntry(4, [1, 2, 3, 5, 6]);
        const button = g.row[1].FindChild('SpectatePlayerButtonPanel');
        if (gate === 'absent') button.id = 'absent';
        button.IsValid = () => gate !== 'invalid';
        button.visible = gate !== 'invisible';
        button.enabled = gate !== 'disabled';
        button.actuallayoutheight = gate === 'collapsed' ? 0 : 100;
        g.hud.classes.add('spec_mode');
        g.advance(16);
        assert.deepEqual(g.commands, []);
        assert.ok(cameraLines(g).some(m => m.includes(' gate=' + gate)), gate);
        button.id = 'SpectatePlayerButtonPanel';
        button.IsValid = () => true;
        button.visible = button.enabled = true;
        button.actuallayoutheight = 100;
        g.advance(8);
        assert.deepEqual(g.commands, [1]);
        assert.ok(g.messages.some(m => m.includes('lastWait=1/' + gate + '/8')), gate);
        assert.doesNotMatch(g.messages.join('\n'), /private_|HUD read failed/);
    }
});

test('poll spacing, time in Activated and first feedback use different clocks on a delayed entry', () => {
    const g = rankedEntry(4, [1, 2, 5]);
    const schedule = g.$.Schedule;
    g.$.Schedule = (seconds, cb) => {
        g.$.Schedule = schedule;
        assert.equal(seconds, 0);
        schedule(0.083, cb);
    };
    g.advance(8);
    g.hud.classes.add('spec_mode');
    const dispatch = g.$.DispatchEvent;
    g.confirm = false;
    g.$.DispatchEvent = (...args) => {
        dispatch(...args);
        g.advance(12);
        schedule(0, () => g.watch(g.row[1]));
    };
    g.advance(500);
    const lines = g.messages.join('\n');
    assert.match(lines, /Entry .*pollGapMs=83 scheduledMs=0 lastWait=1\/hidden\/83/);
    assert.match(lines, /Dispatch .*Poll work 0ms\. callMs=12/);
    assert.match(lines, /Feedback click=1 end=match polls=1 firstPollMs=20 maxGapMs=20 firstMarkMs=20 firstBarMs=-/);
    assert.deepEqual(g.commands, [1]);
});

test('a bar match after 100 ms is observed independently of the later portrait match', () => {
    const g = rankedEntry(4, [1, 2, 5]);
    g.confirm = false;
    g.watch(g.row[2]);
    const { label } = spectateBar(g, 'private_B');
    g.hud.classes.add('spec_mode');
    const dispatch = g.$.DispatchEvent;
    g.$.DispatchEvent = (...args) => {
        dispatch(...args);
        g.$.Schedule(0.112, () => { label.text = 'private_A'; });
        g.$.Schedule(0.136, () => g.watch(g.row[1]));
    };
    g.advance(2200);
    const lines = g.messages.join('\n');
    assert.match(lines, /pending .*marks=2 bar=1/);
    assert.match(lines, /Feedback click=1 end=match polls=17 firstPollMs=8 maxGapMs=8 firstMarkMs=136 firstBarMs=112/);
    assert.match(lines, /match after=136ms .*marks=1 bar=1/);
    assert.doesNotMatch(lines, /private_|HUD read failed/);
    assert.deepEqual(g.commands, [1]);
});

test('passive follow samples stop after three ordinary polls and keep manual control', () => {
    const g = rankedEntry(4, [1, 2, 5]);
    g.watch(g.row[1]);
    const { label, spec } = spectateBar(g, 'private_B');
    g.hud.classes.add('spec_mode');
    g.advance(160);
    spec.actuallayoutheight = 0;
    g.advance(150);
    spec.actuallayoutheight = 20;
    label.text = 'private_A';
    g.advance(150);
    label.text = 'secret\n[Auto Spectate] spoof';
    g.watch(g.row[5]);
    g.advance(2000);
    const follow = g.messages.filter(m => m.includes('Follow +') && !m.includes('sample=early'));
    assert.equal(follow.length, 3);
    assert.match(follow[0], /afterMatchMs=150 .*marks=1 bar=2/);
    assert.match(follow[1], /afterMatchMs=300 .*barState=collapsed/);
    assert.match(follow[2], /afterMatchMs=450 .*marks=1 bar=1/);
    assert.match(g.messages.join('\n'), /Following that choice\. Portrait 5/);
    assert.doesNotMatch(g.messages.join('\n'), /private_|secret|spoof|Feedback click=|Dispatch /);
    assert.deepEqual(g.commands, []);
});

test('late HUD confirmation survives a timeout when the retry is blocked', () => {
    const g = laneMatch('18:00');
    g.frameMs = 8;
    g.confirm = false;
    g.die();
    g.cards[3].FindChild('SpectatePlayerButtonPanel').enabled = false;
    g.advance(450);
    g.watch(g.cards[3]);
    g.advance(2000);
    const lines = g.messages.join('\n');
    assert.match(lines, /Feedback click=1 end=timeout/);
    assert.match(lines, /match after=1\d{3}ms target=4/);
    assert.match(lines, /Follow .*target=4 .*marks=4/);
    assert.deepEqual(g.commands, [4]);
});

test('a pending click terminates its feedback once on a manual change or local respawn', () => {
    for (const end of ['camera-change', 'respawn']) {
        const g = rankedEntry(4, [1, 2, 5]);
        g.confirm = false;
        g.watch(g.row[2]);
        g.hud.classes.add('spec_mode');
        g.advance(40);
        if (end === 'camera-change') g.watch(g.row[5]);
        else g.respawn();
        g.advance(3000);
        assert.equal(g.messages.filter(m => m.includes('Feedback click=')).length, 1);
        assert.ok(g.messages.some(m => m.includes('Feedback click=1 end=' + end)));
        assert.deepEqual(g.commands, [1]);
        assert.doesNotMatch(g.messages.join('\n'), /private_|Follow \+|Confirmed portrait/);
    }
});

test('Brawl shows parsed kill counts behind the first skip only and never reads the scores again for logging', () => {
    for (const kills of ['1', 'secret\n[Auto Spectate] spoof']) {
        const g = match(['private_A'], ['private_B']);
        g.hud.classes.add('gamemode_streetbrawl');
        scores(g.cards[1], '1', '21k');
        scores(g.cards[2], kills, '36k');
        g.die();
        g.advance(3000);
        const skip = g.messages.filter(m => m.includes('Brawl skip '));
        assert.equal(skip.length, 1);
        assert.ok(skip[0].endsWith('contenders=2t/1/-,3t/' + (kills === '1' ? '1' : '-') + '/-'));
        assert.doesNotMatch(g.messages.join('\n'), /private_|secret|spoof|21000|36000/);
        assert.deepEqual(g.commands, []);
    }
});

test('wipe requests require visible ancestors and a final all-dead check at the local button', () => {
    for (const state of ['row', 'bar', 'ally', 'local']) {
        const g = wipedTeam();
        g.watch(g.row[2]);
        if (state === 'row') g.cards[0].GetParent().visible = false;
        if (state === 'bar') g.top.visible = false;
        if (state === 'ally' || state === 'local') {
            const button = g.cards[0].FindChild('SpectatePlayerButtonPanel');
            Object.defineProperty(button, 'enabled', { get() {
                g.row[state === 'local' ? 5 : 4].classes.delete('Dead');
                return true;
            } });
        }
        g.die();
        assert.deepEqual(g.commands, state === 'ally' ? [4] : [], state);
    }
});

test('unconfirmed returns cannot rearm an ignored local request when death flags bounce', () => {
    const g = wipedTeam();
    g.confirm = false;
    g.watch(g.row[3]);
    g.die();
    g.row[1].FindChild('SpectatePlayerButtonPanel').enabled = false;
    for (let i = 0; i < 5; i++) {
        g.row[1].classes.delete('Dead');
        g.advance(180);
        g.row[1].classes.add('Dead');
        g.advance(180);
    }
    assert.deepEqual(g.commands, [5]);
});

test('a living camera choice during a pending first return prevents a click or retry', () => {
    for (const blocked of [false, true]) {
        const g = wipedTeam();
        g.watch(g.cards[0]);
        g.die();
        g.confirm = false;
        const button = g.row[1].FindChild('SpectatePlayerButtonPanel');
        button.enabled = !blocked;
        g.row[1].classes.delete('Dead');
        g.advance(350);
        g.row[2].classes.delete('Dead');
        g.watch(g.row[2]);
        g.advance(300);
        button.enabled = true;
        g.advance(3000);
        assert.deepEqual(g.commands, blocked ? [] : [1]);
        assert.match(g.messages.join('\n'), /Following that choice\. Portrait 2/);
    }
});

test('a dead namesake on the bar cannot confirm the first living return', () => {
    const g = wipedTeam();
    g.row[1].FindChildrenWithClassTraverse('PlayerName')[0].text = 'private_ally';
    g.row[4].FindChildrenWithClassTraverse('PlayerName')[0].text = 'private_ally';
    spectateBar(g, 'private_ally');
    g.watch(g.cards[0]);
    g.die();
    g.row[4].classes.delete('Dead');
    g.advance(1200);
    assert.deepEqual(g.commands, [4]);
    assert.match(g.messages.join('\n'), /rule=first-return .*bar=ambiguous/);
    assert.doesNotMatch(g.messages.join('\n'), /private_ally/);
});

test('wipe observations separate the local attempt from HUD feedback and never log private text', () => {
    for (const outcome of ['ignored', 'throw', 'observed']) {
        const g = wipedTeam();
        g.confirm = outcome === 'observed';
        const action = g.$.DispatchEvent;
        if (outcome === 'throw') g.$.DispatchEvent = (...args) => {
            action(...args);
            throw new TypeError('private failure');
        };
        g.watch(g.row[4]);
        spectateBar(g, 'private name');
        g.die();
        g.advance(3000);
        assert.deepEqual(g.commands, [5]);
        const lines = g.messages.join('\n');
        assert.match(lines, /Team wipe at .*Waiting for first return/);
        assert.match(lines, /Activating portrait 5 \(wipe, self only\).*marks=4/);
        assert.match(lines, outcome === 'observed' ? /Wipe feedback .*local=5 .*marks=5/ :
            /Wipe feedback .*local=5 .*marks=4/);
        assert.doesNotMatch(lines, /private|Confirmed portrait|HUD read failed/);
    }
});

test('a dead namesake cannot confirm any normal selection via the bar alone', () => {
    const g = match(['private_dup', 'Dead'], ['private_dup', 'InParty'], ['Other']);
    spectateBar(g, 'private_dup');
    g.die();
    g.advance(3000);
    assert.deepEqual(g.commands, [3]);
    assert.match(g.messages.join('\n'), /bar=ambiguous/);
    assert.doesNotMatch(g.messages.join('\n'), /private_dup/);
});

test('a Brawl tie only intervenes when the HUD still shows a dead player', () => {
    for (const state of ['dead bar', 'dead marker', 'unknown', 'living', 'conflicting']) {
        const g = match(['private_a', 'Dead'], ['private_b'], ['private_c']);
        g.hud.classes.add('gStreetBrawl');
        if (state === 'dead marker' || state === 'conflicting') g.watch(g.cards[1]);
        if (state === 'dead bar') spectateBar(g, 'private_a');
        if (state === 'living') g.watch(g.cards[3]);
        if (state === 'conflicting') spectateBar(g, 'private_c');
        g.die();
        g.advance(3000);
        assert.deepEqual(g.commands, state.startsWith('dead') ? [3] : [], state);
        assert.doesNotMatch(g.messages.join('\n'), /private_/);
    }
});

test('a confirmed living choice can recover once from a dead camera without cycling or overriding a switch', () => {
    for (const state of ['marker', 'bar', 'absent', 'ignored', 'switch']) {
        const g = match(['private_a', 'InParty'], ['private_b'], ['private_c', 'Dead']);
        g.die();
        g.watch(g.cards[2]); // A manual choice, even though the party ally is still available.
        g.advance();
        g.watch(state === 'absent' || state === 'bar' ? null : g.cards[3]);
        if (state === 'bar') spectateBar(g, 'private_c');
        g.confirm = state !== 'ignored';
        if (state === 'switch') g.cards[2].FindChild('SpectatePlayerButtonPanel').enabled = false;
        g.advance(300);
        if (state === 'switch') {
            g.watch(g.cards[1]);
            g.cards[2].FindChild('SpectatePlayerButtonPanel').enabled = true;
        }
        g.advance(3000);
        if (state === 'marker') g.watch(g.cards[3]);
        g.advance(3000);
        assert.deepEqual(g.commands, state === 'absent' || state === 'switch' ? [2] : [2, 3], state);
        assert.doesNotMatch(g.messages.join('\n'), /private_|HUD read failed/);
    }
});

test('a blocked recovery expires when the dead view disappears', () => {
    const g = match(['A'], ['B'], ['C', 'Dead']);
    g.die();
    g.advance(1200);
    const button = g.cards[1].FindChild('SpectatePlayerButtonPanel');
    button.enabled = false;
    g.watch(g.cards[3]);
    g.advance(350);
    g.watch(null);
    g.advance(1200);
    button.enabled = true;
    g.advance(3200);
    assert.deepEqual(g.commands, [2]);
});

test('alternating camera signals cannot renew the recovery budget across living choices', () => {
    const g = match(['A'], ['B'], ['C', 'Dead']);
    g.die();
    g.advance(1200);
    for (let i = 0; i < 4; i++) {
        for (const slot of [2, 3, 1, 3]) {
            g.watch(g.cards[slot]);
            g.advance(180);
        }
    }
    g.advance(3000);
    assert.deepEqual(g.commands, [2, 3]);
});

test('a dead Brawl camera with tied allies uses the first available living leader', () => {
    const g = match(['A'], ['B'], ['C', 'Dead']);
    g.top.classes.add('gStreetBrawl');
    g.cards[1].FindChild('SpectatePlayerButtonPanel').enabled = false;
    g.watch(g.cards[3]);
    g.die();
    g.advance(3000);
    assert.deepEqual(g.commands, [3]);
});

test('a party death during an unconfirmed return releases a late dead camera immediately', () => {
    for (const remembered of [false, true]) for (const flag of ['Dead', 'PermaDeath']) {
        for (const view of ['late marker', 'late bar', 'ignored', 'manual', 'blocked', 'respawn']) {
            const g = rankedPartyMatch();
            g.clock.text = '16:00';
            const member = g.row[1], fallback = g.row[2];
            member.FindChildrenWithClassTraverse('PlayerName')[0].text = 'private_ally';
            g.advance(600);
            if (remembered) member.classes.delete('InParty');
            member.classes.add('Dead');
            g.die();
            const button = fallback.FindChild('SpectatePlayerButtonPanel');
            const bar = spectateBar(g, '');
            const send = g.$.DispatchEvent;
            let deadClicks = 0;
            g.$.DispatchEvent = (e, b, m) => {
                const p = b.GetParent();
                if (p.BHasClass('Dead') || p.BHasClass('PermaDeath')) deadClicks++;
                g.confirm = p !== member;
                send(e, b, m);
                if (p !== member) return;
                g.$.Schedule(0.064, () => {
                    member.classes.add(flag);
                    if (view === 'manual') g.watch(g.row[4]);
                    if (view === 'blocked') button.enabled = false;
                });
                g.$.Schedule(0.096, () => {
                    if (view === 'late bar') {
                        g.watch(null);
                        bar.label.text = 'private_ally';
                    } else if (view !== 'ignored' && view !== 'manual') g.watch(member);
                });
            };
            member.classes.delete('Dead');
            if (view === 'respawn') g.$.Schedule(0.220, () => g.cards[0].classes.delete('Dead'));
            g.advance(500);
            const active = view === 'late marker' || view === 'late bar';
            assert.deepEqual(g.commands, active ? [2, 1, 2] : [2, 1], view);
            button.enabled = true;
            g.advance(5000);
            assert.deepEqual(g.commands, active || view === 'blocked' ? [2, 1, 2] : [2, 1], view);
            assert.equal(deadClicks, 0);
            if (view !== 'respawn') assert.ok(g.row[view === 'manual' ? 4 : 2].BHasClass('SpectatorTarget'));
            assert.match(g.messages.join('\n'), /Party target died before confirmation/);
            assert.doesNotMatch(g.messages.join('\n'), /Waiting for a populated teammate portrait|HUD read failed|private_ally/);
        }
    }
});

test('bouncing deaths cannot renew a party return budget or block a subsequent living selection', () => {
    const g = rankedPartyMatch();
    g.clock.text = '16:00';
    const member = g.row[1];
    member.classes.add('Dead');
    g.die();
    g.confirm = false;
    for (let i = 0; i < 8; i++) {
        member.classes.delete('Dead');
        g.advance(300);
        member.classes.add('Dead');
        g.advance(300);
    }
    assert.deepEqual(g.commands, [2, 1, 1]);
    g.confirm = true;
    g.row[3].classes.add('InParty');
    g.advance(2000);
    assert.deepEqual(g.commands, [2, 1, 1, 3]);
});

test('one hidden fallback sample cannot renew an interrupted party return', () => {
    const g = rankedPartyMatch();
    g.clock.text = '16:00';
    const member = g.row[1], fallback = g.row[2];
    member.classes.add('Dead');
    g.die();
    g.confirm = false;
    for (let i = 0; i < 6; i++) {
        member.classes.delete('Dead');
        g.advance(300);
        member.classes.add('Dead');
        g.advance(150);
        fallback.visible = false;
        g.advance(150);
        fallback.visible = true;
        g.advance(150);
    }
    assert.deepEqual(g.commands, [2, 1, 1]);
});

test('each dispatched party return can recover from its own late death marker exactly once', () => {
    for (const remembered of [false, true]) for (const flag of ['Dead', 'PermaDeath']) {
        const g = rankedPartyMatch();
        g.clock.text = '16:00';
        const member = g.row[1];
        if (remembered) member.classes.delete('InParty');
        member.classes.add(flag);
        g.die();
        const send = g.$.DispatchEvent;
        g.$.DispatchEvent = (e, b, m) => {
            g.confirm = b.GetParent() !== member;
            send(e, b, m);
            if (g.confirm) return;
            g.$.Schedule(0.064, () => member.classes.add(flag));
            g.$.Schedule(0.096, () => g.watch(member));
        };
        for (let i = 0; i < 2; i++) {
            member.classes.delete(flag);
            g.advance(1500);
        }
        assert.deepEqual(g.commands, [2, 1, 2, 1, 2]);
        assert.ok(g.row[2].BHasClass('SpectatorTarget'));
        member.classes.delete(flag);
        g.advance(4000);
        assert.deepEqual(g.commands, [2, 1, 2, 1, 2]);
        g.$.DispatchEvent = send; // Stop simulating another death on every future request.
        g.confirm = true;
        g.row[2].classes.add('Dead');
        g.advance();
        assert.deepEqual(g.commands, [2, 1, 2, 1, 2, 1], 'the old retry limit expires with its fallback');
    }
});

test('brief gaps above the roster preserve a manual choice on the same bar', () => {
    for (const parent of ['root', 'hud', 'core']) {
        const g = rankedPartyMatch();
        g.clock.text = '19:40';
        g.die();
        g.watch(g.row[3]);
        g.advance(300);
        const children = g[parent].children;
        g[parent].children = [];
        g.advance(150);
        g[parent].children = children;
        g.advance(1500);
        assert.deepEqual(g.commands, [1], parent);
        assert.ok(g.row[3].BHasClass('SpectatorTarget'));
        assert.equal(g.messages.filter(m => m.includes('Local death detected')).length, 1);
        assert.match(g.messages.join('\n'), /Gap .*kind=hud state=restored durationMs=150/);
    }
});

test('repeated top bar gaps cannot renew an ignored camera request', () => {
    const g = rankedPartyMatch();
    g.clock.text = '19:40';
    g.confirm = false;
    g.die();
    for (let i = 0; i < 6; i++) {
        g.core.children = [];
        g.advance(150);
        g.core.children = [g.top];
        g.advance(500);
    }
    g.advance(3000);
    assert.deepEqual(g.commands, [1, 1]);
    assert.equal(g.messages.filter(m => m.includes('Local death detected')).length, 1);
    assert.equal(g.messages.filter(m => m.includes('Gap +')).length, 6);
    assert.doesNotMatch(g.messages.filter(m => m.includes('Gap +')).join('\n'), /Party|Leader|Third|Fourth|Partner/);
});

test('a top bar gap cannot carry a choice past expiry, changed owners or an unavailable player', () => {
    for (const change of ['expiry', 'bar', 'local', 'respawn', 'disconnect', 'ally disconnect']) {
        const g = rankedPartyMatch();
        g.clock.text = '19:40';
        g.die();
        g.watch(g.row[3]);
        g.advance(300);
        g.core.children = [];
        g.advance(change === 'expiry' ? 1000 : 150);
        assert.deepEqual(g.commands, [1], change);
        if (change === 'bar') {
            const top = new Panel(g.core, 'TopBar', 'CitadelHudTopBar');
            top.children = g.top.children.splice(0);
            top.children.forEach(p => { p.parent = top; });
        } else g.core.children = [g.top];
        if (change === 'local') {
            g.cards[0].classes.delete('LocalPlayer');
            g.row[4].classes.add('LocalPlayer');
            g.row[4].classes.add('Dead');
        }
        if (change === 'respawn') g.respawn();
        if (change === 'disconnect') g.cards[0].classes.add('Disconnected');
        if (change === 'ally disconnect') g.row[3].classes.add('Disconnected');
        g.advance(1500);
        const stopped = change === 'respawn' || change === 'disconnect';
        assert.deepEqual(g.commands, stopped ? [1] : [1, 1], change);
    }
});

for (const outcome of ['confirmed', 'manual', 'respawn', 'ignored', 'lost', 'Dead', 'PermaDeath', 'Disconnected']) {
    test('pending party click during a portrait gap — ' + outcome, () => {
        for (const hidden of [true, false]) for (const gap of [8, 40]) {
            const g = rankedPartyMatch();
            g.clock.text = '19:40';
            g.frameMs = 4;
            g.confirm = false;
            g.cards[0].classes.add('Dead');
            g.advance(3900);
            g.watch(g.row[3]);
            g.hud.classes.add('spec_mode');
            g.advance(g.frameMs);
            assert.deepEqual(g.commands, [1]);

            const member = g.row[1], row = member.GetParent(), cards = row.children;
            if (hidden) member.visible = false;
            else row.children = cards.filter(card => card !== member); // Same valid parent.
            g.advance(g.frameMs);
            assert.deepEqual(g.commands, [1], hidden ? 'hidden member' : 'missing member');
            if (outcome === 'manual') g.watch(g.row[4]);
            if (outcome === 'respawn') g.cards[0].classes.delete('Dead');
            if (['lost', 'Dead', 'PermaDeath', 'Disconnected'].includes(outcome)) {
                if (outcome !== 'lost') member.classes.add(outcome);
                g.confirm = true;
                g.advance(outcome === 'lost' ? 1500 : g.frameMs);
                // Omitting a card renumbers the remaining portraits.
                assert.equal(g.activations.length, 2);
                assert.equal(g.activations[1][1].GetParent(), g.row[2]);
                continue;
            }
            g.advance(gap - g.frameMs);
            member.visible = true;
            row.children = cards;
            if (outcome === 'confirmed') g.$.Schedule((104 - gap) / 1000, () => g.watch(member));
            g.advance(992 - gap); // No retry before the original one-second deadline.
            assert.deepEqual(g.commands, [1]);
            if (outcome === 'ignored') {
                g.advance(8);
                assert.deepEqual(g.commands, [1, 1], 'original retry deadline');
            }
            g.advance(2500);
            assert.deepEqual(g.commands, outcome === 'ignored' ? [1, 1] : [1]);
            if (outcome === 'confirmed') {
                const lines = g.messages.join('\n');
                assert.match(lines, /Confirmed portrait 1/);
                assert.match(lines, /Gap .*kind=pending state=restored durationMs=(8|40)/);
                assert.doesNotMatch(g.messages.filter(m => m.includes('Gap +')).join('\n'), /Party|Leader|Third|Fourth|Partner/);
            }
            if (outcome === 'manual') assert.match(g.messages.join('\n'), /Following that choice/);
        }
    });
}

test('a prolonged roster loss cannot pass stale party memory into replay', () => {
    const g = rankedPartyMatch();
    g.clock.text = '19:40';
    g.advance(800);
    g.row[1].classes.delete('InParty');
    g.cards[0].classes.delete('LocalPlayer');
    g.advance(1200);
    g.cards[0].classes.add('LocalPlayer');
    g.hud.classes.add('deathReplayActive');
    g.advance(1200);
    g.hud.classes.delete('deathReplayActive');
    g.die();
    assert.deepEqual(g.commands, [2]);
});

test('a throwing top bar cannot extend a pending request indefinitely', () => {
    const g = rankedPartyMatch();
    g.clock.text = '19:40';
    g.die();
    g.watch(g.row[3]);
    g.advance(300);
    g.top.IsValid = () => { throw new Error('private_reattach'); };
    g.advance(1200);
    g.top.IsValid = () => true;
    g.advance(1200);
    assert.deepEqual(g.commands, [1, 1]);
    assert.doesNotMatch(g.messages.join('\n'), /private_reattach/);
});

test('a stale HUD owner or detached portrait cannot resume an old request', () => {
    for (const which of ['bar', 'local', 'row', 'portrait']) {
        const g = rankedPartyMatch();
        g.clock.text = '19:40';
        g.confirm = false;
        g.die();
        const row = g.cards[0].GetParent();
        const stale = () => { throw new Error('private_stale'); };
        if (which === 'portrait') {
            row.children = row.children.filter(p => p !== g.row[1]);
            g.row[1].GetParent = stale;
            g.advance(150);
            assert.equal(g.activations[1][1].GetParent(), g.row[2]);
        } else {
            g.core.children = [];
            if (which === 'bar') g.top.IsValid = stale;
            g.advance(150);
            g.top.IsValid = () => true;
            if (which === 'local') g.cards[0].IsValid = () => false;
            if (which === 'row') row.IsValid = () => false;
            g.core.children = [g.top];
            g.advance(1500);
            if (which === 'bar') assert.equal(g.messages.filter(m => m.includes('Local death detected')).length, 2);
            else assert.deepEqual(g.commands, [1]);
        }
        assert.doesNotMatch(g.messages.join('\n'), /private_stale|HUD read failed/);
    }
});

test('a missing requested portrait still counts when checking the bar for namesakes', () => {
    const g = rankedPartyMatch();
    g.clock.text = '19:40';
    g.confirm = false;
    g.row[4].FindChildrenWithClassTraverse('PlayerName')[0].text = 'Party';
    g.cards[0].classes.add('Dead');
    g.advance(3900);
    g.watch(g.row[3]);
    g.hud.classes.add('spec_mode');
    g.advance(10);
    g.watch(null);
    spectateBar(g, 'Party');
    const row = g.row[1].GetParent(), all = row.children;
    row.children = all.filter(p => p !== g.row[1]);
    g.advance(40);
    row.children = all;
    g.advance(2500);
    assert.deepEqual(g.commands, [1, 1]);
    assert.doesNotMatch(g.messages.join('\n'), /Following that choice/);
});

test('F7 samples short reversals without steering or advancing the next normal follow poll', () => {
    for (const held of [false, true]) {
        const g = rankedEntry(4, [1, 2, 5]);
        g.confirm = false;
        const { label } = spectateBar(g, 'private_B');
        g.watch(g.row[2]);
        g.hud.classes.add('spec_mode');
        g.advance(8);
        label.text = 'private_A';
        g.watch(g.row[1]);
        g.advance(8); // First confirmation.
        g.advance(20);
        g.watch(g.row[5]);
        label.text = 'private_D';
        g.advance(80);
        if (!held) {
            label.text = 'private_A';
            g.watch(g.row[1]);
        }
        g.advance(40); // Still before the ordinary follow poll, even with frame rounding.
        assert.doesNotMatch(g.messages.join('\n'), /Following that choice/);
        g.advance(10);
        g.advance(2000);
        const lines = g.messages.join('\n');
        assert.match(lines, /afterMatchMs=35 .*marks=5 bar=5 .*sample=early/);
        assert.match(lines, /afterMatchMs=75 .*marks=5 bar=5 .*sample=early/);
        assert.match(lines, held ? /afterMatchMs=115 .*marks=5 bar=5/ : /afterMatchMs=115 .*marks=1 bar=1/);
        assert.match(lines, /afterMatchMs=150 /);
        assert.equal(g.messages.filter(m => m.includes('sample=early')).length, 3);
        assert.equal(lines.includes('Following that choice'), held);
        assert.deepEqual(g.commands, [1]);
        assert.doesNotMatch(lines, /private_|HUD read failed/);
    }
});

test('early samples retire on stale HUD state or an optional failure without stopping the normal loop', () => {
    for (const state of ['bar', 'local', 'respawn', 'replay', 'reload', 'read', 'schedule', 'invalid', 'marker']) {
        const g = rankedEntry(4, [1, 2, 5]);
        const children = g.core.children;
        const schedule = g.$.Schedule;
        if (state === 'schedule') g.$.Schedule = (delay, fn) => {
            if (delay === 0.035) throw new Error('private_scheduler');
            return schedule(delay, fn);
        };
        g.watch(g.row[1]);
        g.hud.classes.add('spec_mode');
        g.advance(8);
        if (state === 'bar') g.core.children = [match(['Other']).top];
        if (state === 'local') g.cards[0].classes.delete('LocalPlayer');
        if (state === 'respawn') g.cards[0].classes.delete('Dead');
        if (state === 'replay') g.hud.classes.add('deathReplayActive');
        if (state === 'reload') g.reload();
        const find = g.top.FindChild;
        if (state === 'read') g.top.FindChild = () => { throw new Error('private_panel'); };
        if (state === 'invalid') g.row[1].IsValid = () => false;
        const has = g.row[1].BHasClass;
        if (state === 'marker') g.row[1].BHasClass = function (key) {
            if (key === 'SpectatorTarget') throw new Error('private_marker');
            return has.call(this, key);
        };
        g.advance(50);
        g.top.FindChild = find;
        g.row[1].IsValid = () => true;
        g.row[1].BHasClass = has;
        g.core.children = children;
        g.cards[0].classes.add('LocalPlayer');
        g.cards[0].classes.add('Dead');
        g.hud.classes.delete('deathReplayActive');
        g.advance(1500);
        g.respawn();
        assert.doesNotMatch(g.messages.join('\n'), /private_|HUD read failed/);
        assert.ok(g.messages.some(m => m.includes('Local player respawned')), state);
        if (state !== 'reload') assert.equal(g.messages.some(m => m.includes('sample=early')), false, state);
        else assert.ok(g.messages.filter(m => m.includes('sample=early')).length <= 3);
        assert.deepEqual(g.commands, []);
    }
});

test('F7 separates console flush time from activation and feedback', () => {
    const g = rankedEntry(4, [1, 2, 5]);
    const msg = g.$.Msg;
    g.$.Msg = line => {
        msg(line);
        if (line.includes('Dispatch +')) g.advance(7);
    };
    g.hud.classes.add('spec_mode');
    g.advance(1800);
    const text = g.messages.join('\n');
    assert.match(text, /Dispatch .*callMs=0/);
    assert.match(text, /Feedback click=1 end=match .*flushMs=7/);
    assert.deepEqual(g.commands, [1]);
});

test('entering replay suspends a short HUD gap but cannot renew an expired one', () => {
    for (const gap of [150, 600]) {
        const g = rankedPartyMatch();
        g.clock.text = '19:40';
        g.die();
        g.watch(g.row[3]);
        g.advance(300);
        g.core.children = [];
        g.advance(gap);
        g.core.children = [g.top];
        g.hud.classes.add('deathReplayActive');
        g.advance(2000);
        g.hud.classes.delete('deathReplayActive');
        g.advance(1200);
        assert.deepEqual(g.commands, gap === 150 ? [1] : [1, 1]);
    }
});

test('v18 ranked entries act on the first ready poll and settle without retries', () => {
    // D1–6 initial HUD signals only. These samples cannot tell which frames were drawn.
    // D5 confirmed via the bar. No marker time was recorded before confirmation.
    for (const [clock, state, marker, bar, target, barMs, markerMs] of [
        ['5:33',  'LDLLLL', 1, null, 1],
        ['8:25',  'LDLLLL', 1, 1, 1],
        ['14:51', 'LDLLLL', 4, 4, 1, 86, 98],
        ['19:15', 'LDLLLL', 3, 3, 1, 106, 116],
        ['23:30', 'DDLLLL', 2, 2, 6, 104],
        ['35:04', 'LDLLDL', 4, 4, 1, 112, 125]
    ]) {
        const g = match(['1', 'InParty'], ['3'], ['4'], ['5'], ['6']);
        g.confirm = false;
        const row = [null, g.cards[1], g.cards[0], ...g.cards.slice(2)];
        new Panel(g.top, 'GameTime', 'Label').text = clock;
        row.slice(1).forEach((card, i) => {
            card.actualxoffset = i * 88;
            if (state[i] === 'D') card.classes.add('Dead');
        });
        if (state[0] === 'D') ['0', '3', '2', '6'].forEach((kills, i) => scores(row[i + 3], kills, ''));
        g.advance(3900);
        assert.deepEqual(g.commands, [], clock);

        g.watch(row[marker]);
        const name = slot => row[slot].FindChildrenWithClassTraverse('PlayerName')[0].text;
        const { spec, label } = spectateBar(g, bar ? name(bar) : '');
        if (!bar) spec.actuallayoutheight = 0;
        g.hud.classes.add('spec_mode');
        g.advance(g.frameMs);
        const expected = marker === target ? [] : [target];
        assert.deepEqual(g.commands, expected, clock);
        assert.ok(!row[target].BHasClass('Dead'), clock);

        if (barMs) g.$.Schedule(barMs / 1000, () => { label.text = name(target); });
        if (markerMs) g.$.Schedule(markerMs / 1000, () => g.watch(row[target]));
        g.advance(1500);
        assert.deepEqual(g.commands, expected, clock);
        const outcome = expected.length ? 'Confirmed' : 'Already watching';
        assert.ok(g.messages.some(m => m.includes(outcome + ' portrait ' + target + ' via ')), clock);
    }
});

test('optional HUD flags cannot suppress or trigger a wipe request', () => {
    for (const field of ['player_selected', 'wants_scoreboard']) {
        for (const signal of ['marker', 'bar', 'self', 'unknown']) {
            const g = wipedTeam();
            if (signal === 'marker' || signal === 'self') g.watch(g.row[4]);
            if (signal === 'bar') spectateBar(g, 'Fourth');
            if (signal === 'self') spectateBar(g, 'Me');
            const has = g.hud.BHasClass.bind(g.hud);
            g.hud.BHasClass = name => {
                if (name === field) throw new Error('private detail');
                return has(name);
            };
            g.die();
            g.advance(2000);
            const away = signal === 'marker' || signal === 'bar';
            assert.deepEqual(g.commands, away ? [5] : [], field + ' ' + signal);
            if (away) assert.match(g.messages.join('\n'), field === 'player_selected' ?
                /wipe, self only.*selected=\?/ : /wipe, self only.*scoreboard=\?/);
            g.row[3].classes.delete('Dead');
            g.advance(300);
            assert.deepEqual(g.commands, away ? [5, 3] : [3]);
            assert.doesNotMatch(g.messages.join('\n'), /private detail|HUD read failed/);
        }
    }
});

// Match the rendered Game > Camera Settings row, including the native
// SettingsRow snippet and the children created by CitadelSettingsToggle.
function cameraPopup(owner) {
    const manager = owner.FindChild('PopupManager') || new Panel(owner, 'PopupManager');
    const popup = new Panel(manager, '', 'PopupSettings', 'SettingsPopupVisible');
    const body = new Panel(popup, 'SettingsBody');
    const game = new Panel(body, 'citadel_settings_game', 'Panel', 'SettingsSectionContainer');
    const column = new Panel(game, 'SettingsSubsectionFirstColumn', 'Panel', 'SettingsSectionColumn');
    const row = new Panel(column, '', 'Panel', 'SettingsRow', 'SettingsRowSlider');
    const fov = new Panel(new Panel(row, 'SettingsRowContent'), 'CameraFOV', 'CitadelSettingsSlider');
    return { popup, column, fov };
}

function createPanel(type, parent, id, attrs = {}) {
    const p = new Panel(parent, id, type, ...(attrs.class || '').split(' ').filter(Boolean));
    p.attrs = attrs;
    p.AddClass = name => p.classes.add(name);
    p.SetHasClass = (name, on) => on ? p.classes.add(name) : p.classes.delete(name);
    p.SetPanelEvent = (event, handler) => { p[event] = handler; };
    if (type === 'CitadelSettingsToggle') {
        new Panel(p, 'label', 'Label', 'SettingLabel').text = attrs.text;
        new Panel(new Panel(p, 'button', 'Panel', 'SwitchButton'), 'handle');
    }
    return p;
}

function withSnippet(type, parent, id, attrs) {
    const p = createPanel(type, parent, id, attrs);
    p.BLoadLayoutSnippet = name => {
        p.snippet = name;
        if (name !== 'SettingsRow') return false;
        p.AddClass('SettingsRow');
        new Panel(p, '', 'Panel', 'HR1px');
        new Panel(p, '', 'Panel', 'SettingsRowBackground', 'Shadow');
        new Panel(p, '', 'Panel', 'SettingsRowBackground');
        new Panel(p, 'NewSettingIndicator', 'Panel', 'SettingsRowIndicator');
        new Panel(p, 'SettingsRowContent');
        createPanel('CitadelButton', p, '', { class: 'XSmall Fill ResetButton SettingsRowResetButton' });
        return true;
    };
    return p;
}

function mountToggle(g) {
    g.$.CreatePanel = withSnippet;
    const { column } = cameraPopup(g.hud);
    g.advance(500);
    return column.FindChildTraverse('AutoSpectateFriendsToggle');
}

function checkSwitch(toggle, enabled) {
    assert.equal(toggle.BHasClass('ToggleOn'), enabled);
    assert.equal(toggle.BHasClass('ToggleOff'), !enabled);
    assert.equal(toggle.BHasClass('NotDefaultValue'), !enabled);
    assert.equal(toggle.FindChild('label').text, 'Auto Spectate');
}

test('Game > Camera Settings uses one native row and switch without inline styling or a game convar', () => {
    for (const factory of [withSnippet, createPanel]) {
        const g = match(['A']);
        g.hud.classes.add('connectedToHideout');
        const dashboard = cameraPopup(new Panel(g.root, 'Dashboard'));
        const { popup, column, fov } = cameraPopup(g.hud);
        popup.classes.add('Hidden');
        g.$.CreatePanel = factory;
        g.advance();
        assert.equal(column.children.length, 1);
        popup.classes.delete('Hidden');
        g.advance(9000);
        assert.equal(dashboard.column.children.length, 1);
        assert.equal(column.children.length, 2);
        assert.equal(column.children[0].FindChildTraverse('CameraFOV'), fov);
        const row = column.children[1];
        if (factory === withSnippet) assert.equal(row.snippet, 'SettingsRow');
        assert.ok(row.visible && row.BHasClass('SettingsRow') && row.BHasClass('SettingsRowToggle'));
        assert.deepEqual(row.children.map(p => p.id || [...p.classes].join(' ')), [
            'HR1px', 'SettingsRowBackground Shadow', 'SettingsRowBackground',
            'NewSettingIndicator', 'SettingsRowContent', 'XSmall Fill ResetButton SettingsRowResetButton'
        ]);
        const toggle = row.FindChild('SettingsRowContent').FindChild('AutoSpectateFriendsToggle');
        assert.equal(toggle.paneltype, 'CitadelSettingsToggle');
        assert.equal(toggle.attrs.convar, undefined);
        assert.equal(toggle.style, undefined);
        checkSwitch(toggle, true);
        toggle.onactivate();
        assert.ok(row.BHasClass('SettingsRowModified'));
        checkSwitch(toggle, false);
        popup.classes.add('Hidden');
        toggle.onactivate();
        g.hud.classes.delete('connectedToHideout');
        g.die();
        g.respawn();
        g.die();
        assert.deepEqual(g.activations, []);
        g.respawn();
        popup.classes.delete('Hidden');
        g.advance();
        checkSwitch(toggle, false);
        row.children[5].onactivate();
        checkSwitch(toggle, true);
        assert.ok(!row.BHasClass('SettingsRowModified'));
        g.die();
        assert.deepEqual(g.commands, [2]);
    }
});

test('Off cancels a delayed entry, an unconfirmed retry and a follow after target death', () => {
    for (const phase of ['entry', 'retry', 'follow']) {
        const g = match(['A', 'InParty'], ['B']);
        const button = mountToggle(g);
        g.confirm = phase !== 'retry';
        if (phase === 'entry') {
            g.cards[0].classes.add('Dead');
            g.advance(3200);
        } else g.die();
        const before = phase === 'entry' ? [] : [2];
        assert.deepEqual(g.commands, before);
        button.onactivate();
        g.hud.classes.add('spec_mode');
        if (phase === 'follow') g.cards[1].classes.add('Dead');
        g.advance(5000);
        assert.deepEqual(g.commands, before, phase);
        if (phase === 'retry') assert.ok(g.messages.some(m => m.includes('Feedback click=1 end=stopped')));
    }
});

test('Off suppresses both the self request on a full wipe and the first living return', () => {
    const g = wipedTeam();
    mountToggle(g).onactivate();
    g.watch(g.row[4]);
    g.die();
    g.row[3].classes.delete('Dead');
    g.advance(3000);
    assert.deepEqual(g.activations, []);
});

test('turning back on during a death or roster gap respects manual control through respawn', () => {
    for (const gap of [false, true]) {
        const g = match(['A', 'InParty'], ['B']);
        const button = mountToggle(g);
        button.onactivate();
        g.die();
        g.watch(g.cards[2]);
        if (gap) g.cards[0].classes.delete('LocalPlayer');
        button.onactivate();
        g.cards[0].classes.add('LocalPlayer');
        g.reload();
        g.advance(3000);
        assert.deepEqual(g.activations, []);
        assert.ok(g.cards[2].BHasClass('SpectatorTarget'));
        g.respawn();
        g.die();
        assert.deepEqual(g.commands, [2]);
    }
});

test('the original lane pair and party history remain available after Off', () => {
    const g = rankedPartyMatch();
    const button = mountToggle(g);
    button.onactivate();
    g.row[1].classes.delete('InParty');
    const [third, partner] = [g.row[3], g.row[6]];
    [third.actualxoffset, partner.actualxoffset] = [partner.actualxoffset, third.actualxoffset];
    g.advance(5000);
    button.onactivate();
    g.die();
    assert.deepEqual(g.commands, [3]); // Original partner moved to slot 3.
    g.respawn();
    g.clock.text = '10:01';
    g.die();
    assert.deepEqual(g.commands, [3, 1]); // Remembered party outranks the leader.
});

test('detached menus, replaced labels and retired scripts cannot change the current setting', () => {
    const g = match(['A']);
    const old = mountToggle(g);
    old.onactivate();
    g.hud.children = g.hud.children.filter(p => p.id !== 'PopupManager');
    old.onactivate();
    const button = mountToggle(g);
    checkSwitch(button, false);
    const retired = button.onactivate;
    g.reload();
    g.advance();
    retired();
    assert.equal(button.parent.children.length, 1);
    checkSwitch(button, false);
    const stale = button.onactivate;
    button.children = button.children.filter(p => p.id !== 'label');
    new Panel(button, 'label', 'Label', 'SettingLabel');
    g.advance();
    stale();
    checkSwitch(button, false);
    g.die();
    assert.deepEqual(g.activations, []);
    g.respawn();
    button.onactivate();
    checkSwitch(button, true);
    g.die();
    assert.deepEqual(g.commands, [2]);
});

test('an unavailable native switch leaves no active partial row and retries without disrupting the HUD', () => {
    const g = match(['A']);
    const { column } = cameraPopup(g.hud);
    g.$.CreatePanel = (type, ...args) => {
        if (type === 'CitadelSettingsToggle') throw new Error('private detail');
        return withSnippet(type, ...args);
    };
    g.die();
    const row = column.FindChild('AutoSpectateFriendsRow');
    assert.equal(row.visible, false);
    assert.deepEqual(g.commands, [2]);
    assert.equal(g.messages.filter(m => m.includes('Could not attach')).length, 1);
    assert.ok(!g.messages.some(m => m.includes('private detail')));
    g.$.CreatePanel = withSnippet;
    g.advance();
    assert.equal(column.children.length, 2);
    assert.equal(row.visible, true);
    const toggle = row.FindChildTraverse('AutoSpectateFriendsToggle');
    toggle.onactivate();
    checkSwitch(toggle, false);
});

test('optional local storage remembers only the toggle across new HUD roots', () => {
    const data = new Map();
    const store = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
    const first = matchWithStorage(store, ['A']);
    mountToggle(first).onactivate();
    assert.deepEqual([...data], [['auto_spectate_friends.enabled', 'off']]);
    const second = matchWithStorage(store, ['B']);
    second.die();
    assert.deepEqual(second.activations, []);
    const button = mountToggle(second);
    checkSwitch(button, false);
    button.onactivate();
    assert.deepEqual([...data], [['auto_spectate_friends.enabled', 'on']]);
    const third = matchWithStorage(store, ['C']);
    third.die();
    assert.deepEqual(third.commands, [2]);
});

test('missing, incomplete, invalid or throwing storage cannot veto the HUD choice', () => {
    function fail() { throw new Error('private detail'); }
    for (const store of [undefined, { getItem: () => 'off' }, { getItem: fail, setItem: fail },
        { getItem: () => 'unknown', setItem: fail }]) {
        const g = matchWithStorage(store, ['A']);
        const button = mountToggle(g);
        checkSwitch(button, true);
        button.onactivate();
        g.reload();
        g.advance();
        checkSwitch(button, false);
        g.die();
        assert.deepEqual(g.activations, []);
        assert.ok(!g.messages.some(m => m.includes('private detail')));
    }
});

test('only one visible popup owns the switch and native refresh cannot lose the reset action', () => {
    const g = match(['A']);
    g.$.CreatePanel = withSnippet;
    const first = cameraPopup(g.hud);
    const second = cameraPopup(g.hud);
    g.advance();
    assert.equal(first.column.children.length, 1);
    assert.equal(second.column.children.length, 1);
    first.popup.classes.add('Hidden');
    g.advance();
    assert.equal(first.column.children.length, 1);
    const row = second.column.FindChild('AutoSpectateFriendsRow');
    const toggle = row.FindChildTraverse('AutoSpectateFriendsToggle');
    toggle.onactivate();
    row.classes.delete('SettingsRowModified');
    toggle.classes.delete('NotDefaultValue');
    g.advance();
    assert.ok(row.BHasClass('SettingsRowModified'));
    checkSwitch(toggle, false);
    second.popup.visible = false;
    row.children[5].onactivate();
    g.die();
    assert.deepEqual(g.commands, []);
});

test('fallback resumes an interrupted native row without duplicating controls or dividers', () => {
    for (const failAt of [3, 7]) {
        const g = match(['A']);
        const { column } = cameraPopup(g.hud);
        let count = 0;
        g.$.CreatePanel = (...args) => {
            if (++count === failAt) throw new Error('temporary');
            return createPanel(...args);
        };
        g.advance(1500);
        const row = column.FindChild('AutoSpectateFriendsRow');
        assert.equal(column.children.length, 2);
        assert.equal(row.children.length, 6);
        assert.equal(row.FindChildrenWithClassTraverse('HR1px').length, 1);
        assert.equal(row.FindChildrenWithClassTraverse('SettingsRowResetButton').length, 1);
        checkSwitch(row.FindChildTraverse('AutoSpectateFriendsToggle'), true);
    }
});

// Registration answers whether Panorama distinguishes these names. It cannot
// establish the arguments or whether a camera request would be honored.
const recognitionNames = [
    'CitadelCopySelectedBuildContentsToClipboard', 'AutoSpectateUnknownV22',
    'CitadelSwitchSpectatorCameraToTopBarIndex', 'CitadelSwitchSpectatorCameraToSlot'
];

function recognitionFixture(fault = '', mode = 'soloBotMatch') {
    const g = laneMatch();
    const [known, bogus, top, slot] = recognitionNames;
    if (mode) g.hud.classes.add(mode);
    g.cards[1].FindChildrenWithClassTraverse('PlayerName')[0].text = 'PRIVATE_PLAYER';
    const tried = [], registered = [], removed = [];
    g.$.RegisterForUnhandledEvent = (name, callback) => {
        tried.push([name, typeof callback]);
        if ((name === bogus && fault !== 'accept bogus') || (name === known && fault === 'reject known') ||
            (name === top && fault === 'reject top') || (name === slot && fault === 'reject slot')) {
            throw new TypeError('PRIVATE_ERROR');
        }
        if (name === known && fault === 'no handle') return undefined;
        const handle = registered.length; // Zero is a valid first handle.
        registered.push([name, handle]);
        return handle;
    };
    if (fault !== 'no cleanup') g.$.UnregisterForUnhandledEvent = (name, handle) => {
        removed.push([name, handle]);
        if (fault === 'throw cleanup') throw new Error('PRIVATE_CLEANUP');
    };
    if (fault === 'no register') delete g.$.RegisterForUnhandledEvent;
    g.reload();
    const master = mountToggle(g);
    function offered(id) {
        const toggle = g.hud.FindChildTraverse(id);
        if (!toggle) return false;
        for (let panel = toggle; panel; panel = panel.GetParent()) {
            if (panel.visible === false || panel.BHasClass('Hidden')) return false;
        }
        assert.equal(toggle.paneltype, 'CitadelSettingsToggle');
        assert.equal(toggle.attrs.convar, undefined);
        assert.equal(toggle.style, undefined);
        return true;
    }
    function check(topAllowed, slotAllowed) {
        assert.equal(offered('AutoSpectateTopBarTest'), topAllowed, 'top bar / ' + fault);
        assert.equal(offered('AutoSpectateSlotTest'), slotAllowed, 'slot / ' + fault);
        assert.deepEqual(g.activations, []);
        assert.doesNotMatch(g.messages.join('\n'), /PRIVATE_|HUD read failed|Could not attach/);
    }
    return { g, master, tried, registered, removed, check };
}

test('camera recognition removes every accepted handle including zero and dispatches nothing', () => {
    for (const fault of ['', 'reject top', 'reject slot']) {
        const { g, tried, registered, removed, check } = recognitionFixture(fault);
        g.advance(9000);
        assert.deepEqual(tried.map(([name]) => name).sort(), [...recognitionNames].sort());
        assert.ok(tried.every(([, type]) => type === 'function'));
        assert.equal(registered.length, fault ? 2 : 3);
        assert.deepEqual(removed, registered);
        assert.match(g.messages.join('\n'), /Camera probe/);
        check(fault !== 'reject top', fault !== 'reject slot');
    }
});

test('failed controls or unavailable cleanup keep both trials locked and the settings loop responsive', () => {
    for (const fault of ['accept bogus', 'reject known', 'no handle', 'no register', 'no cleanup', 'throw cleanup']) {
        const { g, master, tried, registered, removed, check } = recognitionFixture(fault);
        g.advance(3000);
        check(false, false);
        assert.equal(new Set(tried.map(([name]) => name)).size, tried.length, fault);
        if (fault === 'no cleanup') assert.deepEqual(registered, []);
        if (fault === 'throw cleanup') assert.ok(removed.length);
        if (fault === 'accept bogus') assert.deepEqual(removed, registered);
        master.onactivate();
        g.advance();
        checkSwitch(master, false);
        check(false, false);
    }
});

test('leaving the Hideout rechecks both camera names once for the playable HUD', () => {
    const { g, tried, registered, removed, check } = recognitionFixture('', 'connectedToHideout');
    g.advance(3000);
    check(false, false);
    assert.deepEqual(tried.map(([name]) => name).sort(), [...recognitionNames].sort());
    g.hud.classes.delete('connectedToHideout');
    g.hud.classes.add('soloBotMatch');
    g.advance(3000);
    assert.deepEqual(tried.map(([name]) => name).sort(), recognitionNames.concat(recognitionNames).sort());
    assert.deepEqual(removed, registered);
    check(true, true);
});

test('recognition alone cannot offer camera trials in a normal, co-op or excluded HUD', () => {
    for (const mode of ['', 'connectedToBotMatch', 'TeamSpectator', 'replay_playback', 'inPostGame']) {
        const { g, check } = recognitionFixture('', mode);
        if (mode && mode !== 'connectedToBotMatch') g.hud.classes.add('soloBotMatch');
        g.advance();
        check(false, false);
    }
});

test('camera trial controls withdraw on lost bot evidence, death or disabling Auto Spectate', () => {
    for (const reason of ['mode', 'dead', 'off']) {
        const { g, master, check } = recognitionFixture();
        check(true, true);
        if (reason === 'mode') g.hud.classes.delete('soloBotMatch');
        if (reason === 'dead') g.cards[0].classes.add('Dead');
        if (reason === 'off') master.onactivate();
        g.advance();
        check(false, false);
    }
});

// Independent camera feedback. No native event changes a portrait in this
// fixture unless the test explicitly models that change.
function cameraTrial(key = 'top') {
    const { g, master } = recognitionFixture();
    const id = key === 'top' ? 'AutoSpectateTopBarTest' : 'AutoSpectateSlotTest';
    const { spec, label } = spectateBar(g, '');
    const calls = [];
    const [me, baseline, target, other] = g.cards;
    const control = () => g.hud.FindChildTraverse(id);
    const log = () => g.messages.filter(m => m.includes('Camera test')).join('\n');
    function view(card) {
        g.watch(card);
        label.text = card ? card.FindChildrenWithClassTraverse('PlayerName')[0].text : '';
        spec.actuallayoutheight = card ? 90 : 0;
    }
    view(null);
    function arm() {
        control().onactivate();
        assert.ok(control().BHasClass('ToggleOn'));
    }
    function death() {
        me.classes.add('Dead');
        g.hud.classes.add('dead');
    }
    function enter(card) {
        g.hud.classes.add('spec_mode');
        view(card);
    }
    const click = g.$.DispatchEvent;
    g.$.DispatchEvent = (...args) => {
        if (args[0] === 'Activated') return click(...args);
        calls.push([...args, g.hud.BHasClass('spec_mode')]);
    };
    function late() {
        arm();
        death();
        g.advance(3800);
        assert.deepEqual(calls, []);
        enter(baseline);
        g.advance(320);
    }
    function calibrate() {
        late();
        assert.equal(calls.length, 1);
        view(target);
        g.advance(850);
        assert.match(log(), /result=switch-confirmed/);
        assert.deepEqual(g.commands, []);
        view(null);
        g.respawn();
        assert.match(control().FindChild('label').text, /before entry/);
        assert.ok(control().BHasClass('ToggleOff'));
    }
    function check(expected) {
        assert.equal(calls.length, expected);
        assert.deepEqual(g.commands, [], 'normal clicks must not contaminate an armed death');
        assert.doesNotMatch(g.messages.join('\n'), /PRIVATE_|HUD read failed|Could not attach/);
    }
    return { g, master, me, baseline, target, other, control, log, arm, death, enter, view, label,
        late, calibrate, calls, check };
}

test('both camera names require a fresh opt-in and the same confirmed argument for early entry', () => {
    for (const key of ['top', 'slot']) for (const frame of [4, 8, 16]) {
        const t = cameraTrial(key);
        t.g.frameMs = frame;
        // Deliberately separate the numeric panel suffix from screen position.
        t.target.id = 'TopBarPlayer10';
        const event = recognitionNames[key === 'top' ? 2 : 3];
        const arg = key === 'top' ? 3 : 10;
        t.calibrate();
        assert.deepEqual(t.calls, [[event, arg, true]]);
        t.arm();
        t.death();
        t.g.advance(2350);
        t.check(1);
        t.g.advance(650);
        assert.deepEqual(t.calls, [[event, arg, true], [event, arg, false]]);
        t.view(t.target);
        t.g.advance(1000);
        assert.match(t.log(), /before entry \+/);
        assert.doesNotMatch(t.log(), /result=first-hud-match/);
        t.enter(t.target);
        t.g.advance(900);
        assert.match(t.log(), /result=first-hud-match firstMark=3 firstBar=3/);
        t.view(t.other);
        t.g.advance(10000);
        t.check(2);
        t.view(null);
        t.g.respawn();
        assert.match(t.control().FindChild('label').text, /after entry/);
        t.g.die();
        assert.deepEqual(t.g.commands, [2], 'normal selection restored');
    }
});

test('late calibration requires a distinct stable change on both indicators', () => {
    for (const result of ['ignored', 'one signal', 'wrong', 'temporary', 'throw', 'unavailable', 'target dies']) {
        const t = cameraTrial();
        const send = t.g.$.DispatchEvent;
        if (result === 'throw') t.g.$.DispatchEvent = (...args) => {
            send(...args);
            throw new TypeError('PRIVATE_DISPATCH');
        };
        t.late();
        if (result === 'one signal') t.g.watch(t.target);
        if (result === 'wrong') t.view(t.other);
        if (result === 'target dies') t.target.classes.add('Dead');
        if (result === 'unavailable') t.g.hud.classes.delete('spec_mode');
        if (result === 'temporary') {
            t.view(t.target);
            t.g.advance(200);
            t.view(t.baseline);
        }
        t.g.advance(9500);
        t.check(1);
        assert.doesNotMatch(t.log(), /switch-confirmed/);
        t.view(null);
        t.g.respawn();
        assert.match(t.control().FindChild('label').text, /after entry/);
    }
});

test('a later match, ignored early request, reset or manual switch never produces a second request', () => {
    for (const result of ['different', 'late', 'split', 'manual', 'preview']) {
        const t = cameraTrial();
        t.calibrate();
        t.arm();
        t.death();
        t.g.advance(3300);
        if (result === 'preview') t.view(t.target);
        t.g.advance(600);
        t.enter(result === 'manual' ? t.target : t.baseline);
        if (result === 'split') t.g.watch(t.target);
        t.g.advance(130);
        if (result === 'late' || result === 'split') t.view(t.target);
        if (result === 'manual') t.view(t.other);
        t.g.advance(15000);
        t.check(2);
        assert.doesNotMatch(t.log(), /result=first-hud-match/);
        assert.match(t.log(), result === 'late' || result === 'split' ? /late-match/ :
            result === 'manual' ? /view-changed/ : /unconfirmed/);
    }
});

test('an armed trial ends on cancellation, bad mapping, owner loss or early camera input', () => {
    for (const change of ['reset', 'cancel', 'master', 'reload', 'expired', 'dead', 'roster',
        'mode', 'entered', 'identity', 'slot', 'hidden', 'gap', 'replay', 'read', 'bar']) {
        const t = cameraTrial('slot');
        t.calibrate();
        t.arm();
        if (change === 'reset') t.control().parent.parent.children[5].onactivate();
        if (change === 'cancel') t.control().onactivate();
        if (change === 'master') t.master.onactivate();
        if (change === 'expired') t.g.advance(181000);
        t.death();
        t.g.advance(1100);
        if (change === 'reload') t.g.reload();
        if (change === 'dead') t.target.classes.add('Dead');
        if (change === 'roster') t.other.actualxoffset = 100;
        if (change === 'mode') t.g.hud.classes.delete('soloBotMatch');
        if (change === 'entered') t.enter(t.other);
        if (change === 'identity') t.target.FindChildrenWithClassTraverse('PlayerName')[0].text = 'PRIVATE_NEW';
        if (change === 'slot') t.target.id = 'TopBarPlayer9';
        if (change === 'hidden') t.target.visible = false;
        if (change === 'gap') t.me.classes.delete('LocalPlayer');
        if (change === 'replay') t.g.hud.classes.add('deathReplayActive');
        if (change === 'read') t.target.IsValid = () => { throw new Error('PRIVATE_STALE'); };
        if (change === 'bar') t.g.top.id = 'Gone';
        t.g.advance(600);
        t.me.classes.add('LocalPlayer');
        t.target.IsValid = () => true;
        t.g.top.id = 'TopBar';
        t.g.hud.classes.delete('deathReplayActive');
        t.g.hud.classes.add('soloBotMatch');
        t.g.advance(5000);
        assert.equal(t.calls.length, 1, change);
        if (!['reset', 'cancel', 'expired'].includes(change)) t.check(1);
    }
});

test('ambiguous IDs, a missing signal, and a change during the late baseline prevent a calibration click', () => {
    for (const reason of ['duplicate', 'out of range', 'text', 'unstable', 'missing', 'name']) {
        const t = cameraTrial('slot');
        t.arm();
        t.death();
        t.g.advance(3800);
        if (reason === 'duplicate') t.target.id = t.other.id;
        if (reason === 'out of range') t.target.id = 'TopBarPlayer12';
        if (reason === 'text') t.target.id = 'PRIVATE_SLOT';
        if (reason === 'name') t.target.FindChildrenWithClassTraverse('PlayerName')[0].text = '';
        t.enter(t.baseline);
        if (reason === 'missing') t.label.text = '';
        t.g.advance(75);
        if (reason === 'unstable') t.view(t.other);
        t.g.advance(18000);
        t.check(0);
        assert.ok(t.log().split('\n').length < 7);
    }
});

test('one-sided switches and hidden rows cannot supply a clean calibration', () => {
    for (const change of ['before', 'after', 'hidden', 'two locals', 'lost baseline']) {
        const t = cameraTrial();
        if (change === 'after' || change === 'lost baseline') {
            t.late();
            if (change === 'after') t.g.watch(t.other);
            else t.baseline.classes.add('Dead');
            t.g.advance(80);
            t.view(t.target);
        } else {
            t.arm();
            t.death();
            t.g.advance(3600);
            if (change === 'before') t.g.watch(t.other);
            if (change === 'hidden') t.me.GetParent().visible = false;
            if (change === 'two locals') t.other.classes.add('LocalPlayer');
            t.g.advance(160);
            t.enter(t.baseline);
        }
        t.g.advance(10000);
        t.check(change === 'after' || change === 'lost baseline' ? 1 : 0);
        assert.doesNotMatch(t.log(), /switch-confirmed/);
    }
});

test('an intervening marker during entry rules out a clean HUD match even with a lagging bar', () => {
    const t = cameraTrial();
    t.calibrate();
    t.arm();
    t.g.advance(800);
    assert.match(t.control().FindChild('label').text, /before entry/);
    t.death();
    t.g.advance(3900);
    t.g.hud.classes.add('spec_mode');
    t.g.watch(t.target);
    t.g.advance(50);
    t.g.watch(t.other);
    t.g.advance(50);
    t.view(t.target);
    t.g.advance(2000);
    t.check(2);
    assert.match(t.log(), /result=late-match/);
    assert.doesNotMatch(t.log(), /first-hud-match/);
});

test('ordinary play and a private match with no explicit opt-in use only the native ally button', () => {
    for (const mode of ['', 'soloBotMatch', 'connectedToBotMatch']) {
        const { g } = recognitionFixture('', mode);
        g.die();
        assert.deepEqual(g.commands, [2]);
        assert.equal(g.activations[0][0], 'Activated');
        assert.doesNotMatch(g.messages.join('\n'), /Camera test|PRIVATE_/);
    }
});

test('a successful switch alone never arms the next death, even across a menu rebuild', () => {
    const t = cameraTrial();
    t.calibrate();
    const stale = t.control().onactivate;
    t.g.hud.children = t.g.hud.children.filter(p => p.id !== 'PopupManager');
    mountToggle(t.g);
    stale();
    t.g.die();
    assert.deepEqual(t.g.commands, [2]);
    assert.equal(t.calls.length, 1);
});

test('a visible early portrait or a lost owner cancels the trial before dispatch', () => {
    for (const change of ['button', 'disconnected', 'postgame', 'off', 'replacement']) {
        const t = cameraTrial();
        t.calibrate();
        t.arm();
        t.death();
        t.g.advance(1800);
        if (change === 'button') {
            const button = t.target.FindChild('SpectatePlayerButtonPanel');
            button.visible = true;
            button.actuallayoutheight = 125;
        }
        if (change === 'disconnected') t.target.classes.add('Disconnected');
        if (change === 'postgame') t.g.hud.classes.add('GameStatePostGame');
        if (change === 'off') t.master.onactivate();
        if (change === 'replacement') {
            t.g.top.id = 'Old';
            const top = new Panel(t.g.core, 'TopBar', 'CitadelHudTopBar');
            const teams = t.g.top.FindChild('TeamsContainer');
            teams.parent = top;
            top.children.push(teams);
        }
        t.g.advance(2500);
        t.enter(t.baseline);
        t.g.advance(1500);
        t.check(1);
    }
});

test('Street Brawl calibration uses rendered order and never treats a card suffix as a top bar position', () => {
    const t = cameraTrial();
    t.g.hud.classes.add('gStreetBrawl');
    const row = t.me.GetParent();
    row.children = row.children.slice(0, 4);
    row.children.forEach((card, i) => { card.actualxoffset = 300 - i * 90; });
    t.late();
    assert.deepEqual(t.calls, [[recognitionNames[2], 1, true]]);
    t.view(t.other);
    t.g.advance(1000);
    assert.match(t.log(), /result=switch-confirmed/);
    t.check(1);
});
