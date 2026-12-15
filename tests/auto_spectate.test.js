'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '../src/auto_spectate.js'), 'utf8');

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
    const hud = new Panel(null, 'Hud', 'CitadelHud', 'WindowRoot');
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
            const names = new Panel(card, 'PlayerNameNWContainer');
            const info = new Panel(names, '', 'Panel', 'PlayerInfoContainer');
            new Panel(info, '', 'Label', 'PlayerName').text = name;
            return card;
        });
    }
    const cards = team('TeamFriendly', 'friend', [['Me', 'LocalPlayer'], ...allies], 0);
    const enemies = team('TeamEnemy', 'enemy', [['Aardvark'], ['Abe']], 6);
    const commands = [];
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
        GetContextPanel: () => top,
        Msg(message) { messages.push(message); },
        Schedule(seconds, callback) {
            queue.push({ at: now + Math.max(1, seconds * 1000), callback });
            queue.sort((a, b) => a.at - b.at);
        },
        DispatchEvent(event, command) {
            const parsed = /^citadel_spectate_topbar_player (\d+)$/.exec(command);
            if (event !== 'CitadelConCommand' || !parsed) {
                commands.push([event, command]);
                return;
            }
            const slot = Number(parsed[1]);
            commands.push(slot);
            // Native selection becomes visible to the mod on a later frame.
            const ordered = cards.slice().sort((a, b) => a.actualxoffset - b.actualxoffset);
            if (game.confirm) $.Schedule(0.016, () => watch(ordered[slot - 1]));
        }
    };
    const game = { cards, enemies, hud, commands, messages, advance, watch, die, respawn, $, confirm: true };
    vm.runInNewContext(source, { $, Date: class extends Date { static now() { return now; } } });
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

test('cycles through living party members by name, then living teammates by name', () => {
    const g = match(['Aaron'], ['Zoe', 'InParty'], ['Bella'], ['mia', 'InParty'], ['Amy', 'InParty', 'Dead']);
    g.die();
    assert.deepEqual(g.commands, [5]);
    g.cards[4].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [5, 3]);
    g.cards[2].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [5, 3, 2]);
    g.cards[1].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [5, 3, 2, 4]);
});

test('without a party, ignores enemies and unavailable allies, preserving slot numbers', () => {
    const g = match(['Ada', 'Dead'], ['Amy', 'Disconnected'], ['Zach'], ['bob']);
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

test('waits for a late party label before ordering the party', () => {
    const g = match(['Abel'], ['Zoe', 'InParty'], ['{s:player_name}', 'InParty']);
    g.$.Schedule(0.4, () => {
        g.cards[3].FindChildrenWithClassTraverse('PlayerName')[0].text = '  Anna  ';
    });
    g.die();
    assert.deepEqual(g.commands, [4]);
});

test('never passes display names to the console and breaks ties by portrait', () => {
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

test('an early command ignored during the death camera gets a late retry', () => {
    const g = match(['Amy'], ['Zoe', 'InParty']);
    g.confirm = false;
    g.die();
    g.advance(2900);
    assert.deepEqual(g.commands, [3]);
    g.watch(g.cards[1]);
    g.confirm = true;
    g.advance(4000);
    assert.deepEqual(g.commands, [3, 3]);
    assert.ok(g.cards[2].BHasClass('SpectatorTarget'));
    assert.deepEqual(g.messages, ['[Auto Spectate] Loaded.', '[Auto Spectate] Chose party member in portrait 3.']);
});

test('a missing spectator marker never causes blind cycling or endless retries', () => {
    const g = match(['Zoe']);
    g.confirm = false;
    g.die();
    g.advance(30000);
    assert.deepEqual(g.commands, [2, 2]);
    assert.equal(g.messages.filter(m => m.includes('Could not confirm')).length, 1);
});

test('walks confirmed targets with Next Player when direct selection is ignored', () => {
    const g = match(['Amy'], ['Ben'], ['Zoe', 'InParty']);
    g.watch(g.cards[1]);
    g.confirm = false;
    const dispatch = g.$.DispatchEvent;
    let current = 1;
    g.$.DispatchEvent = (event, command) => {
        dispatch(event, command);
        if (command === 'spec_next') g.$.Schedule(0.1, () => g.watch(g.cards[++current]));
    };
    g.die();
    g.advance(15000);
    const next = ['CitadelConCommand', 'spec_next'];
    assert.deepEqual(g.commands, [4, 4, next, next]);
    assert.equal(current, 3);
    assert.equal(g.messages.some(m => m.includes('Could not confirm')), false);
});

test('even a stuck Next Player command stops instead of fighting the camera', () => {
    const g = match(['Amy'], ['Zoe', 'InParty']);
    g.watch(g.cards[1]);
    g.confirm = false;
    g.die();
    g.advance(30000);
    assert.deepEqual(g.commands, [3, 3, ['CitadelConCommand', 'spec_next']]);
    assert.equal(g.messages.filter(m => m.includes('Could not confirm')).length, 1);
});

test('respawning cancels a pending retry', () => {
    const g = match(['Zoe']);
    g.confirm = false;
    g.die();
    g.respawn();
    g.advance(15000);
    assert.deepEqual(g.commands, [2]);
});

test('recognizes a unique watched name when only the spectate bar updates', () => {
    const g = match(['Zoe'], ['Amy']);
    const gameplay = new Panel(g.$.GetContextPanel().GetParent(), 'gameplay_hud');
    const container = new Panel(gameplay, 'spectate_container');
    const spec = new Panel(container, 'spectate_bar', 'CitadelHudSpectateBar', 'spectatingUnit');
    const label = new Panel(spec, '', 'Label', 'playerName');
    label.text = 'Amy';
    g.die();
    assert.deepEqual(g.commands, []);
    g.cards[2].classes.add('Dead');
    g.advance();
    assert.deepEqual(g.commands, [2]);
});

test('standalone spectators, replays and post-game screens never change targets', () => {
    for (const state of ['TeamSpectator', 'deathReplayActive', 'replay_playback', 'GameStatePostGame']) {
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
    g.advance(10000);
    assert.deepEqual(g.commands, []);
});

test('waits for spectator mode during the death animation and cancels on respawn', () => {
    const g = match(['Amy']);
    g.cards[0].classes.add('Dead');
    g.hud.classes.add('dead');
    g.advance(3100);
    assert.deepEqual(g.commands, []);
    g.hud.classes.add('spec_mode');
    g.advance(400);
    assert.deepEqual(g.commands, [2]);
    g.respawn();
    g.advance(4000);
    assert.deepEqual(g.commands, [2]);
});

test('can pass a single non-player view in the Next Player cycle', () => {
    const g = match(['Amy'], ['Zoe', 'InParty']);
    g.confirm = false;
    g.watch(g.cards[1]);
    const dispatch = g.$.DispatchEvent;
    let steps = 0;
    g.$.DispatchEvent = (event, command) => {
        dispatch(event, command);
        if (command === 'spec_next') g.watch(++steps === 1 ? null : g.cards[2]);
    };
    g.die();
    g.advance(10000);
    assert.equal(steps, 2);
    assert.ok(g.cards[2].BHasClass('SpectatorTarget'));
    assert.equal(g.messages.some(m => m.includes('Could not confirm')), false);
});
