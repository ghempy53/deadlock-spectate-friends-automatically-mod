// Loaded once per match HUD, from citadel_hud_top_bar.xml.
(() => {
    'use strict';
    const bar = $.GetContextPanel();
    const excluded = ['TeamSpectator', 'replay_playback', 'deathReplayActive',
        'inPostGame', 'GameStatePostGame', 'GameStatePostGamePlayOfTheGame'];
    const instance = {};
    bar.__autoSpectate = instance;
    let session = null;
    let warned = false;

    function hudHas(classes) {
        for (let panel = bar; panel; panel = panel.GetParent()) {
            if (classes.some(name => panel.BHasClass(name))) return true;
        }
        return false;
    }

    function teamWhileDead() {
        const teams = bar.FindChild('TeamsContainer');
        if (!teams) return null;
        for (const team of teams.Children()) {
            // "friend" is the allied *side*. Only InParty means a party member.
            if (team.BHasClass('enemy')) continue;
            const row = team.FindChildTraverse('PlayersContainer');
            if (!row) continue;
            const cards = row.Children().filter(p =>
                (p.paneltype || p.type) === 'CitadelHudTopBarPlayer');
            const local = cards.find(p => p.BHasClass('LocalPlayer'));
            if (local && local.BHasClass('Dead') && !local.BHasClass('Disconnected')) {
                return cards;
            }
        }
        return null;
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
        return pool.filter(p => p.name || p.party).sort((a, b) =>
            Number(!a.name) - Number(!b.name) || a.name.localeCompare(b.name)
        )[0];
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

    function follow(card) {
        session.following = card;
        session.request = null;
        session.namesReadyBy = 0;
    }

    function update(cards) {
        const now = Date.now();
        // The stock death camera may keep control for four seconds even
        // after the HUD has switched to spectator mode.
        if (!session) session = { cameraReadyBy: now + 4100, following: null, request: null };
        const living = cards.filter(p => !p.BHasClass('LocalPlayer') && !p.BHasClass('Dead') &&
            !p.BHasClass('Disconnected') && p.visible !== false);
        if (!living.length) return follow(null);

        const watched = watchedCard(living);
        // Test the previous target first. Deadlock may already have moved the
        // camera elsewhere in the same frame that the watched player died.
        if (living.includes(session.following)) {
            if (watched) follow(watched); // Respect manual switches.
            return;
        }
        session.following = null;
        if (!watched && now < session.cameraReadyBy && !hudHas(['spec_mode'])) return;

        // Count ALL portraits from the left, including our own and dead slots.
        // Street Brawl can display the row in reverse child order.
        cards.sort((a, b) => a.actualxoffset - b.actualxoffset);
        if (!session.request || !living.includes(session.request.target)) {
            const best = choose(cards.filter(card => living.includes(card)), now);
            if (!best) return;
            session.request = { target: best.card, attempts: 0, steps: 0, nextAt: 0 };
            session.namesReadyBy = 0;
            $.Msg('[Auto Spectate] Chose ' + (best.party ? 'party member' : 'teammate') +
                ' in portrait ' + (cards.indexOf(best.card) + 1) + '.');
        }
        const request = session.request;
        if (watched === request.target) return follow(watched);
        if (now < request.nextAt) return;

        const slot = cards.indexOf(request.target) + 1;
        if (slot < 1 || slot > 6) return;
        if (request.attempts < 2) {
            // Use only numeric positions. Never interpolate a player's name into a command.
            request.attempts++;
            request.nextAt = Math.max(now + 750, session.cameraReadyBy);
            $.DispatchEvent('CitadelConCommand', 'citadel_spectate_topbar_player ' + slot);
        } else if ((watched || request.steps > 0) && request.steps < cards.length &&
                watched !== request.lastStep) {
            // Some clients only accept Next Player during respawn. Check the
            // result of each step and stop after at most one trip around the team.
            // The Patron can occupy one step without a player portrait.
            request.lastStep = watched;
            request.steps++;
            request.nextAt = now + 500;
            $.DispatchEvent('CitadelConCommand', 'spec_next');
        } else {
            $.Msg('[Auto Spectate] Could not confirm portrait ' + slot + '. Stopping retries.');
            follow(watched || request.target);
        }
    }

    function tick() {
        if (!bar.IsValid() || bar.__autoSpectate !== instance) return;
        try {
            const cards = teamWhileDead();
            if (!cards || hudHas(excluded)) session = null;
            else update(cards);
        } catch (error) {
            if (!warned) $.Msg('[Auto Spectate] HUD unavailable. ' + error);
            warned = true;
        }
        $.Schedule(session ? 0.15 : 0.3, tick);
    }

    $.Msg('[Auto Spectate] Loaded.');
    $.Schedule(0, tick);
})();
