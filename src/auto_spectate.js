// base_hud.xml owns the polling loop. A match can replace its top bar.
(() => {
    'use strict';
    // Keep console writes off the path to a ready button, even on a rerank.
    let pendingLogs = null;
    function log(message) {
        if (pendingLogs) return pendingLogs.push(message);
        try { $.Msg('[Auto Spectate] ' + message); }
        catch (_) { /* A missing console must not disable the HUD. */ }
    }

    const version = 'v22';
    const loaded = 'Loaded. Diagnostics ' + version + '.';
    log(loaded);
    const root = $.GetContextPanel();
    const hideout = ['connectedToHideout', 'InHideout', 'HideoutViewing'];
    const excluded = ['TeamSpectator', 'replay_playback', ...hideout,
        'inPostGame', 'GameStatePostGame', 'GameStatePostGamePlayOfTheGame'];
    const streetBrawl = ['gStreetBrawl', 'gamemode_streetbrawl'];
    const entryWindowMs = 400;
    const rosterGraceMs = 500;
    const followIntervalMs = 150;
    const noLanes = [...streetBrawl, 'gPVE', 'connectedToHeroTesting',
        'connectedToTutorial', 'GameStatePreGameWait'];
    // Reuse only the preference and respawn guard on a same-root script reload.
    // An old polling loop or button must never own the new camera session.
    const preferenceKey = 'auto_spectate_friends.enabled';
    const instance = {
        enabled: initialPreference(root.__autoSpectate),
        waitForLife: !!(root.__autoSpectate && root.__autoSpectate.waitForLife)
    };
    root.__autoSpectate = instance;
    let bar = null;
    let lane = null;
    let matchParty = null;
    let session = null;
    let lastStatus = '';
    let hudError = '';
    let stage = '';
    let deathNumber = 0;

    // Panel text and exception messages can contain player names. Only report
    // our own stage names and standard exception types.
    function failure(where, error) {
        let type = 'Error';
        try {
            const name = error && error.name;
            if (['TypeError', 'RangeError', 'ReferenceError'].indexOf(name) >= 0) type = name;
        } catch (_) { /* A stale panel can throw even while reporting a failure. */ }
        return where + ' (' + type + ')';
    }

    function optionalFailure(where, error) {
        if (session.warnings[where]) return;
        session.warnings[where] = true;
        log('Skipping unreadable ' + failure(where, error) + '.');
    }

    // A single polling state can last for minutes. Log only transitions.
    function status(message, prefix = '') {
        if (message !== lastStatus) log(prefix + message);
        lastStatus = message;
    }

    function preferenceStore() {
        const store = $.persistentStorage;
        return store && typeof store.getItem === 'function' && typeof store.setItem === 'function' ? store : null;
    }

    function initialPreference(previous) {
        if (previous && typeof previous.enabled === 'boolean') return previous.enabled;
        // Some clients expose no persistent storage to Panorama. Never depend
        // on it for a working toggle, or borrow another setting's convar.
        try {
            const store = preferenceStore();
            if (store) return store.getItem(preferenceKey) !== 'off';
        } catch (_) { /* Keep the established default on a fresh HUD. */ }
        return true;
    }

    function localAlive() {
        try {
            if (!bar || currentBar() !== bar) return false;
            const { local } = readTeam();
            return local && !dead(local) && !local.BHasClass('Disconnected');
        } catch (_) { return false; }
    }

    function setEnabled(enabled) {
        clearTrials('setting');
        instance.enabled = enabled;
        // Enabling while dead must not take a manual camera away. If the
        // roster is rebuilding, wait for positive evidence of life first.
        instance.waitForLife = enabled && !localAlive();
        if (session) finishFeedback('stopped');
        session = null;
        earlyLogs = null;
        status(enabled ? 'Auto Spectate on. Starts next death.' : 'Auto Spectate off.');
        try {
            const store = preferenceStore();
            if (store) store.setItem(preferenceKey, enabled ? 'on' : 'off');
        } catch (_) { /* The HUD still owns the current choice. */ }
    }

    // Find the rendered Game > Camera Settings column. Only the live HUD
    // popup owns this preference. A dashboard or an import preview cannot.
    function cameraColumn() {
        const hud = root.FindChild('Hud');
        const manager = hud && hud.FindChild('PopupManager');
        if (!manager || !manager.IsValid()) return null;
        const live = manager.FindChildrenWithClassTraverse('SettingsPopupVisible')
            .filter(p => p.IsValid() && p.visible !== false && !p.BHasClass('Hidden'));
        if (live.length !== 1) return null;
        const body = live[0].FindChildTraverse('SettingsBody');
        if (!body || !body.IsValid()) return null;
        let row = body.FindChildTraverse('CameraFOV');
        while (row && row !== body && !row.BHasClass('SettingsRow')) row = row.GetParent();
        return row && row !== body ? row.GetParent() : null;
    }

    const master = { rowId: 'AutoSpectateFriendsRow', toggleId: 'AutoSpectateFriendsToggle' };
    const experiments = [
        { key: 'top', label: 'top bar', event: 'CitadelSwitchSpectatorCameraToTopBarIndex',
            rowId: 'AutoSpectateTopBarRow', toggleId: 'AutoSpectateTopBarTest' },
        { key: 'slot', label: 'player slot', event: 'CitadelSwitchSpectatorCameraToSlot',
            rowId: 'AutoSpectateSlotRow', toggleId: 'AutoSpectateSlotTest' }
    ];
    let menuWarning = false;
    let nextMenuCheck = 0;

    function loadRow(row) {
        // Use the popup's own divider, paper, hover state, padding and reset.
        if (!row.Children().length && typeof row.BLoadLayoutSnippet === 'function') {
            try { row.BLoadLayoutSnippet('SettingsRow'); }
            catch (_) { /* Some contexts only expose the HUD's snippets. */ }
        }
        const content = row.FindChildTraverse('SettingsRowContent');
        if (content) return content;
        // Mirror the stock snippet if it isn't available across layout scopes.
        // Keep every measurement, font and color in the game's stylesheet.
        row.AddClass('SettingsRow');
        const layers = ['HR1px', 'SettingsRowBackground Shadow', 'SettingsRowBackground', 'SettingsRowIndicator'];
        // Resume from a partial build without duplicating the divider or paper.
        for (let i = row.Children().length; i < layers.length; i++) {
            $.CreatePanel('Panel', row, i === 3 ? 'NewSettingIndicator' : '', { class: layers[i] });
        }
        return $.CreatePanel('Panel', row, 'SettingsRowContent');
    }

    function displaySetting(row, toggle, option) {
        // A native refresh can reset the handle and reset button independently.
        function set(panel, name, value) {
            if (panel.BHasClass(name) !== value) panel.SetHasClass(name, value);
        }
        const enabled = option === master ? instance.enabled : !!trial && trial.option === option;
        const changed = enabled !== (option === master);
        set(toggle, 'ToggleOn', enabled);
        set(toggle, 'ToggleOff', !enabled);
        set(toggle, 'NotDefaultValue', changed);
        set(row, 'SettingsRowModified', changed);
    }

    function syncSwitch(column, option, text) {
        const { rowId, toggleId } = option;
        const holder = column.FindChild(rowId) || $.CreatePanel('Panel', column, rowId);
        let content = holder.FindChildTraverse('SettingsRowContent');
        if (!content) {
            holder.visible = false;
            content = loadRow(holder);
        }
        const row = content.GetParent();
        const reset = childWithClass(row, 'SettingsRowResetButton') || $.CreatePanel('CitadelButton', row, '', {
            class: 'XSmall Fill ResetButton SettingsRowResetButton',
            imagesrc: 's2r://panorama/images/icons/reset.vsvg'
        });
        const toggle = content.FindChild(toggleId) || $.CreatePanel('CitadelSettingsToggle', content, toggleId, {
            text, defaultvalue: option === master && instance.enabled ? 'true' : 'false'
        });
        const label = toggle.FindChild('label');
        const bound = option.binding;
        if (label && label.text !== text) label.text = text;
        if (bound && bound.column === column && bound.toggle === toggle &&
            bound.label === label && bound.reset === reset) return displaySetting(row, toggle, option);
        option.binding = null;
        holder.visible = false;
        if (!reset || !label || !toggle.FindChild('button')) return;
        row.AddClass('SettingsRowToggle');
        const binding = { column, toggle, label, reset };
        function change(enabled) {
            try {
                if (!active() || option.binding !== binding || !holder.visible || cameraColumn() !== column ||
                    column.FindChild(rowId) !== holder || holder.FindChildTraverse('SettingsRowContent') !== content ||
                    content.FindChild(toggleId) !== toggle || toggle.FindChild('label') !== label ||
                    childWithClass(row, 'SettingsRowResetButton') !== reset) return;
                if (option === master) {
                    if (enabled !== instance.enabled) setEnabled(enabled);
                } else {
                    armTrial(option, enabled);
                }
                displaySetting(row, toggle, option);
            } catch (_) { /* Ignore a popup being torn down. */ }
        }
        toggle.SetPanelEvent('onactivate', () => change(option === master ? !instance.enabled : !trial));
        reset.SetPanelEvent('onactivate', () => change(option === master));
        displaySetting(row, toggle, option);
        holder.visible = true;
        option.binding = binding;
    }

    function syncMenu() {
        // Run after the camera decision, at most once per idle interval.
        if (pollStartedAt < nextMenuCheck) return;
        nextMenuCheck = pollStartedAt + 300;
        try {
            const column = cameraColumn();
            if (!column) return;
            syncSwitch(column, master, 'Auto Spectate');
            for (const option of experiments) {
                if (!offerTrial(option)) {
                    option.binding = null;
                    const old = column.FindChild(option.rowId);
                    if (old) old.visible = false;
                    continue;
                }
                const early = trial ? trial.early : probe.proof && probe.proof.option === option;
                syncSwitch(column, option, 'Test ' + option.label + (early ? ' before entry' : ' after entry'));
            }
        } catch (error) {
            // Retry a half-built menu without flooding F7 or stopping the HUD.
            if (!menuWarning) log('Could not attach ' + failure('Auto Spectate toggle', error) + '. Retrying.');
            menuWarning = true;
        }
    }

    // Several independent mode checks walk the same HUD. Share its
    // ancestry for one poll only. A later frame can replace any owner.
    const ancestry = [];
    function hudClass(classes) {
        for (const panel of ancestry) {
            const match = classes.find(name => panel.BHasClass(name));
            if (match) return match;
        }
        return null;
    }

    function readTeam() {
        const teams = bar.FindChild('TeamsContainer');
        if (!teams) return { waiting: 'Waiting for TeamsContainer.' };
        let waiting = 'Waiting for an allied PlayersContainer.';
        for (const team of teams.Children()) {
            // "friend" is the allied *side*. Only InParty means a party member.
            if (team.BHasClass('enemy')) continue;
            const row = team.FindChildTraverse('PlayersContainer');
            if (!row || !row.IsValid()) continue;
            const cards = row.Children().filter(p =>
                (p.paneltype || p.type) === 'CitadelHudTopBarPlayer');
            const local = cards.find(p => p.BHasClass('LocalPlayer'));
            if (local && local.IsValid()) return { cards, local };
            waiting = cards.length ? 'Waiting for the LocalPlayer marker.' : 'Waiting for player portraits.';
        }
        return { waiting };
    }

    function childWithClass(parent, name) {
        return parent && parent.IsValid() && parent.Children().find(p => p.IsValid() && p.BHasClass(name));
    }

    function nameLabel(card) {
        const container = card.FindChild('PlayerNameNWContainer');
        const info = childWithClass(container, 'PlayerInfoContainer');
        return childWithClass(info || container, 'PlayerName');
    }

    function nameOf(label) {
        const value = label && label.text;
        const name = typeof value === 'string' ? value.trim() : '';
        return name === '{s:player_name}' || name === '{s:spectatedPlayerName}' ? '' : name;
    }

    function inParty(card, label) {
        // Match .InParty .PlayerName without inheriting a flag from a whole team.
        for (let p = label; p && p !== card; p = p.GetParent()) {
            if (p.BHasClass('InParty')) return true;
        }
        return card.BHasClass('InParty');
    }

    function heroOf(label) {
        const hero = label && nameOf(childWithClass(label.GetParent(), 'HeroName'));
        return hero && hero !== '{s:hero_name}' ? hero : '';
    }

    function playerTag(name) {
        let tag = 2166136261;
        for (let i = 0; i < name.length; i++) tag = Math.imul(tag ^ name.charCodeAt(i), 16777619);
        return tag;
    }

    // A reconnect can clear InParty for the rest of the match. Only a positive
    // allied marker can add a member. Never infer membership from a slot,
    // display name, current camera or the team's "friend" class.
    function rememberedPartyMember(card, label, name, marked) {
        if (!matchParty || !name) return false;
        const { members, cards } = matchParty;
        let member = members.find(m => m.card === card);
        if (!marked && !member && !members.some(m => !cards.includes(m.card))) return false;

        // A short-lived comparison value guards against reuse of a card.
        // Keep player text out of both the match record and diagnostics.
        const tag = playerTag(name);
        const knownHero = heroOf(label);
        if (member && (member.tag !== tag || (member.hero && knownHero && member.hero !== knownHero))) {
            // Reconnecting panels can briefly show placeholders. Don't use
            // this record or replace it on unconfirmed data.
            if (!marked) return false;
            members.splice(members.indexOf(member), 1);
            member = null;
        }
        // A replacement portrait needs both a matching hero and name guard.
        // A second live panel with the same name cannot inherit membership.
        if (!member && knownHero) {
            member = members.find(m => !cards.includes(m.card) && m.hero === knownHero && m.tag === tag);
            if (member) {
                if (cards.some(other => other !== card && heroOf(nameLabel(other)) === knownHero)) return false;
                member.card = card;
            }
        }
        if (member) {
            if (!member.hero && knownHero) member.hero = knownHero;
            return !marked;
        }
        if (marked && members.length < 5) members.push({ card, tag, hero: knownHero });
        return false;
    }

    function observeParty(cards, local, elapsed) {
        if (elapsed === null || (matchParty && matchParty.local !== local)) matchParty = null;
        if (elapsed === null) return;
        // Ignore small clock corrections, but never carry a late roster
        // through a fresh opening minute on a reused HUD.
        if (matchParty && elapsed < 60 && matchParty.elapsed >= 120) matchParty = null;
        if (!matchParty) matchParty = { local, members: [], scanAt: 0 };
        matchParty.cards = cards;
        if (elapsed !== undefined) matchParty.elapsed = elapsed;
    }

    // Learn outside target selection too, including the lane phase and dead
    // allies. Keep background reads off the first eligible click's path.
    function observeMarkers(cards, local) {
        if (!matchParty || pollStartedAt < matchParty.scanAt) return;
        matchParty.scanAt = pollStartedAt + 300;
        for (const card of cards) {
            if (card === local) continue;
            try {
                const label = nameLabel(card);
                const marked = inParty(card, label);
                if (marked || matchParty.members.some(m => (!m.hero && m.card === card) || !cards.includes(m.card))) {
                    rememberedPartyMember(card, label, nameOf(label), marked);
                }
            } catch (_) { /* Incomplete portraits can be sampled again on the next scan. */ }
        }
    }

    function readKills(card) {
        try {
            // The KDA row can be collapsed with Tab closed. KillStreakNum
            // is a different counter on the same portrait.
            const row = childWithClass(card.FindChildTraverse('KDAContainer'), 'KDAStats');
            const label = childWithClass(row, 'kills');
            const text = label && label.text;
            return typeof text === 'string' && /^\s*\d+\s*$/.test(text) ? Number(text) : null;
        } catch (error) {
            optionalFailure('kills', error);
            return null;
        }
    }

    function readSouls(card) {
        try {
            const label = card.FindChildTraverse('SoulsValue');
            const raw = label && label.text;
            if (typeof raw !== 'string') return null;
            // The gold label supports inline styling and abbreviated amounts.
            const value = raw.replace(/<[^>]*>/g, '').trim();
            const compact = /^(\d+(?:[.,]\d{1,3})?)\s*k$/i.exec(value);
            if (compact) return Math.round(Number(compact[1].replace(',', '.')) * 1000);
            if (/^\d+$/.test(value)) return Number(value);
            if (/^\d{1,3}([.,\s])\d{3}(?:\1\d{3})*$/.test(value)) return Number(value.replace(/\D/g, ''));
            return null;
        } catch (error) {
            optionalFailure('souls', error);
            return null;
        }
    }

    function matchTime() {
        if (hudClass(noLanes)) return null;
        const clock = gameClock();
        if (!clock) return undefined;
        const [minutes, seconds] = clock.split(':');
        return Number(minutes) * 60 + Number(seconds);
    }

    // Pair the full friendly row before removing dead or disconnected players.
    // Remember the portrait itself across deaths, even if its position changes.
    function lanePartner(cards, local, elapsed) {
        if (lane && lane.local !== local) lane = null;
        if (!lane && cards.length !== 6) return null;
        // Distinguish an unreadable clock from a known score-only matchup.
        if (elapsed === undefined) return undefined;
        if (elapsed === null || elapsed >= 600) {
            lane = null;
            return null;
        }
        if (elapsed < 60) {
            lane = null;
            if (!local.BHasClass('Dead')) return null;
        }
        if (lane) return lane.partner;
        if (cards.length !== 6) return null;
        const row = cards.slice().sort((a, b) => a.actualxoffset - b.actualxoffset);
        if (row.some((p, i) => !Number.isFinite(p.actualxoffset) ||
            (i && p.actualxoffset === row[i - 1].actualxoffset))) return null;
        const index = row.indexOf(local);
        const other = index % 2 === 0 ? index + 1 : index - 1;
        const partner = row[other];
        if (elapsed >= 60) {
            lane = { local, partner };
            log('Lane partner locked. Local portrait ' + (index + 1) + '. Partner portrait ' + (other + 1) + '.');
        }
        return partner;
    }

    // Report the first failing gate without a second read of a changing panel.
    function blockedBy(button) {
        if (!button || !button.IsValid()) return 'invalid';
        if (button.visible === false) return 'invisible';
        if (button.enabled === false) return 'disabled';
        return button.actuallayoutheight === 0 ? 'collapsed' : '';
    }

    function portrait(card, brawl = false) {
        let populated = false;
        let remembered = false;
        let party = card.BHasClass('InParty');
        try {
            const label = nameLabel(card);
            party = party || inParty(card, label);
            const name = nameOf(label);
            populated = !!name;
            remembered = rememberedPartyMember(card, label, name, party);
        } catch (error) {
            optionalFailure('player name', error);
        }
        // Empty slots can have placeholder kills.
        if (!party && !populated && (brawl || readSouls(card) === null)) return null;
        return { card, party: party || remembered, remembered, populated };
    }

    // A custom HUD can expose a laid-out button without the stock mode class.
    function exposed(button, mode) {
        return mode || (button.visible && button.actuallayoutheight > 0);
    }

    function available(card, mode) {
        const button = card.FindChild('SpectatePlayerButtonPanel');
        return !blockedBy(button) && exposed(button, mode);
    }

    function choose(cards, living, watched, partner, view, now) {
        const mode = view.mode;
        stage = 'teammate portraits';
        session.trace.rankedAt = now;
        session.trace.group = null;
        const pending = session.request;
        // The first arrival owns this choice while the button loads and
        // through any retry. A later party or lane return cannot replace it.
        if (session.wipe || (pending && pending.firstReturn)) {
            const brawl = hudClass(streetBrawl);
            const eligible = card => living.includes(card) && portrait(card, brawl);
            // The HUD cannot order two respawns seen on the same poll.
            const first = pending ? pending.target :
                eligible(watched) ? watched : living.find(eligible);
            if (!first || (pending && !eligible(first))) return null;
            return { card: first, firstReturn: true };
        }
        if (partner) {
            const present = living.includes(partner);
            const populated = present && portrait(partner);
            if (populated && (partner === watched || available(partner, mode))) {
                return { card: partner, lane: true };
            }
            // Keep the same retry when a return to the partner is interrupted.
            // Reselecting the living fallback here would grant two fresh clicks.
            const planned = pending && pending.target === partner;
            const wait = populated ? 'Waiting for lane partner button.' : 'Waiting for lane partner portrait.';
            if (planned && pending.clicked && living.includes(pending.returnFrom || pending.baseline)) {
                return { card: partner, lane: true, wait };
            }
            // Portraits can lay out on different frames. Start the grace period
            // only when another ally could actually receive a click. Keep the
            // original request so a manual camera change still wins.
            const ready = living.filter(card => card !== partner && available(card, mode));
            if (present && (populated || planned) && !session.clicked) {
                if (ready.length && !session.laneDeadline) {
                    session.laneDeadline = now + entryWindowMs;
                    if (session.entryAt === undefined) session.entryAt = now;
                }
                if (!ready.length || now < session.laneDeadline) {
                    return { card: partner, lane: true, wait: ready.length ? wait : 'Waiting for spectator mode.' };
                }
            }
            if (ready.length) living = living.filter(p => p === watched || ready.includes(p));
        }
        const brawl = hudClass(streetBrawl);
        const players = living.map(card => portrait(card, brawl)).filter(Boolean);
        const party = players.filter(p => p.party && !returnBlocked(p.card));
        // A retry can outlive the returning player's name, marker or connection.
        // Keep its budget while the original fallback is still available.
        if (!party.length && session.request && living.includes(session.request.partyFallback)) return null;
        const group = party.length ? party : players;
        // Retain only this decision's cards and parsed stats until the next choice.
        // The trace must never force a score read, even for a sole contender.
        session.trace.group = group;
        stage = 'teammate ranking';
        let leaders = group;
        let reason;
        // Compare each stat across the remaining contenders. A missing value
        // is unknown, and a real zero is a valid score.
        for (const key of brawl ? ['kills'] : ['kills', 'souls']) {
            if (leaders.length < 2) break;
            // A sole survivor or sole party member already won. Read a
            // tiebreaker only for portraits still in contention this poll.
            for (const p of leaders) p[key] = key === 'kills' ? readKills(p.card) : readSouls(p.card);
            if (leaders.some(p => p[key] === null)) continue;
            const highest = Math.max(...leaders.map(p => p[key]));
            leaders = leaders.filter(p => p[key] === highest);
            if (leaders.length === 1) reason = key;
        }
        // Leave ordinary Brawl ties to Deadlock. If it is still showing a
        // dead player, prefer the first usable living leader instead.
        if (brawl && leaders.length > 1 && (watched || !showsDead(cards, view))) {
            return { skip: leaders.some(p => p.kills === null) ?
                'Street Brawl. Kill counts unavailable. No automatic selection.' :
                'Street Brawl. Top kills tied. No automatic selection.' };
        }
        // Keep a tied leader on screen. Filtering preserves left-to-right order.
        const best = leaders.find(p => p.card === watched) ||
            (brawl && leaders.length > 1 && leaders.find(p => available(p.card, mode))) || leaders[0];
        if (!best) return null;
        if (!session.request || session.request.target !== best.card) {
            const remembered = party.filter(p => p.remembered).length;
            log('Living teammates ' + living.length + '. InParty ' + (party.length - remembered) + '.' +
                (remembered ? ' Remembered ' + remembered + '.' : ''));
            if (brawl && reason) {
                log('Street Brawl. Ranked by kills. Kills ' + best.kills + '.');
            } else if (reason) {
                if (reason === 'kills') best.souls = readSouls(best.card);
                log('Ranked by ' + reason + '. Kills ' + (best.kills === null ? 'unavailable' : best.kills) +
                    '. Souls ' + (best.souls === null ? 'unavailable' : best.souls) + '.');
            } else if (leaders.length > 1) {
                log('Scores tied or unavailable. ' +
                    (best.card === watched ? 'Keeping current target.' :
                        brawl ? 'Leaving dead player.' : 'Using leftmost tied portrait.'));
            }
        }
        best.reason = reason || (group.length === 1 ? 'only' : 'tie');
        return best;
    }

    function barName(view) {
        // Some HUDs expose only the spectate bar. Never guess between namesakes.
        const core = bar.GetParent();
        const gameplay = core && core.FindChild('gameplay_hud');
        const container = gameplay && gameplay.FindChild('spectate_container');
        const spec = container && container.FindChild('spectate_bar');
        view.barState = 'missing';
        if (!spec) return null;
        view.barState = 'inactive';
        if (!spec.BHasClass('spectatingUnit')) return null;
        // The collapsed bar can retain the last name until the new camera loads.
        // A custom HUD may show the bar without putting spec_mode on an ancestor.
        view.barState = 'collapsed';
        if (spec.visible === false || spec.actuallayoutheight === 0) return null;
        if (!view.mode && !(spec.visible && spec.actuallayoutheight > 0)) return null;
        view.barState = 'open';
        const target = spec.FindChildTraverse('spectate_target') || spec;
        return nameOf(childWithClass(target, 'playerName'));
    }

    function watchedCard(cards, living, view) {
        view.marked = living.find(card => card.BHasClass('SpectatorTarget'));
        if (view.marked) return view.marked;
        try {
            view.name = barName(view);
            if (!view.name) return null;
            // A bar still naming a dead namesake cannot confirm a living ally.
            view.matches = cards.filter(card => nameOf(nameLabel(card)) === view.name);
            return view.matches.length === 1 && living.includes(view.matches[0]) ? view.matches[0] : null;
        } catch (error) {
            view.unreadable = true;
            optionalFailure('spectate bar', error);
            return null;
        }
    }

    // Call only when neither indicator identified a living teammate. A lost
    // marker alone is never a reason to take over the camera.
    function showsDead(cards, view) {
        if (!view.mode) return false;
        try {
            return (view.matches && view.matches.length === 1 && dead(view.matches[0])) ||
                cards.some(card => dead(card) && card.BHasClass('SpectatorTarget'));
        } catch (_) { return false; }
    }

    // Read the bar independently of the marker, including dead portraits.
    // Keep only slots and fixed states. Optional panel failures cannot veto a click.
    function cameraSignals(cards, living, view) {
        try {
            // Independent samples have no selection snapshot to reuse.
            const scan = !view || view.marked || !living.length;
            if (!view) view = { mode: hudClass(['spec_mode']) };
            const marks = [];
            let row = '';
            for (let i = 0; i < cards.length; i++) {
                const card = cards[i];
                const live = living.includes(card);
                row += live ? 'L' : dead(card) ? 'D' : 'X';
                if ((!live || scan) && card.BHasClass('SpectatorTarget')) marks.push(i + 1);
            }
            let label = view.unreadable ? '?' : '-';
            try {
                const name = scan ? barName(view) : view.name;
                if (name && !view.unreadable) {
                    const matches = view.matches || cards.filter(card => nameOf(nameLabel(card)) === name);
                    label = matches.length === 1 ? cards.indexOf(matches[0]) + 1 :
                        matches.length ? 'ambiguous' : 'unknown';
                }
            } catch (_) { label = '?'; }
            return { marks, label, row, mode: view.mode, barState: view.barState };
        } catch (_) { return { marks: [], label: '?' }; }
    }

    // These HUD flags are only for F7. A stale optional panel must never
    // erase the observed camera or change whether we request our own view.
    function diagnosticFlag(name) {
        try { return hudClass([name]) ? 1 : 0; }
        catch (_) { return '?'; }
    }

    function describeCamera({ row, marks, label, mode, barState }) {
        if (row === undefined) return 'unreadable';
        return 'row=' + row + ' marks=' + (marks.join(',') || '-') + ' bar=' + label +
            ' mode=' + (mode ? 1 : 0) + ' selected=' + diagnosticFlag('player_selected') +
            ' barState=' + (label === '?' ? '?' : barState) +
            ' scoreboard=' + diagnosticFlag('wants_scoreboard');
    }

    // A handle only tests name recognition. The callback never consumes an
    // event or dispatches a camera request, even if cleanup fails.
    let probe = null;
    let trial = null;
    let probeVisited = false;

    function recognize(name) {
        let handle;
        try {
            handle = $.RegisterForUnhandledEvent(name, () => false);
        } catch (_) { return 'rejected'; }
        if (handle === false || handle == null) return 'unknown';
        try {
            if ($.UnregisterForUnhandledEvent(name, handle) === false) return 'cleanup';
        } catch (_) { return 'cleanup'; }
        return (Number.isInteger(handle) && handle >= 0) || typeof handle === 'object' ? 'ok' : 'unknown';
    }

    function checkEvents() {
        const result = {};
        if (typeof $.RegisterForUnhandledEvent !== 'function' ||
            typeof $.UnregisterForUnhandledEvent !== 'function') return { controls: 'unavailable' };
        const known = recognize('CitadelCopySelectedBuildContentsToClipboard');
        const bogus = known === 'ok' ? recognize('AutoSpectateUnknownV22') : 'skipped';
        result.controls = known + '/' + bogus;
        if (known === 'ok' && bogus === 'rejected') {
            for (const option of experiments) {
                result[option.key] = recognize(option.event);
                if (result[option.key] === 'cleanup') {
                    result.controls = 'cleanup';
                    break;
                }
            }
        }
        return result;
    }

    function clearTrials(reason) {
        if (trial) log('Camera test ' + trial.option.key + ' stopped=' + reason + '.');
        trial = null;
        if (probe) {
            probe.solo = false;
            probe.proof = null;
        }
    }

    // Only the solo flag can unlock a trial. A general bot match may be co-op.
    // Neither flag is required to run the normal portrait policy.
    function checkCamera(local) {
        probeVisited = true;
        if (!instance.enabled) return;
        if (!probe || probe.bar !== bar || probe.local !== local) {
            clearTrials('owner');
            probe = { bar, local, controls: 'unavailable' };
            try { Object.assign(probe, checkEvents()); }
            catch (_) { /* Optional API access may throw. */ }
            log('Camera probe ' + (local ? 'match' : 'hideout') + ' controls=' + probe.controls +
                ' top=' + (probe.top || 'skipped') + ' slot=' + (probe.slot || 'skipped') +
                ' solo=' + diagnosticFlag('soloBotMatch') + ' bots=' + diagnosticFlag('connectedToBotMatch'));
        }
        const solo = !!local && diagnosticFlag('soloBotMatch') === 1 &&
            !hudClass(['connectedToTutorial', 'connectedToHeroTesting', 'gPVE']);
        if (probe.solo && !solo) clearTrials('mode');
        probe.solo = solo;
    }

    function offerTrial(option) {
        return instance.enabled && !instance.waitForLife && !session && probe && probe.solo &&
            probe.controls === 'ok/rejected' && probe[option.key] === 'ok' &&
            (!trial || trial.option === option);
    }

    function trialPoll(cards, local, alive) {
        if (alive && trial && trial.start !== undefined) clearTrials('respawn');
        if (!alive && !trial && !(instance.waitForLife && probe && probe.proof)) return;
        if (trial && !alive && trial.start === undefined) {
            // Keep normal clicks out of the entire sample, including errors,
            // replays and reloads. Only the next living poll clears this guard.
            instance.waitForLife = true;
            trial.start = pollStartedAt;
            trial.mapping = trial.early;
        }
        try {
            checkCamera(local);
            if (!trial) return;
            if (!probe.solo || pollStartedAt - trial.armedAt > 180000) return clearTrials('expired');
            if (!alive) runTrial(cards, local);
        } catch (_) { clearTrials('unreadable'); }
    }

    function armTrial(option, enabled) {
        if (!enabled) {
            if (trial && trial.option === option) clearTrials('cancelled');
            return;
        }
        if (trial || !offerTrial(option) || currentBar() !== probe.bar ||
            readTeam().local !== probe.local || !localAlive()) return;
        const early = probe.proof && probe.proof.option === option ? probe.proof : null;
        trial = { option, early, armedAt: Date.now() };
        probe.proof = null;
        log('Camera test ' + option.key + ' armed=' + (early ? 'early' : 'late') + ' for one death.');
    }

    function testArgument(option, row, target) {
        // These are hypotheses for one opt-in switch. Never send the F7
        // portrait number as a player slot. Require unique, bounded card IDs.
        if (option.key === 'top') return row.indexOf(target) + 1;
        const ids = [];
        for (const card of row) {
            const match = /^TopBarPlayer([0-9]|1[01])$/.exec(card.id);
            if (!match || ids.includes(match[1])) return null;
            ids.push(match[1]);
        }
        return Number(ids[row.indexOf(target)]);
    }

    function sameTrialTarget(test, row) {
        return test.row.length === row.length && test.row.every((card, i) => card === row[i]) && livingAlly(test.target) &&
            test.tag === playerTag(nameOf(nameLabel(test.target))) &&
            test.arg === testArgument(test.option, row, test.target);
    }

    // The first trial observes native entry, then requests a DIFFERENT ally.
    // A second opt-in may reuse only an independently confirmed mapping.
    function runTrial(cards, local) {
        const t = trial;
        const now = pollStartedAt;
        const elapsed = now - t.start;
        const row = cards.slice().sort((a, b) => a.actualxoffset - b.actualxoffset);
        if (row.length !== (hudClass(streetBrawl) ? 4 : 6) || !visibleRoster(row, local) ||
            row.some((p, i) =>
                !Number.isFinite(p.actualxoffset) || (i && p.actualxoffset === row[i - 1].actualxoffset) ||
                !nameOf(nameLabel(p)))) return clearTrials('roster');
        if (t.mapping && !sameTrialTarget(t.mapping, row)) return clearTrials('target');
        const signals = cameraSignals(row, row.filter(livingAlly));
        const { marks, label, mode } = signals;
        if (!signals.row || marks.length > 1 || (label !== '-' && !Number.isInteger(label))) {
            return clearTrials('ambiguous');
        }
        const mark = marks[0];
        const view = mark && mark === label && livingAlly(row[mark - 1]) ? row[mark - 1] : null;
        if (elapsed > 8000 || (t.last !== undefined && now - t.last > 300)) return clearTrials('timeout');
        t.last = now;
        if (mode && !t.entry) {
            t.entry = now;
            log('Camera test ' + t.option.key + ' entry +' + elapsed + 'ms ' + describeCamera(signals));
        }
        if (t.entry && !mode) return clearTrials('left-mode');

        if (t.sent === undefined) {
            if (t.early) {
                // Even a single existing signal could mean a manual choice.
                if (mode || mark || label !== '-' || elapsed > 3200 || available(t.mapping.target, false)) {
                    return clearTrials('already-entered');
                }
                if (elapsed < 2500) return;
            } else {
                // The bar and marker can update on different frames. Preserve
                // even a one-sided choice before the two channels agree.
                for (const signal of [mark, label]) {
                    const card = row[signal - 1];
                    if (!card || !livingAlly(card)) continue;
                    if (t.initial && t.initial !== card) return clearTrials('baseline-changed');
                    t.initial = card;
                }
                if (!mode) return;
                if (!t.baseline) {
                    if (!view) return;
                    t.baseline = view;
                    t.since = now;
                    return;
                }
                if (view !== t.baseline) return clearTrials('baseline-changed');
                if (now - t.since < 150) return;
                const target = row.find(card => card !== view && livingAlly(card));
                if (!target) return clearTrials('no-alternative');
                const arg = testArgument(t.option, row, target);
                if (arg === null) return clearTrials('unmapped');
                t.mapping = { option: t.option, target, row, arg, tag: playerTag(nameOf(nameLabel(target))) };
            }

            const { target, arg } = t.mapping;
            const current = readTeam();
            if (current.local !== local || current.cards.length !== row.length ||
                current.cards.some(card => !row.includes(card)) || !visibleRoster(row, local) ||
                !sameTrialTarget(t.mapping, row) || !hudClass(['soloBotMatch']) || hudClass(excluded) ||
                hudClass(['deathReplayActive']) || currentBar() !== bar || bar.__autoSpectate ||
                !active() || trial !== t || !instance.enabled) return clearTrials('stale');
            t.sent = now;
            log('Camera test ' + t.option.key + ' request=' + (t.early ? 'early' : 'late') +
                ' +' + elapsed + 'ms arg=' + arg + ' target=' + (row.indexOf(target) + 1) +
                ' ' + describeCamera(signals));
            try { $.DispatchEvent(t.option.event, arg); }
            catch (_) { return clearTrials('dispatch-error'); }
            return;
        }

        // Ignore the dispatch return value. Capture the first live signals
        // separately, so a late switch cannot pass for a clean first view.
        const target = t.mapping.target;
        const index = row.indexOf(target) + 1;
        if (!mode) {
            if ((mark && mark !== index) || (label !== '-' && label !== index)) return clearTrials('other-view');
            if (!t.preview && (mark || label !== '-')) {
                t.preview = true;
                log('Camera test ' + t.option.key + ' before entry +' + elapsed + 'ms ' + describeCamera(signals));
            }
            return;
        }
        if (mark && !t.firstMark) t.firstMark = mark;
        if (label !== '-' && !t.firstBar) t.firstBar = label;
        const different = [mark, label].filter(n => Number.isInteger(n) && n !== index);
        if (different.length) t.otherSeen = true;
        if (!t.early && (!livingAlly(t.baseline) || different.some(n => row[n - 1] !== t.baseline))) {
            return clearTrials('view-changed');
        }
        if (t.match === undefined && now - (t.early ? t.entry : t.sent) >= 1000) {
            log('Camera test ' + t.option.key + ' result=unconfirmed ' + describeCamera(signals));
            return clearTrials('timeout');
        }
        if (view === target) {
            if (t.match === undefined) {
                t.match = now;
                log('Camera test ' + t.option.key + ' match +' + elapsed + 'ms ' + describeCamera(signals));
            }
            if (now - t.match >= 400) {
                const result = t.early ? (t.otherSeen ? 'late-match' : 'first-hud-match') : 'switch-confirmed';
                log('Camera test ' + t.option.key + ' result=' + result + ' firstMark=' + t.firstMark +
                    ' firstBar=' + t.firstBar + ' heldMs=' + (now - t.match));
                if (!t.early) probe.proof = t.mapping;
                trial = null;
            }
        } else if (t.match !== undefined) {
            clearTrials('view-changed');
        }
    }

    function finishFeedback(outcome) {
        const trace = session.trace;
        const f = trace.feedback;
        if (!f) return;
        trace.feedback = null;
        log('Feedback click=' + session.clicks + ' end=' + outcome + ' polls=' + f.polls +
            ' firstPollMs=' + f.first + ' maxGapMs=' + f.maxGap +
            ' firstMarkMs=' + f.marker + ' firstBarMs=' + f.bar + ' flushMs=' + f.flushMs);
    }

    // Three read-only samples bridge the first gap after confirmation.
    // Never run selection here. Flush their text with the next normal tick.
    let earlyLogs;
    function sampleFollow(tail) {
        if (tail.cancelled || tail.polls || !session || session.trace.tail !== tail) return;
        tail.cancelled = true; // A stale owner or failed read retires this batch.
        try {
            const now = Date.now();
            if (!active() || now - tail.at >= followIntervalMs || session.following !== tail.card ||
                currentBar() !== bar || bar.__autoSpectate) return;
            for (let panel = bar; panel; panel = panel.GetParent()) ancestry.push(panel);
            if (hudClass(excluded) || hudClass(['deathReplayActive'])) return;
            const { cards, local } = readTeam();
            if (local !== session.local || !local.BHasClass('Dead') || local.BHasClass('Disconnected') ||
                !cards.includes(tail.card) || !tail.card.IsValid()) return;
            cards.sort((a, b) => a.actualxoffset - b.actualxoffset);
            const state = describeCamera(cameraSignals(cards, cards.filter(livingAlly)));
            if (state === 'unreadable') return;
            if (!earlyLogs) earlyLogs = [];
            earlyLogs.push('Follow +' + (now - session.startedAt) + 'ms afterMatchMs=' + (now - tail.at) +
                ' target=' + (cards.indexOf(tail.card) + 1) + ' ' + state + ' sample=early');
            tail.cancelled = false;
        } catch (_) { /* Optional reads must not affect the regular loop. */ }
        finally { ancestry.length = 0; }
    }

    function scheduleSamples(tail) {
        try {
            for (const delay of [0.035, 0.075, 0.115]) $.Schedule(delay, () => sampleFollow(tail));
        } catch (_) { tail.cancelled = true; }
    }

    // The three ordinary follow polls continue on their original schedule.
    function traceFollow(cards, living, view, now) {
        const tail = session.trace.tail;
        if (now - tail.at > 750) {
            session.trace.tail = null;
            return;
        }
        if (++tail.polls === 3) session.trace.tail = null;
        try {
            const ordered = cards.slice().sort((a, b) => a.actualxoffset - b.actualxoffset);
            const state = describeCamera(cameraSignals(ordered, living, view));
            if (tail.polls === 1 || tail.state !== state) {
                log('Follow +' + (now - session.startedAt) + 'ms afterMatchMs=' + (now - tail.at) +
                    ' target=' + (ordered.indexOf(tail.card) + 1) + ' ' + state);
            }
            tail.state = state;
        } catch (_) { session.trace.tail = null; }
    }

    // Only format the stats already read by selection. Never fetch labels for F7.
    function contenders(cards, group) {
        const stat = value => Number.isFinite(value) ? value : '-';
        return group && group.map(p =>
            (cards.indexOf(p.card) + 1) + (p.remembered ? 'r' : p.party ? 'p' : 't') +
            '/' + stat(p.kills) + '/' + stat(p.souls)).join(',') || '-';
    }

    // Format after the native call or on a no-click match.
    function traceEntry(cards, slot, now) {
        const trace = session.trace;
        if (!trace.entries) return;
        trace.entries--;
        const previous = trace.waitAt === undefined ? '-' :
            trace.waitSlot + '/' + trace.waitReason + '/' + (now - trace.waitAt);
        trace.waitAt = undefined;
        log('Entry +' + (now - session.startedAt) + 'ms target=' + slot + ' pollGapMs=' + pollGap +
            ' scheduledMs=' + scheduledMs + ' lastWait=' + previous +
            ' rankAgeMs=' + (now - trace.rankedAt) + ' contenders=' + contenders(cards, trace.group));
    }

    function traceCamera(cards, living, view, now, phase, button, gate = '-') {
        const trace = session.trace;
        const elapsed = now - session.startedAt;
        const request = session.request;
        const slot = cards.indexOf(request.target) + 1;
        const sample = phase === 'wait' || phase === 'pending';
        const feedback = trace.feedback;
        if (phase === 'wait') {
            trace.waitAt = now;
            trace.waitSlot = slot;
            trace.waitReason = gate === '-' ? button : gate;
            const entering = session.entryAt !== undefined && now - session.entryAt < entryWindowMs;
            if (!trace.samples || !(entering || (elapsed >= 3000 && elapsed < 5000))) return;
        } else if (phase === 'pending' || phase === 'match') {
            // A late match is still informative after the retry deadline
            // when the control stayed blocked and no second click was sent.
            if (!feedback && (phase === 'pending' || !trace.events)) return;
            // Include the observed 100–150 ms responses before thinning optional
            // reads. The first matching poll always captures both HUD signals.
            if (phase === 'pending' && (now - request.sentAt > 160 || feedback.polls > 64)) {
                if (now < feedback.nextSample) return;
                feedback.nextSample = now + 100;
            }
        } else if (!trace.events) return;

        const signals = cameraSignals(cards, living, view);
        const { marks, label } = signals;
        const state = describeCamera(signals);
        if (feedback && (phase === 'pending' || phase === 'match')) {
            const delay = now - request.sentAt;
            if (feedback.marker === '-' && marks.includes(slot)) feedback.marker = delay;
            if (feedback.bar === '-' && label === slot) feedback.bar = delay;
            if (phase === 'match') finishFeedback('match');
        }
        if (phase === 'match' || phase === 'already') {
            trace.tail = { at: now, card: request.target, polls: 0 };
        }
        const detail = 'target=' + slot + ' button=' + button + ' rule=' + request.rule + ' ' + state +
            (gate === '-' ? '' : ' gate=' + gate);
        if (sample) {
            if (!trace.samples || (phase === trace.phase && detail === trace.last)) return;
            trace.samples--;
        } else {
            if (!trace.events) return;
            trace.events--;
        }
        trace.phase = phase;
        trace.last = detail;
        const delay = phase === 'match' ? ' after=' + (now - request.sentAt) + 'ms' : '';
        log('Camera +' + elapsed + 'ms ' + phase + delay + ' ' + detail);
    }

    function follow(card, { verified = true, automatic = false } = {}) {
        finishFeedback('stopped');
        session.trace.group = null;
        session.trace.waitAt = undefined;
        if (!card) session.trace.tail = null;
        // A flickering death flag or a blocked return is not a second wipe.
        if (card && verified) session.selfRequested = false;
        if (card && (!automatic || (session.request && session.request.partyFallback &&
            card !== session.request.partyFallback))) session.interrupted = null;
        session.hiddenFollow = false;
        session.following = card;
        session.verified = verified;
        session.automatic = automatic;
        session.request = null;
        if (!card) session.result = '';
    }

    // A HUD change alone cannot identify who moved the camera.
    function cameraChange(cards, card, now) {
        finishFeedback('camera-change');
        if (++session.changes > 6) {
            if (session.changes === 7) {
                status('Camera changed repeatedly. Further changes counted at respawn.');
                session.result = lastStatus;
            }
            return follow(card);
        }
        let slot = '?';
        try {
            slot = cards.slice().sort((a, b) => a.actualxoffset - b.actualxoffset).indexOf(card) + 1;
        } catch (_) { /* The position is optional. */ }
        status('Camera changed to another living teammate.' +
            ' Following that choice. Portrait ' + slot + ' at +' + (now - session.startedAt) + 'ms.');
        session.result = lastStatus;
        follow(card);
    }

    function dead(card) {
        return card.BHasClass('Dead') || card.BHasClass('PermaDeath');
    }

    function livingAlly(card) {
        return card.IsValid() && !card.BHasClass('LocalPlayer') && !dead(card) &&
            !card.BHasClass('Disconnected') && card.visible !== false;
    }

    function visibleRoster(cards, local) {
        const row = local.GetParent();
        for (let panel = row; panel; panel = panel.GetParent()) {
            if (!panel.IsValid() || panel.visible === false) return false;
            if (panel === bar) {
                return local.BHasClass('Dead') && cards.every(card => card.IsValid() &&
                    card.GetParent() === row && card.visible !== false && !card.BHasClass('Disconnected') &&
                    card.BHasClass('LocalPlayer') === (card === local));
            }
        }
        return false;
    }

    // An unavailable team is not proof of a wipe. Never promote a missing
    // portrait, hidden row or disconnect to evidence of a death.
    function wiped(cards, local) {
        const brawl = hudClass(streetBrawl);
        if ((!brawl && hudClass(noLanes)) || cards.length !== (brawl ? 4 : 6)) return false;
        return visibleRoster(cards, local) && cards.every(dead);
    }

    // The local portrait is a separate, one-shot request. Never add it to
    // teammate ranking, enter retry polling or delay a living ally for feedback.
    function waitForReturn(cards, local, now) {
        status('Waiting for a living teammate.');
        if (!wiped(cards, local)) return;
        if (!session.wipe) {
            session.wipe = {};
            session.clockBaseline = null;
            session.laneDeadline = 0;
            log('Team wipe at +' + (now - session.startedAt) + 'ms. Waiting for first return.');
        }
        const wipe = session.wipe;
        const mode = hudClass(['spec_mode']);
        if (!mode || wipe.done || (session.selfRequested && wipe.sentAt === undefined)) return;
        cards.sort((a, b) => a.actualxoffset - b.actualxoffset);
        const slot = cards.indexOf(local) + 1;
        const signals = cameraSignals(cards, [], { mode });
        const { marks, label } = signals;
        const self = marks.includes(slot) || label === slot;
        if (wipe.sentAt !== undefined) {
            if (self || now - wipe.sentAt >= 1000) {
                wipe.done = true;
                log('Wipe feedback after=' + (now - wipe.sentAt) + 'ms local=' + slot + ' ' + describeCamera(signals));
            }
            return;
        }
        // Leave the native death view alone unless the HUD identifies another
        // portrait. Either indicator on self is enough to suppress the click.
        if (self || (!marks.length && typeof label !== 'number')) return;
        const state = describeCamera(signals);
        const button = local.FindChild('SpectatePlayerButtonPanel');
        if (blockedBy(button) || button.GetParent() !== local || !wiped(cards, local)) return;
        if (!instance.enabled || !session) return;
        session.selfRequested = true;
        wipe.sentAt = Date.now();
        session.clicks++;
        log('Activating portrait ' + slot + ' (wipe, self only). At +' +
            (wipe.sentAt - session.startedAt) + 'ms. ' + state);
        try {
            $.DispatchEvent('Activated', button, 'mouse');
        } catch (error) {
            log(failure('Activation failed', error) + ' on local portrait during wipe.');
        }
    }

    function sinceDeath(now) {
        return ((now - session.startedAt) / 1000).toFixed(1) + 's';
    }

    // A death cancels the camera request. Keep only its retry budget while
    // the original fallback is alive, so a bouncing flag cannot renew it.
    function interruptedReturn(card) {
        return session.interrupted && session.interrupted.find(r => r.target === card);
    }

    function returnBlocked(card) {
        const prior = interruptedReturn(card);
        return prior && (prior.attempts >= 2 || pollStartedAt < prior.nextAt);
    }

    function canReturnToParty(current, living, mode) {
        if (!session.verified || !matchParty || matchParty.elapsed === undefined || matchParty.elapsed < 600) return false;
        const candidate = matchParty.members.some(({ card }) => {
            if (card === current || !living.includes(card) || returnBlocked(card) || !available(card, mode)) return false;
            const player = portrait(card);
            return player && player.party;
        });
        if (!candidate) return false;
        const target = portrait(current);
        return target && target.populated && !target.party;
    }

    function traceGap(kind, state, now, since) {
        if (!session.trace.gaps) return;
        session.trace.gaps--;
        log('Gap +' + (now - session.startedAt) + 'ms kind=' + kind + ' state=' + state +
            (since === undefined ? '' : ' durationMs=' + (now - since)));
    }

    // An in-flight click can outlive a single portrait layout pass. Retain
    // that exact card and its original retry deadline for at most one normal
    // follow interval. No hidden or omitted card can receive a request.
    function pendingGap(cards, local, living, now) {
        const request = session.request;
        const card = request.target;
        const present = cards.includes(card);
        try {
            if (!card.IsValid() || dead(card) || card.BHasClass('Disconnected') ||
                card.BHasClass('LocalPlayer') || card.GetParent() !== local.GetParent() ||
                (present ? card.visible !== false : cards.length >= request.teamSize)) return false;
        } catch (_) { return false; } // Detached cards can throw even after IsValid().
        // The omitted player can still be a namesake on a stale bar.
        const row = present ? cards : cards.concat(card);
        const watched = watchedCard(row, living, { mode: hudClass(['spec_mode']) });
        if (watched && (watched !== request.baseline || request.firstReturn || request.recovery)) {
            cameraChange(row, watched, now);
            return true;
        }
        if (request.gapAt === undefined) {
            request.gapAt = now;
            traceGap('pending', present ? 'hidden' : 'missing', now);
        }
        if (now - request.gapAt < followIntervalMs) return true;
        traceGap('pending', 'expired', now, request.gapAt);
        return false;
    }

    function update(cards, local, partner, elapsed) {
        const now = Date.now();
        if (!session) {
            log('Death ' + (++deathNumber) + ' / ' + version + ' / clockSeconds=' +
                (Number.isFinite(elapsed) ? elapsed : '-') + ' pollGapMs=' + pollGap);
            status('Local death detected.');
            session = { local, startedAt: now, recoverAt: 0, recovered: false,
                following: null, request: null, result: '', warnings: {},
                trace: { samples: 8, events: 8, entries: 4, gaps: 6 }, clicks: 0, changes: 0 };
        }
        // Count update polls even if this one ends in a timeout or a manual
        // change. A pause shows up as a gap, never as synthetic feedback.
        const feedback = session.trace.feedback;
        if (feedback) {
            if (feedback.polls === 0) feedback.first = now - feedback.previous;
            feedback.polls++;
            feedback.maxGap = Math.max(feedback.maxGap, now - feedback.previous);
            feedback.previous = now;
        }
        stage = 'living teammates';
        const living = cards.filter(livingAlly);
        // Test the previous target first. Deadlock may already have moved the
        // camera elsewhere in the same frame that the watched player died.
        const previous = session.following || (session.request && session.request.target);
        // Don't restart a pending return if the member's connection bounces
        // while the original fallback is still alive.
        const returning = session.request && living.includes(session.request.partyFallback);
        if (session.request && session.request.gapAt !== undefined && living.includes(previous)) {
            traceGap('pending', 'restored', now, session.request.gapAt);
            delete session.request.gapAt;
        }
        if (returning && !living.includes(previous) && cards.includes(previous) && dead(previous)) {
            const { target, partyFallback, attempts, nextAt, clicked } = session.request;
            const prior = (session.interrupted || []).filter(r => r.target !== target && cards.includes(r.target));
            if (attempts) prior.push({ target, attempts, nextAt });
            session.interrupted = prior;
            // The fallback was confirmed before this promotion. If the game
            // lands on the dead member late, recover that same living choice.
            follow(partyFallback, { automatic: true });
            if (clicked) {
                session.recovered = false;
                session.recoverAt = 0;
            }
            session.result = 'Party target died before confirmation. Resuming living fallback.';
            status(session.result);
        } else if (previous && !living.includes(previous) && !returning) {
            if (session.request && session.request.clicked && pendingGap(cards, local, living, now)) return;
            // A hidden portrait alone can't tell us the camera moved. Check
            // again on the next ordinary follow poll, unless the HUD already
            // shows a different teammate or the current target is unavailable.
            if (session.following && session.verified && cards.includes(previous) &&
                previous.IsValid() && previous.visible === false && !dead(previous) &&
                !previous.BHasClass('Disconnected') && !previous.BHasClass('LocalPlayer')) {
                const view = { mode: hudClass(['spec_mode']) };
                const changed = watchedCard(cards, living, view);
                if (changed) return cameraChange(cards, changed, now);
                if (!session.hiddenFollow && !showsDead(cards, view)) {
                    traceGap('follow', 'hidden', now);
                    session.hiddenFollow = true;
                    return;
                }
            }
            session.interrupted = null;
            const reason = !cards.includes(previous) || !previous.IsValid() ? 'left the team' :
                previous.BHasClass('Disconnected') ? 'disconnected' :
                dead(previous) ? 'died' : 'became unavailable';
            session.recovered = false;
            log('Previous target ' + reason + '. At +' + (now - session.startedAt) + 'ms.');
            follow(null);
        }
        if (session.hiddenFollow) session.hiddenFollow = false;
        if (!living.length) return waitForReturn(cards, local, now);

        stage = 'watched portrait';
        const mode = hudClass(['spec_mode']);
        const view = { mode };
        const watched = watchedCard(cards, living, view);
        // If the camera leaves a confirmed living ally for a dead portrait,
        // resume that exact choice once. Do not rerank a manual selection.
        const queued = session.request;
        if (queued && queued.recovery && !queued.clicked && !watched && !showsDead(cards, view)) {
            return follow(queued.target, { automatic: queued.automatic });
        }
        if (!watched && session.following && session.verified && !session.recovered &&
            now >= session.recoverAt && showsDead(cards, view) && available(session.following, mode)) {
            const target = session.following;
            const automatic = session.automatic;
            follow(null);
            session.trace.rankedAt = now;
            session.request = { target, recovery: true, automatic, rule: 'resume-living', attempts: 0, nextAt: 0 };
        }
        const pending = session.request;
        const fixed = session.wipe || (pending && (pending.firstReturn || pending.recovery));
        if (session.trace.tail) traceFollow(cards, living, view, now);
        if (session.entryAt === undefined && (mode || watched)) session.entryAt = now;
        // Give a transient GameTime failure one more poll before relying on
        // the saved lane (or scores). Still observe manual switches immediately.
        const waitForClock = !fixed && partner === undefined && !session.missingClock;
        session.missingClock = partner === undefined;
        if (session.missingClock) partner = lane && lane.partner;
        // The first watched marker can be Deadlock's default camera. A
        // change between two living portraits while waiting is a choice.
        const before = pending ? pending.baseline : session.clockBaseline;
        session.clockBaseline = waitForClock && !pending && !session.following ? watched : null;
        if (watched && (!pending || watched !== pending.target)) {
            // Switching away from a dead view to any other living ally can
            // be a manual choice, even when there was no living baseline.
            if ((pending && fixed) || (before && before !== watched && living.includes(before))) {
                return cameraChange(cards, watched, now);
            }
            if (pending) pending.baseline = watched;
        }
        const returnFrom = session.following;
        const baseline = watched || (session.verified ? returnFrom : null);
        if (session.following) {
            if (watched && watched !== session.following) return cameraChange(cards, watched, now);
            if (watched && !session.verified) {
                status('HUD confirmed the target after retries stopped.');
                session.result = lastStatus;
                return follow(watched, { automatic: session.automatic });
            }
            // Only leave an automatic fallback for a higher priority group.
            // Never chase score changes or switch between living party allies.
            if (waitForClock || !session.automatic) return;
            if (partner) {
                if (partner === returnFrom || !living.includes(partner) ||
                    !available(partner, mode) || !portrait(partner)) return;
            } else if (!canReturnToParty(returnFrom, living, mode)) return;
            follow(null);
        }
        if (waitForClock && (!pending || watched !== pending.target)) return;
        // Hero Sandbox can display portraits in reverse child order.
        stage = 'portrait order';
        cards.sort((a, b) => a.actualxoffset - b.actualxoffset);
        if (pending && pending.clicked && now >= pending.nextAt && watched !== pending.target) {
            finishFeedback('timeout');
        }
        // Keep priority current while waiting for the button and before a retry.
        if (!pending || (!pending.recovery && pending.attempts < 2 && now >= pending.nextAt && watched !== pending.target)) {
            const best = choose(cards, cards.filter(card => living.includes(card)), watched, partner, view, now);
            if (!best) return status('Waiting for a populated teammate portrait.');
            if (best.skip) {
                // Drop even a queued retry. Observe the native camera without clicking.
                if (!session.trace.skipped) {
                    session.trace.skipped = true;
                    log('Brawl skip +' + (now - session.startedAt) + 'ms contenders=' +
                        contenders(cards, session.trace.group));
                }
                follow(watched);
                status(best.skip);
                session.result = lastStatus;
                return;
            }
            if (!pending || pending.target !== best.card) {
                const partyFallback = pending ? pending.partyFallback : (!partner && best.party && returnFrom);
                const prior = partyFallback && interruptedReturn(best.card);
                session.request = { target: best.card, baseline, returnFrom, partyFallback,
                    firstReturn: best.firstReturn, nextAt: 0,
                    attempts: Math.max(pending ? pending.attempts : 0, prior ? prior.attempts : 0) };
                session.wipe = null;
                log('Chose ' + (best.firstReturn ? 'first return' :
                    best.lane ? 'lane partner' : best.party ? 'party member' : 'teammate') +
                    ' in portrait ' + (cards.indexOf(best.card) + 1) + '.');
            }
            // The winner can stay the same while the basis for choosing them changes.
            session.request.rule = best.firstReturn ? 'first-return' : best.lane ? 'lane' :
                (best.remembered ? 'remembered/' : best.party ? 'party/' : 'team/') + best.reason;
            if (best.wait) {
                traceCamera(cards, living, view, now, 'wait', 'lane');
                return status(best.wait);
            }
        }
        stage = 'camera target';
        const request = session.request;
        const limit = request.recovery ? 1 : 2;
        const automatic = request.recovery ? request.automatic : !request.firstReturn;
        const slot = cards.indexOf(request.target) + 1;
        if (watched === request.target) {
            if (!request.clicked) traceEntry(cards, slot, now);
            const source = view.marked ? 'SpectatorTarget' : 'spectate bar';
            traceCamera(cards, living, view, now, request.clicked ? 'match' : 'already', '-');
            status((request.clicked ? 'Confirmed' : 'Already watching') + ' portrait ' + slot +
                ' via ' + source + '.');
            session.result = lastStatus;
            return follow(watched, { automatic });
        }
        if (now < request.nextAt) return traceCamera(cards, living, view, now, 'pending', '-');
        if (request.attempts >= limit) {
            const reason = watched ? 'Another portrait is selected.' : 'No watched portrait detected.';
            status('Could not confirm portrait ' + slot + '. ' + reason + ' Stopping retries.');
            const fallback = living.includes(request.target) ? request.target : request.partyFallback;
            return follow(watched || fallback, { verified: !!watched, automatic: !watched && automatic });
        }

        // Each portrait owns a button with the same ID. Resolve it on the
        // selected ally again on every attempt, never on the whole top bar.
        stage = 'spectate button';
        const button = request.target.FindChild('SpectatePlayerButtonPanel');
        if (!button || !button.IsValid()) {
            traceCamera(cards, living, view, now, 'wait', 'missing', button ? 'invalid' : 'absent');
            return status('Missing button on portrait ' + slot + '.');
        }
        if (!exposed(button, mode)) {
            traceCamera(cards, living, view, now, 'wait', 'hidden');
            return status('Waiting for spectator mode.');
        }
        const blocked = blockedBy(button);
        if (blocked) {
            traceCamera(cards, living, view, now, 'wait', 'blocked', blocked);
            return status('Button unavailable on portrait ' + slot + '.');
        }
        traceCamera(cards, living, view, now, 'before', 'ready');
        // A death or local respawn can land while the HUD lays out the button.
        if (!local.BHasClass('Dead') || button.GetParent() !== request.target ||
            !livingAlly(request.target) || !instance.enabled || !session) return;
        request.attempts++;
        request.clicked = true;
        request.teamSize = cards.length;
        // Dispatch before writing click diagnostics. The watched card is the
        // pre-click snapshot, even if the game switches synchronously.
        let failed;
        session.clicks++;
        request.sentAt = Date.now();
        request.nextAt = request.sentAt + 1000;
        // Switching among living allies cannot rearm recovery or shorten
        // the retry interval while dead markers flicker.
        session.recoverAt = request.nextAt;
        if (request.recovery) session.recovered = true;
        try {
            $.DispatchEvent('Activated', button, 'mouse');
        } catch (error) {
            failed = failure('Activation failed', error);
        }
        const callMs = Date.now() - request.sentAt;
        traceEntry(cards, slot, now);
        if (session.clicks <= 4) {
            session.trace.feedback = { polls: 0, first: '-', maxGap: 0, previous: request.sentAt,
                marker: '-', bar: '-', nextSample: 0 };
        }
        if (!session.clicked) {
            session.clicked = true;
            log(session.entryAt === undefined ? 'First click attempt via visible button only.' :
                'First click attempt ' + (now - session.entryAt) + 'ms after first spectator HUD signal.');
        }
        const detail = 'portrait ' + slot + ' (attempt ' + request.attempts + '/' + limit + ').';
        log('Dispatch +' + (request.sentAt - session.startedAt) + 'ms. Poll work ' +
            (request.sentAt - pollStartedAt) + 'ms. callMs=' + callMs);
        log('Before activation / ' + sinceDeath(now) + ' / ' +
            (watched ? 'Watching portrait ' + (cards.indexOf(watched) + 1) + '.' : 'No watched portrait detected.'));
        status('Activating ' + detail);
        session.result = (failed ? 'Activation failed on ' : 'Unconfirmed ') + detail;
        if (failed) log(failed + ' on ' + detail);
    }

    function missingPanel(name) {
        // Reuse the roster deadline. Only the same live bar and local player
        // may resume, and no requests run while the HUD is incomplete.
        let valid = false;
        try { valid = session && bar && bar.IsValid(); } catch (_) { /* Retire a stale owner. */ }
        if (valid && (!session.rosterDeadline || pollStartedAt < session.rosterDeadline)) {
            if (matchParty && !matchParty.missingAt) matchParty.missingAt = pollStartedAt;
            if (session.hudGapAt === undefined) {
                session.hudGapAt = pollStartedAt;
                traceGap('hud', 'missing', pollStartedAt);
            }
            return pauseDeath('Waiting for ' + name + '.');
        }
        if (session && session.hudGapAt !== undefined) traceGap('hud', 'expired', pollStartedAt, session.hudGapAt);
        bar = null;
        matchParty = null;
        lane = null;
        session = null;
        status('Waiting for ' + name + '.');
    }

    function pauseDeath(message, replay = false) {
        if (session) {
            // Restore the current display without logging the last click twice.
            if (!session.resumeStatus) session.resumeStatus = lastStatus;
            if (replay) session.rosterDeadline = 0;
            else if (!session.rosterDeadline) session.rosterDeadline = Date.now() + rosterGraceMs;
        }
        status(message);
    }

    // Follow the stock path each time. A detached bar may still report valid.
    function currentBar() {
        const hud = root.FindChild('Hud');
        if (!hud || !hud.IsValid()) return 'Hud';
        const core = hud.Children().find(p => p.IsValid() && p.BHasClass('HudCore'));
        if (!core) return 'HudCore';
        try {
            const current = core.FindChild('TopBar');
            return current && current.IsValid() ? current : 'TopBar';
        } catch (_) { return 'TopBar'; }
    }

    function pollHud() {
        stage = 'top bar';
        const current = currentBar();
        if (typeof current === 'string') return missingPanel(current);
        if (bar !== current) {
            if (session && session.hudGapAt !== undefined) traceGap('hud', 'replaced', pollStartedAt, session.hudGapAt);
            bar = current;
            matchParty = null;
            lane = null;
            session = null;
        }

        // Older versions owned the top bar. Running both loops would make
        // them compete for the camera even though the files no longer overlap.
        if (bar.__autoSpectate) {
            matchParty = null;
            session = null;
            return status('Older Auto Spectate detected. Disable the older VPK.');
        }
        // Hideout can be ready before the roster. The first F7 line may have
        // scrolled away by then, so include the version on the transition.
        stage = 'player state';
        for (let panel = bar; panel; panel = panel.GetParent()) ancestry.push(panel);
        const paused = hudClass(excluded);
        if (paused) {
            deathNumber = 0;
            matchParty = null;
            lane = null;
            session = null;
            if (hideout.includes(paused)) checkCamera(null);
            return status('Paused during ' + paused + '.', hideout.includes(paused) ? loaded + ' ' : '');
        }
        if (session && session.rosterDeadline && Date.now() >= session.rosterDeadline) {
            if (session.hudGapAt !== undefined) traceGap('hud', 'expired', pollStartedAt, session.hudGapAt);
            session = null;
            if (matchParty && matchParty.missingAt) matchParty = null;
        }
        // A death replay only suspends this death. Preserve the original
        // start time, camera choice and any attempts already spent.
        if (hudClass(['deathReplayActive'])) {
            if (matchParty) matchParty.missingAt = 0;
            return pauseDeath('Paused during deathReplayActive.', true);
        }
        stage = 'team portraits';
        const { cards, local, waiting } = readTeam();
        if (waiting) {
            if (matchParty && !matchParty.missingAt) matchParty.missingAt = pollStartedAt;
            else if (matchParty && pollStartedAt - matchParty.missingAt >= rosterGraceMs) matchParty = null;
            return pauseDeath(waiting);
        }
        if (matchParty && matchParty.missingAt) {
            if (pollStartedAt - matchParty.missingAt >= rosterGraceMs) matchParty = null;
            else matchParty.missingAt = 0;
        }
        stage = 'player state';
        if (session && session.hudGapAt !== undefined) {
            traceGap('hud', session.local === local ? 'restored' : 'replaced', pollStartedAt, session.hudGapAt);
            delete session.hudGapAt;
        }
        if (session && session.local !== local) session = null;
        if (session && session.resumeStatus) {
            lastStatus = session.resumeStatus;
            session.resumeStatus = '';
            session.rosterDeadline = 0;
        }
        if (local.BHasClass('Disconnected')) {
            matchParty = null;
            lane = null;
            session = null;
            return status('Local player disconnected.');
        }
        stage = 'lane partner';
        const elapsed = matchTime();
        const partner = lanePartner(cards, local, elapsed);
        observeParty(cards, local, elapsed);
        const alive = !local.BHasClass('Dead');
        trialPoll(cards, local, alive);
        if (alive) {
            if (session) {
                finishFeedback('respawn');
                log('Last death / ' + sinceDeath(Date.now()) + ' / ' + (hudError || session.result || lastStatus));
                log('Local player respawned. Stopped spectating. Attempts ' + session.clicks +
                    '. Camera changes ' + session.changes + '.');
            }
            session = null;
            if (instance.waitForLife && !dead(local)) instance.waitForLife = false;
            if (instance.enabled) status('HUD ready. Local player alive. Team portraits ' + cards.length + '.');
        } else if (instance.enabled && !instance.waitForLife) {
            update(cards, local, partner, elapsed);
        }
        if (!instance.enabled) status('Auto Spectate off.');
        // Maintain lane and party history at idle cadence even while off.
        observeMarkers(cards, local);
    }

    function active() {
        return root.IsValid() && root.__autoSpectate === instance;
    }

    function gameClock() {
        if (!bar) return '';
        try {
            const label = bar.FindChildTraverse('GameTime');
            const time = (label && label.text || '').trim();
            return /^\d{1,3}:[0-5]\d$/.test(time) ? time : '';
        } catch (_) {
            return '';
        }
    }

    function pollDelay() {
        if (trial && trial.start !== undefined) {
            const age = Date.now() - trial.start;
            return age >= 3000 && age < 5500 ? 0 : 0.1;
        }
        if (!session) return 0.3;
        const pending = session.request;
        if (session.resumeStatus || !pending || hudError) return followIntervalMs / 1000;

        // Catch even a brief confirmation before a manual switch. Stop the
        // frame checks when follow() clears the request or its deadline passes.
        const now = Date.now();
        if (pending.attempts) return now < pending.nextAt ? 0 : 0.15;
        // Keep checking a staggered layout even outside the usual 3–5s window.
        if (now < session.laneDeadline ||
            (session.entryAt !== undefined && now - session.entryAt < entryWindowMs)) return 0;

        // The default death camera lasts 4s. Check each Panorama frame around
        // that transition, but let the live button decide when we can click.
        const elapsed = now - session.startedAt;
        return elapsed >= 3000 && elapsed < 5000 ? 0 : 0.15;
    }

    let pollStartedAt;
    let pollGap;
    let scheduledMs = 0;
    function tick() {
        if (!active()) return;
        const previous = pollStartedAt;
        pollStartedAt = Date.now();
        pollGap = previous === undefined ? '-' : pollStartedAt - previous;
        pendingLogs = earlyLogs || [];
        earlyLogs = null;
        probeVisited = false;
        try {
            pollHud();
            if (hudError) log('HUD polling recovered.');
            hudError = '';
        } catch (error) {
            const message = 'HUD read failed at ' + failure(stage, error) + '.';
            if (hudError !== message) log(message + ' Retrying.');
            hudError = message;
        } finally {
            if (!probeVisited && (trial || (probe && probe.solo))) clearTrials('inactive');
            ancestry.length = 0;
            const messages = pendingLogs;
            pendingLogs = null;
            const feedback = session && session.trace.feedback;
            const measure = feedback && feedback.polls === 0 && feedback.flushMs === undefined;
            const start = measure && Date.now();
            for (const message of messages) log(message);
            if (measure) feedback.flushMs = Date.now() - start;
        }
        const delay = pollDelay();
        scheduledMs = delay * 1000;
        $.Schedule(delay, tick);
        // Queue optional work last. A failed probe cannot cancel the main loop.
        if (session && session.trace.tail && !session.trace.sampled) {
            session.trace.sampled = true;
            scheduleSamples(session.trace.tail);
        }
        syncMenu();
    }

    $.Schedule(0, tick);
    // Repeat startup state once after noisy loading logs. A death already
    // produces more useful diagnostics, so don't repeat camera events.
    $.Schedule(8, () => {
        if (active() && !session) log(loaded + ' Status after 8s. ' + (hudError ? 'Waiting for HUD recovery.' : lastStatus));
    });
})();
