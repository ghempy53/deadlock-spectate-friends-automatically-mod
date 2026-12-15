// base_hud.xml owns the polling loop. A match can replace its top bar.
(() => {
    'use strict';
    function log(message) {
        try { $.Msg('[Auto Spectate] ' + message); }
        catch (_) { /* A missing console must not disable the HUD. */ }
    }

    log('Loaded. Diagnostics v3.');
    const root = $.GetContextPanel();
    const excluded = ['TeamSpectator', 'replay_playback', 'deathReplayActive',
        'connectedToHideout', 'InHideout', 'HideoutViewing',
        'inPostGame', 'GameStatePostGame', 'GameStatePostGamePlayOfTheGame'];
    const instance = {};
    root.__autoSpectate = instance;
    let bar = null;
    let session = null;
    let lastStatus = '';
    let hudError = false;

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

    function nameLabel(card) {
        const container = card.FindChild('PlayerNameNWContainer') || card;
        return container.FindChildrenWithClassTraverse('PlayerName')[0];
    }

    function nameOf(label) {
        const name = (label && label.text || '').trim();
        return name === '{s:player_name}' ? '' : name;
    }

    function inParty(card, label) {
        // Match .InParty .PlayerName without inheriting a flag from a whole team.
        for (let p = label; p && p !== card; p = p.GetParent()) {
            if (p.BHasClass('InParty')) return true;
        }
        return card.BHasClass('InParty');
    }

    function choose(living, now) {
        const players = living.map(card => {
            const label = nameLabel(card);
            return { card, party: inParty(card, label), name: nameOf(label).toLowerCase() };
        });
        const party = players.filter(p => p.party);
        const pool = party.length ? party : players;
        // A card can appear before its name. Give names a few frames to
        // populate, keeping a party member ahead of every non-party player.
        if (!session.namesReadyBy) session.namesReadyBy = now + 600;
        if (now < session.namesReadyBy && pool.some(p => !p.name)) return null;
        // Stable sort leaves ties in portrait order. Skip empty non-party slots.
        const best = pool.filter(p => p.name || p.party).sort((a, b) =>
            Number(!a.name) - Number(!b.name) || a.name.localeCompare(b.name)
        )[0];
        if (!best) return null;
        log('Living teammates ' + living.length + '. InParty ' + party.length + '.');
        return best;
    }

    function watchedCard(living) {
        const marked = living.find(card => card.BHasClass('SpectatorTarget'));
        if (marked) return marked;
        // Some HUDs expose only the spectate bar. Never guess between namesakes.
        const core = bar.GetParent();
        const gameplay = core && core.FindChild('gameplay_hud');
        const container = gameplay && gameplay.FindChild('spectate_container');
        const spec = container && container.FindChild('spectate_bar');
        if (!spec || !spec.BHasClass('spectatingUnit')) return null;
        const name = nameOf(spec.FindChildrenWithClassTraverse('playerName')[0]);
        if (!name) return null;
        const matches = living.filter(card => nameOf(nameLabel(card)) === name);
        return matches.length === 1 ? matches[0] : null;
    }

    function follow(card, verified = true) {
        session.following = card;
        session.verified = verified;
        session.request = null;
        session.namesReadyBy = 0;
    }

    function sendCommand(command, detail) {
        status('Requesting ' + command + ' (' + detail + ').');
        try {
            $.DispatchEvent('CitadelConCommand', command);
        } catch (_) {
            log('CitadelConCommand failed for ' + command + '.');
        }
    }

    function update(cards, local) {
        const now = Date.now();
        // The stock death camera may keep control for four seconds even
        // after the HUD has switched to spectator mode.
        if (!session || session.local !== local) {
            status('Local death detected.');
            session = { local, cameraReadyBy: now + 4100, following: null, request: null };
        }
        const living = cards.filter(p => !p.BHasClass('LocalPlayer') && !p.BHasClass('Dead') &&
            !p.BHasClass('Disconnected') && p.visible !== false);
        // Test the previous target first. Deadlock may already have moved the
        // camera elsewhere in the same frame that the watched player died.
        const previous = session.following || (session.request && session.request.target);
        if (previous && !living.includes(previous)) {
            const reason = !cards.includes(previous) ? 'left the team' :
                previous.BHasClass('Disconnected') ? 'disconnected' :
                previous.BHasClass('Dead') ? 'died' : 'became unavailable';
            log('Previous target ' + reason + '.');
            follow(null);
        }
        if (!living.length) {
            status('Waiting for a living teammate.');
            return follow(null);
        }

        const watched = watchedCard(living);
        if (session.following) {
            if (watched && (watched !== session.following || !session.verified)) {
                status(watched === session.following ? 'HUD confirmed the target after retries stopped.' :
                    'Camera changed to another living teammate. Following that choice.');
                follow(watched); // Respect manual switches.
            }
            return;
        }
        if (!watched && now < session.cameraReadyBy && !hudClass(['spec_mode'])) {
            return status('Waiting for spectator mode after death.');
        }

        // Count ALL portraits from the left, including our own and dead slots.
        // Street Brawl can display the row in reverse child order.
        cards.sort((a, b) => a.actualxoffset - b.actualxoffset);
        if (!session.request) {
            const best = choose(cards.filter(card => living.includes(card)), now);
            if (!best) return status('Waiting for player names.');
            session.request = { target: best.card, attempts: 0, steps: 0, nextAt: 0 };
            session.namesReadyBy = 0;
            log('Chose ' + (best.party ? 'party member' : 'teammate') +
                ' in portrait ' + (cards.indexOf(best.card) + 1) + '.');
        }
        const request = session.request;
        const slot = cards.indexOf(request.target) + 1;
        if (watched === request.target) {
            const source = watched.BHasClass('SpectatorTarget') ? 'SpectatorTarget' : 'spectate bar';
            status((request.attempts ? 'Confirmed' : 'Already watching') + ' portrait ' + slot +
                ' via ' + source + '.');
            return follow(watched);
        }
        if (now < request.nextAt) return;
        if (slot < 1 || slot > 6) return status('Skipping invalid allied portrait ' + slot + '.');
        if (request.attempts < 2) {
            // Use only numeric positions. Never interpolate a player's name into a command.
            request.attempts++;
            request.nextAt = Math.max(now + 750, session.cameraReadyBy);
            sendCommand('citadel_spectate_topbar_player ' + slot, 'attempt ' + request.attempts + '/2');
        } else if ((watched || request.steps > 0) && request.steps < cards.length &&
                watched !== request.lastStep) {
            // Some clients only accept Next Player during respawn. Check the
            // result of each step and stop after at most one trip around the team.
            // The Patron can occupy one step without a player portrait.
            request.lastStep = watched;
            request.steps++;
            request.nextAt = now + 500;
            sendCommand('spec_next', 'step ' + request.steps + '/' + cards.length + ', target ' + slot);
        } else {
            const reason = !watched ? 'No watched portrait detected.' :
                watched === request.lastStep ? 'Next Player did not move.' : 'Reached the step limit.';
            status('Could not confirm portrait ' + slot + '. ' + reason + ' Stopping retries.');
            follow(watched || request.target, !!watched);
        }
    }

    function missingPanel(name) {
        bar = null;
        session = null;
        status('Waiting for ' + name + '.');
    }

    function pollHud() {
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
            session = null;
        }

        // Older versions owned the top bar. Running both loops would make
        // them compete for the camera even though the files no longer overlap.
        if (bar.__autoSpectate) {
            session = null;
            return status('Older Auto Spectate detected. Disable the older VPK.');
        }
        const { cards, local, waiting } = readTeam();
        if (waiting) {
            session = null;
            return status(waiting);
        }
        const paused = hudClass(excluded);
        if (paused || local.BHasClass('Disconnected')) {
            session = null;
            return status(paused ? 'Paused during ' + paused + '.' : 'Local player disconnected.');
        }
        if (!local.BHasClass('Dead')) {
            if (session) log('Local player respawned. Stopped spectating.');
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
        const state = hudError ? 'HUD read failed. Retrying.' : lastStatus;
        const key = seconds + '/' + state;
        if (lastDisplay === key) return;
        const box = root.FindChild('ASCheck');
        if (!box) return;
        const title = box.FindChild('ASCheckTitle');
        const detail = box.FindChild('ASCheckDetail');
        if (!title || !detail) return;
        title.text = 'AUTO SPECTATE   /   V3   /   RUNNING   /   ' + seconds + 's' + gameClock();
        detail.text = state || 'Reading the top bar';
        title.style.color = hudError ? '#FFCB7C' : '#86F2C4';
        lastDisplay = key;
    }

    function tick() {
        if (!active()) return;
        try {
            pollHud();
            if (hudError) log('HUD polling recovered.');
            hudError = false;
        } catch (_) {
            if (!hudError) log('HUD read failed. Retrying.');
            hudError = true;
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
