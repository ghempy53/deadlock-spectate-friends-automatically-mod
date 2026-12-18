// base_hud.xml owns the polling loop. A match can replace its top bar.
(() => {
    'use strict';
    function log(message) {
        try { $.Msg('[Auto Spectate] ' + message); }
        catch (_) { /* A missing console must not disable the HUD. */ }
    }

    log('Loaded. Diagnostics v9.');
    const root = $.GetContextPanel();
    const excluded = ['TeamSpectator', 'replay_playback', 'deathReplayActive',
        'connectedToHideout', 'InHideout', 'HideoutViewing',
        'inPostGame', 'GameStatePostGame', 'GameStatePostGamePlayOfTheGame'];
    const instance = {};
    root.__autoSpectate = instance;
    let bar = null;
    let session = null;
    let lastStatus = '';
    let hudError = '';
    let stage = '';
    let lastResult = '';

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
    function status(message) {
        if (message !== lastStatus) log(message);
        lastStatus = message;
    }

    function hudClass(classes) {
        for (let panel = bar; panel; panel = panel.GetParent()) {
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
            if (!row) continue;
            const cards = row.Children().filter(p =>
                (p.paneltype || p.type) === 'CitadelHudTopBarPlayer');
            const local = cards.find(p => p.BHasClass('LocalPlayer'));
            if (local) return { cards, local };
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

    function compareNames(a, b) {
        if (!a.name || !b.name) return Number(!a.name) - Number(!b.name);
        // Panorama can throw RangeError in localeCompare even with no locale.
        return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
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

    function choose(living, now) {
        stage = 'player names';
        const players = living.map(card => {
            let name = '';
            let party = card.BHasClass('InParty');
            try {
                const label = nameLabel(card);
                party = party || inParty(card, label);
                name = nameOf(label).toLowerCase();
            } catch (error) {
                optionalFailure('player name', error);
            }
            return { card, party, name };
        });
        const party = players.filter(p => p.party);
        const group = party.length ? party : players;
        // A card can appear before its name. Give names a few frames to
        // populate, keeping a party member ahead of every non-party player.
        if (now < session.namesReadyBy && group.some(p => !p.name)) return null;
        stage = 'teammate ranking';
        for (const player of group) {
            player.kills = readKills(player.card);
            player.souls = readSouls(player.card);
        }
        const eligible = group.filter(p => p.party || p.name || p.souls !== null);
        let leaders = eligible;
        let reason = 'name';
        // Compare each stat across the remaining contenders. A missing value
        // is unknown, and a real zero is a valid score.
        for (const key of ['kills', 'souls']) {
            if (leaders.length < 2) break;
            if (leaders.some(p => p[key] === null)) continue;
            const highest = Math.max(...leaders.map(p => p[key]));
            leaders = leaders.filter(p => p[key] === highest);
            if (leaders.length === 1) reason = key;
        }
        const best = leaders.sort(compareNames)[0];
        if (!best) return null;
        if (!session.request || session.request.target !== best.card) {
            log('Living teammates ' + living.length + '. InParty ' + party.length + '.');
            if (eligible.length > 1) {
                log('Ranked by ' + reason + '. Kills ' + (best.kills === null ? 'unavailable' : best.kills) +
                    '. Souls ' + (best.souls === null ? 'unavailable' : best.souls) + '.');
            }
        }
        return best;
    }

    function watchedByName(living) {
        // Some HUDs expose only the spectate bar. Never guess between namesakes.
        const core = bar.GetParent();
        const gameplay = core && core.FindChild('gameplay_hud');
        const container = gameplay && gameplay.FindChild('spectate_container');
        const spec = container && container.FindChild('spectate_bar');
        if (!spec || !spec.BHasClass('spectatingUnit')) return null;
        // The collapsed bar can retain the last name until the new camera loads.
        // A custom HUD may show the bar without putting spec_mode on an ancestor.
        if (spec.visible === false || spec.actuallayoutheight === 0) return null;
        if (!hudClass(['spec_mode']) && !(spec.visible && spec.actuallayoutheight > 0)) return null;
        const target = spec.FindChildTraverse('spectate_target') || spec;
        const name = nameOf(childWithClass(target, 'playerName'));
        if (!name) return null;
        const matches = living.filter(card => nameOf(nameLabel(card)) === name);
        return matches.length === 1 ? matches[0] : null;
    }

    function watchedCard(living) {
        const marked = living.find(card => card.BHasClass('SpectatorTarget'));
        if (marked) return marked;
        try {
            return watchedByName(living);
        } catch (error) {
            optionalFailure('spectate bar', error);
            return null;
        }
    }

    function follow(card, verified = true) {
        session.following = card;
        session.verified = verified;
        session.request = null;
        if (!card) session.result = '';
    }

    function sinceDeath(now) {
        return ((now - session.startedAt) / 1000).toFixed(1) + 's';
    }

    function update(cards, local) {
        const now = Date.now();
        if (!session || session.local !== local) {
            status('Local death detected.');
            lastResult = '';
            session = { local, startedAt: now,
                following: null, request: null, result: '', warnings: {} };
        }
        stage = 'living teammates';
        const living = cards.filter(p => !p.BHasClass('LocalPlayer') && !p.BHasClass('Dead') &&
            !p.BHasClass('Disconnected') && p.visible !== false);
        // Test the previous target first. Deadlock may already have moved the
        // camera elsewhere in the same frame that the watched player died.
        const previous = session.following || (session.request && session.request.target);
        if (previous && living.indexOf(previous) < 0) {
            const reason = cards.indexOf(previous) < 0 ? 'left the team' :
                previous.BHasClass('Disconnected') ? 'disconnected' :
                previous.BHasClass('Dead') ? 'died' : 'became unavailable';
            log('Previous target ' + reason + '.');
            follow(null);
            session.namesReadyBy = 0;
        }
        if (!living.length) {
            status('Waiting for a living teammate.');
            session.namesReadyBy = 0;
            return follow(null);
        }

        if (!session.namesReadyBy) session.namesReadyBy = now + 600;
        stage = 'watched portrait';
        const watched = watchedCard(living);
        const pending = session.request;
        // The first watched marker can be Deadlock's default camera. A
        // change between two living portraits before our retry is a choice.
        if (pending && watched && watched !== pending.target) {
            if (pending.baseline && pending.baseline !== watched && living.indexOf(pending.baseline) >= 0) {
                status('Camera changed to another living teammate. Following that choice.');
                session.result = lastStatus;
                return follow(watched);
            }
            pending.baseline = watched;
        }
        if (session.following) {
            if (watched && (watched !== session.following || !session.verified)) {
                status(watched === session.following ? 'HUD confirmed the target after retries stopped.' :
                    'Camera changed to another living teammate. Following that choice.');
                session.result = lastStatus;
                follow(watched); // Respect manual switches.
            }
            return;
        }
        // Positions are only for tie-breaking and diagnostics. Hero Sandbox
        // can display the portraits in reverse child order.
        stage = 'portrait order';
        cards.sort((a, b) => a.actualxoffset - b.actualxoffset);
        // Keep priority current while waiting for the button and before a retry.
        if (!pending || (pending.attempts < 2 && now >= pending.nextAt && watched !== pending.target)) {
            const best = choose(cards.filter(card => living.indexOf(card) >= 0), now);
            if (!best) return status('Waiting for player names.');
            if (!pending || pending.target !== best.card) {
                session.request = { target: best.card, baseline: watched,
                    attempts: pending ? pending.attempts : 0, nextAt: 0 };
                log('Chose ' + (best.party ? 'party member' : 'teammate') +
                    ' in portrait ' + (cards.indexOf(best.card) + 1) + '.');
            }
        }
        stage = 'camera target';
        const request = session.request;
        const slot = cards.indexOf(request.target) + 1;
        if (watched === request.target) {
            const source = watched.BHasClass('SpectatorTarget') ? 'SpectatorTarget' : 'spectate bar';
            status((request.attempts ? 'Confirmed' : 'Already watching') + ' portrait ' + slot +
                ' via ' + source + '.');
            session.result = lastStatus;
            return follow(watched);
        }
        if (now < request.nextAt) return;
        if (request.attempts >= 2) {
            const reason = watched ? 'Another portrait is selected.' : 'No watched portrait detected.';
            status('Could not confirm portrait ' + slot + '. ' + reason + ' Stopping retries.');
            return follow(watched || request.target, !!watched);
        }

        // Each portrait owns a button with the same ID. Resolve it on the
        // selected ally again on every attempt, never on the whole top bar.
        stage = 'spectate button';
        const button = request.target.FindChild('SpectatePlayerButtonPanel');
        if (!button || !button.IsValid()) return status('Missing button on portrait ' + slot + '.');
        // The stock HUD reveals the button in spec_mode. Also accept a
        // visibly laid out button if a HUD exposes it without that class.
        if (!hudClass(['spec_mode']) && !(button.visible && button.actuallayoutheight > 0)) {
            return status('Waiting for spectator mode.');
        }
        if (button.visible === false || button.enabled === false || button.actuallayoutheight === 0) {
            return status('Button unavailable on portrait ' + slot + '.');
        }
        request.attempts++;
        request.nextAt = now + 1000;
        const detail = 'portrait ' + slot + ' (attempt ' + request.attempts + '/2).';
        log('Before activation / ' + sinceDeath(now) + ' / ' +
            (watched ? 'Watching portrait ' + (cards.indexOf(watched) + 1) + '.' : 'No watched portrait detected.'));
        status('Activating ' + detail);
        try {
            $.DispatchEvent('Activated', button, 'mouse');
            session.result = 'Unconfirmed ' + detail;
        } catch (error) {
            session.result = 'Activation failed on ' + detail;
            log(failure('Activation failed', error) + ' on ' + detail);
        }
    }

    function missingPanel(name) {
        bar = null;
        lastResult = '';
        session = null;
        status('Waiting for ' + name + '.');
    }

    function pollHud() {
        stage = 'top bar';
        // Follow the short stock path each time. A detached panel can still
        // be valid while the HUD has already installed its replacement.
        const hud = root.FindChild('Hud');
        if (!hud || !hud.IsValid()) return missingPanel('Hud');
        const core = hud.Children().find(p => p.IsValid() && p.BHasClass('HudCore'));
        if (!core) return missingPanel('HudCore');
        const current = core.FindChild('TopBar');
        if (!current || !current.IsValid()) return missingPanel('TopBar');
        if (bar !== current) {
            bar = current;
            lastResult = '';
            session = null;
        }

        // Older versions owned the top bar. Running both loops would make
        // them compete for the camera even though the files no longer overlap.
        if (bar.__autoSpectate) {
            session = null;
            return status('Older Auto Spectate detected. Disable the older VPK.');
        }
        stage = 'team portraits';
        const { cards, local, waiting } = readTeam();
        if (waiting) {
            session = null;
            return status(waiting);
        }
        stage = 'player state';
        const paused = hudClass(excluded);
        if (paused || local.BHasClass('Disconnected')) {
            lastResult = '';
            session = null;
            return status(paused ? 'Paused during ' + paused + '.' : 'Local player disconnected.');
        }
        if (!local.BHasClass('Dead')) {
            if (session) {
                lastResult = 'Last death / ' + sinceDeath(Date.now()) + ' / ' + (hudError || session.result || lastStatus);
                log(lastResult);
                log('Local player respawned. Stopped spectating.');
            }
            session = null;
            return status('HUD ready. Local player alive. Team portraits ' + cards.length + '.');
        }
        update(cards, local);
    }

    function active() {
        return root.IsValid() && root.__autoSpectate === instance;
    }

    // The XML-only label stays amber if this script never gets to the poll.
    let lastDisplay = '';
    const startedAt = Date.now();
    function gameClock() {
        if (!bar || hudError) return '';
        try {
            const label = bar.FindChildTraverse('GameTime');
            const time = (label && label.text || '').trim();
            return /^\d{1,3}:[0-5]\d$/.test(time) ? '   /   ' + time : '';
        } catch (_) {
            return '';
        }
    }

    function showCheck() {
        const seconds = Math.floor((Date.now() - startedAt) / 1000);
        const state = hudError ? hudError + ' Retrying.' : lastStatus;
        const key = seconds + '/' + state + '/' + lastResult;
        if (lastDisplay === key) return;
        const box = root.FindChild('ASCheck');
        if (!box) return;
        const title = box.FindChild('ASCheckTitle');
        const detail = box.FindChild('ASCheckDetail');
        if (!title || !detail) return;
        title.text = 'AUTO SPECTATE   /   V9   /   RUNNING   /   ' + seconds + 's' + gameClock();
        detail.text = state || 'Reading the top bar';
        title.style.color = hudError ? '#FFCB7C' : '#86F2C4';
        const result = box.FindChild('ASCheckResult');
        if (result) {
            result.text = lastResult;
            result.style.visibility = lastResult ? 'visible' : 'collapse';
        }
        lastDisplay = key;
    }

    function pollDelay() {
        if (!session) return 0.3;
        const pending = session.request;
        if (!pending || hudError) return 0.15;

        // Catch even a brief confirmation before a manual switch. Stop the
        // frame checks when follow() clears the request or its deadline passes.
        const now = Date.now();
        if (pending.attempts) return now < pending.nextAt ? 0 : 0.15;

        // The default death camera lasts 4s. Check each Panorama frame around
        // that transition, but let the live button decide when we can click.
        const elapsed = now - session.startedAt;
        return elapsed >= 3000 && elapsed < 5000 ? 0 : 0.15;
    }

    function tick() {
        if (!active()) return;
        try {
            pollHud();
            if (hudError) log('HUD polling recovered.');
            hudError = '';
        } catch (error) {
            const message = 'HUD read failed at ' + failure(stage, error) + '.';
            if (hudError !== message) log(message + ' Retrying.');
            hudError = message;
        }
        $.Schedule(pollDelay(), tick);
        try { showCheck(); } catch (_) { /* The display cannot stop HUD polling. */ }
    }

    $.Schedule(0, tick);
    // Repeat startup state once after noisy loading logs. A death already
    // produces more useful diagnostics, so don't repeat camera events.
    $.Schedule(8, () => {
        if (active() && !session) log('Status after 8s. ' + (hudError ? 'Waiting for HUD recovery.' : lastStatus));
    });
})();
