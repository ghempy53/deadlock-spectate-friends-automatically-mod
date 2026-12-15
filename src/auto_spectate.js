// base_hud.xml owns the polling loop. A match can replace its top bar.
(() => {
    'use strict';
    function log(message) {
        try { $.Msg('[Auto Spectate] ' + message); }
        catch (_) { /* A missing console must not disable the HUD. */ }
    }

    log('Loaded. Diagnostics v4.');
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
        try {
            return a.name.localeCompare(b.name);
        } catch (error) {
            optionalFailure('locale comparison', error);
            return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
        }
    }

    function populated(player) {
        if (player.name || player.party) return true;
        try {
            const souls = player.card.FindChildTraverse('SoulsValue');
            const value = souls && souls.text;
            return typeof value === 'string' && /[0-9]/.test(value);
        } catch (error) {
            optionalFailure('portrait value', error);
            return false;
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
        const pool = party.length ? party : players;
        // A card can appear before its name. Give names a few frames to
        // populate, keeping a party member ahead of every non-party player.
        if (now < session.namesReadyBy && pool.some(p => !p.name)) return null;
        stage = 'name order';
        // Prefer named players. For an unnamed non-party card, require a
        // populated stock value so an empty placeholder cannot win.
        const best = pool.sort(compareNames).find(populated);
        if (!best) return null;
        if (!session.request || session.request.target !== best.card) {
            log('Living teammates ' + living.length + '. InParty ' + party.length + '.');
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

    function sendCommand(command, detail, slot) {
        status('Requesting ' + command + ' (' + detail + ').');
        try {
            $.DispatchEvent('CitadelConCommand', command);
            session.result = 'Portrait ' + slot + ' unconfirmed (' + detail + ').';
        } catch (_) {
            session.result = 'Command failed for portrait ' + slot + '.';
            log('CitadelConCommand failed for ' + command + '.');
        }
    }

    function update(cards, local) {
        const now = Date.now();
        // The stock death camera may keep control for four seconds even
        // after the HUD has switched to spectator mode.
        if (!session || session.local !== local) {
            status('Local death detected.');
            lastResult = '';
            session = { local, earlyAt: now + 600, cameraReadyBy: now + 4100,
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
        if (pending && !pending.steps && watched && watched !== pending.target) {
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
        // Some Sandbox deaths never expose spec_mode. Overlap the name
        // grace period with that wait, reserving one retry for the kill cam.
        stage = 'spectator mode';
        if (!watched && now < session.earlyAt && !hudClass(['spec_mode'])) {
            return status('Waiting for spectator mode after death.');
        }

        // Count ALL portraits from the left, including our own and dead slots.
        // Street Brawl can display the row in reverse child order.
        stage = 'portrait order';
        cards.sort((a, b) => a.actualxoffset - b.actualxoffset);
        // A party member or name can appear during the long camera delay.
        // Re-rank once before the retry, keeping the original attempt budget.
        const retry = pending && pending.attempts === 1 && now >= pending.nextAt && watched !== pending.target;
        if (!pending || retry) {
            const best = choose(cards.filter(card => living.indexOf(card) >= 0), now);
            if (!best) return status('Waiting for player names.');
            if (!pending || pending.target !== best.card) {
                session.request = { target: best.card, baseline: watched, attempts: retry ? 1 : 0,
                    steps: 0, nextAt: 0 };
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
        if (slot < 1 || slot > 6) return status('Skipping invalid allied portrait ' + slot + '.');
        if (request.attempts < 2) {
            // Use only numeric positions. Never interpolate a player's name into a command.
            request.attempts++;
            request.nextAt = Math.max(now + 750, session.cameraReadyBy);
            sendCommand('citadel_spectate_topbar_player ' + slot, 'attempt ' + request.attempts + '/2', slot);
        } else if ((watched || request.steps > 0) && request.steps < cards.length &&
                watched !== request.lastStep) {
            // Some clients only accept Next Player during respawn. Check the
            // result of each step and stop after at most one trip around the team.
            // The Patron can occupy one step without a player portrait.
            request.lastStep = watched;
            request.steps++;
            request.nextAt = now + 500;
            sendCommand('spec_next', 'step ' + request.steps + '/' + cards.length + ', target ' + slot, slot);
        } else {
            const reason = !watched ? 'No watched portrait detected.' :
                watched === request.lastStep ? 'Next Player did not move.' : 'Reached the step limit.';
            status('Could not confirm portrait ' + slot + '. ' + reason + ' Stopping retries.');
            follow(watched || request.target, !!watched);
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
                lastResult = 'Last death / ' + (hudError || session.result || lastStatus);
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
        title.text = 'AUTO SPECTATE   /   V4   /   RUNNING   /   ' + seconds + 's' + gameClock();
        detail.text = state || 'Reading the top bar';
        title.style.color = hudError ? '#FFCB7C' : '#86F2C4';
        const result = box.FindChild('ASCheckResult');
        if (result) {
            result.text = lastResult;
            result.style.visibility = lastResult ? 'visible' : 'collapse';
        }
        lastDisplay = key;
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
        $.Schedule(session ? 0.15 : 0.3, tick);
        try { showCheck(); } catch (_) { /* The display cannot stop HUD polling. */ }
    }

    $.Schedule(0, tick);
    // Repeat startup state once after noisy loading logs. A death already
    // produces more useful diagnostics, so don't repeat camera events.
    $.Schedule(8, () => {
        if (active() && !session) log('Status after 8s. ' + (hudError ? 'Waiting for HUD recovery.' : lastStatus));
    });
})();
