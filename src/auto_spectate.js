// base_hud.xml owns the polling loop. A match can replace its top bar.
(() => {
    'use strict';
    function log(message) {
        try { $.Msg('[Auto Spectate] ' + message); }
        catch (_) { /* A missing console must not disable the HUD. */ }
    }

    const version = 'v14';
    const loaded = 'Loaded. Diagnostics ' + version + '.';
    log(loaded);
    const root = $.GetContextPanel();
    const hideout = ['connectedToHideout', 'InHideout', 'HideoutViewing'];
    const excluded = ['TeamSpectator', 'replay_playback', ...hideout,
        'inPostGame', 'GameStatePostGame', 'GameStatePostGamePlayOfTheGame'];
    const streetBrawl = ['gStreetBrawl', 'gamemode_streetbrawl'];
    const entryWindowMs = 400;
    const rosterGraceMs = 500;
    const noLanes = [...streetBrawl, 'gPVE', 'connectedToHeroTesting',
        'connectedToTutorial', 'GameStatePreGameWait'];
    const instance = {};
    root.__autoSpectate = instance;
    let bar = null;
    let lane = null;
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
    function status(message, prefix = '') {
        if (message !== lastStatus) log(prefix + message);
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

    // Pair the full friendly row before removing dead or disconnected players.
    // Remember the portrait itself across deaths, even if its position changes.
    function lanePartner(cards, local) {
        if (lane && lane.local !== local) lane = null;
        if (!lane && cards.length !== 6) return null;
        if (hudClass(noLanes)) {
            lane = null;
            return null;
        }
        const clock = gameClock();
        // Distinguish an unreadable clock from a known score-only matchup.
        if (!clock) return undefined;
        const [minutes, seconds] = clock.split(':');
        const elapsed = Number(minutes) * 60 + Number(seconds);
        if (elapsed >= 600) {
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

    function buttonReady(button) {
        return button && button.IsValid() && button.visible !== false &&
            button.enabled !== false && button.actuallayoutheight !== 0;
    }

    function portrait(card, brawl = false) {
        let populated = false;
        let party = card.BHasClass('InParty');
        try {
            const label = nameLabel(card);
            party = party || inParty(card, label);
            populated = !!nameOf(label);
        } catch (error) {
            optionalFailure('player name', error);
        }
        // Empty slots can have placeholder kills. Names only establish occupancy.
        return party || populated || (!brawl && readSouls(card) !== null) ? { card, party } : null;
    }

    // A custom HUD can expose a laid-out button without the stock mode class.
    function exposed(button, mode) {
        return mode || (button.visible && button.actuallayoutheight > 0);
    }

    function available(card, mode) {
        const button = card.FindChild('SpectatePlayerButtonPanel');
        return buttonReady(button) && exposed(button, mode);
    }

    function choose(living, watched, partner, mode, now) {
        stage = 'teammate portraits';
        if (partner) {
            const pending = session.request;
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
        const party = players.filter(p => p.party);
        const group = party.length ? party : players;
        stage = 'teammate ranking';
        for (const player of group) {
            player.kills = readKills(player.card);
            if (!brawl) player.souls = readSouls(player.card);
        }
        let leaders = group;
        let reason;
        // Compare each stat across the remaining contenders. A missing value
        // is unknown, and a real zero is a valid score.
        for (const key of brawl ? ['kills'] : ['kills', 'souls']) {
            if (leaders.length < 2) break;
            if (leaders.some(p => p[key] === null)) continue;
            const highest = Math.max(...leaders.map(p => p[key]));
            leaders = leaders.filter(p => p[key] === highest);
            if (leaders.length === 1) reason = key;
        }
        if (brawl && leaders.length > 1) {
            return { skip: leaders.some(p => p.kills === null) ?
                'Street Brawl. Kill counts unavailable. No automatic selection.' :
                'Street Brawl. Top kills tied. No automatic selection.' };
        }
        // Keep a tied leader on screen. Filtering preserves left-to-right order.
        const best = leaders.find(p => p.card === watched) || leaders[0];
        if (!best) return null;
        if (!session.request || session.request.target !== best.card) {
            log('Living teammates ' + living.length + '. InParty ' + party.length + '.');
            if (brawl && reason) {
                log('Street Brawl. Ranked by kills. Kills ' + best.kills + '.');
            } else if (reason) {
                log('Ranked by ' + reason + '. Kills ' + (best.kills === null ? 'unavailable' : best.kills) +
                    '. Souls ' + (best.souls === null ? 'unavailable' : best.souls) + '.');
            } else if (leaders.length > 1) {
                log('Scores tied or unavailable. ' +
                    (best.card === watched ? 'Keeping current target.' : 'Using leftmost tied portrait.'));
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

    function follow(card, { verified = true, automatic = false } = {}) {
        session.following = card;
        session.verified = verified;
        session.automatic = automatic;
        session.request = null;
        session.respawnDeadline = 0;
        if (!card) session.result = '';
    }

    function shortRespawn(card, now) {
        if (!card.BHasClass('Dead') || card.BHasClass('Disconnected') ||
            card.BHasClass('PermaDeath') || card.visible === false) return false;
        let seconds = null;
        try {
            // DeadLabel is the hero level. Read only this portrait's countdown.
            const inner = childWithClass(card.FindChildTraverse('HeroContents'), 'HeroInnerContent');
            const death = childWithClass(inner, 'DeathStatus');
            const container = childWithClass(death, 'RespawnContainer');
            const timer = childWithClass(container, 'RespawnTimer');
            const text = timer && timer.text;
            if (typeof text === 'string' && /^\s*\d+\s*$/.test(text)) seconds = Number(text);
        } catch (error) {
            optionalFailure('respawn timer', error);
        }
        // A missing label can briefly interrupt the countdown at revival.
        if (seconds === null) return now < session.respawnDeadline;
        if (seconds > 3) return false;
        // Allow a final HUD update after zero, but never extend a stuck timer.
        if (!session.respawnDeadline) {
            session.respawnDeadline = now + 4000;
            status('Keeping watched teammate. Respawn in ' + seconds + 's.');
        }
        return now < session.respawnDeadline;
    }

    function sinceDeath(now) {
        return ((now - session.startedAt) / 1000).toFixed(1) + 's';
    }

    function update(cards, local, partner) {
        const now = Date.now();
        if (!session) {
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
            // Only hold a camera the HUD confirmed on this teammate.
            if (session.following && session.verified && cards.includes(previous) && shortRespawn(previous, now)) {
                const changed = watchedCard(living);
                if (changed) {
                    status('Camera changed during short respawn. Following that choice.');
                    session.result = lastStatus;
                    follow(changed);
                }
                return;
            }
            const reason = cards.indexOf(previous) < 0 ? 'left the team' :
                previous.BHasClass('Disconnected') ? 'disconnected' :
                previous.BHasClass('Dead') ? 'died' : 'became unavailable';
            log('Previous target ' + reason + '.');
            follow(null);
        } else if (session.respawnDeadline) {
            session.respawnDeadline = 0;
            status('Watched teammate respawned.');
        }
        if (!living.length) {
            status('Waiting for a living teammate.');
            return follow(null);
        }

        stage = 'watched portrait';
        const watched = watchedCard(living);
        const mode = hudClass(['spec_mode']);
        if (session.entryAt === undefined && (mode || watched)) session.entryAt = now;
        const pending = session.request;
        // Give a transient GameTime failure one more poll before relying on
        // the saved lane (or scores). Still observe manual switches immediately.
        const waitForClock = partner === undefined && !session.missingClock;
        session.missingClock = partner === undefined;
        if (session.missingClock) partner = lane && lane.partner;
        // The first watched marker can be Deadlock's default camera. A
        // change between two living portraits while waiting is a choice.
        const before = pending ? pending.baseline : session.clockBaseline;
        session.clockBaseline = waitForClock && !pending && !session.following ? watched : null;
        if (watched && (!pending || watched !== pending.target)) {
            if (before && before !== watched && living.includes(before)) {
                status('Camera changed to another living teammate. Following that choice.');
                session.result = lastStatus;
                return follow(watched);
            }
            if (pending) pending.baseline = watched;
        }
        const returnFrom = session.following;
        const baseline = watched || (session.verified ? returnFrom : null);
        if (session.following) {
            if (watched && (watched !== session.following || !session.verified)) {
                status(watched === session.following ? 'HUD confirmed the target after retries stopped.' :
                    'Camera changed to another living teammate. Following that choice.');
                session.result = lastStatus;
                return follow(watched, { automatic: watched === session.following && session.automatic });
            }
            // Only leave an automatic fallback when the lane partner returns.
            if (waitForClock || !session.automatic || !partner || partner === session.following || !living.includes(partner) ||
                !available(partner, mode) || !portrait(partner)) return;
            follow(null);
        }
        if (waitForClock && (!pending || watched !== pending.target)) return;
        // Hero Sandbox can display portraits in reverse child order.
        stage = 'portrait order';
        cards.sort((a, b) => a.actualxoffset - b.actualxoffset);
        // Keep priority current while waiting for the button and before a retry.
        if (!pending || (pending.attempts < 2 && now >= pending.nextAt && watched !== pending.target)) {
            const best = choose(cards.filter(card => living.includes(card)), watched, partner, mode, now);
            if (!best) return status('Waiting for a populated teammate portrait.');
            if (best.skip) {
                // Drop even a queued retry. Observe the native camera without clicking.
                follow(watched);
                status(best.skip);
                session.result = lastStatus;
                return;
            }
            if (!pending || pending.target !== best.card) {
                session.request = { target: best.card, baseline, returnFrom,
                    attempts: pending ? pending.attempts : 0, nextAt: 0 };
                log('Chose ' + (best.lane ? 'lane partner' : best.party ? 'party member' : 'teammate') +
                    ' in portrait ' + (cards.indexOf(best.card) + 1) + '.');
            }
            if (best.wait) return status(best.wait);
        }
        stage = 'camera target';
        const request = session.request;
        const slot = cards.indexOf(request.target) + 1;
        if (watched === request.target) {
            const source = watched.BHasClass('SpectatorTarget') ? 'SpectatorTarget' : 'spectate bar';
            status((request.clicked ? 'Confirmed' : 'Already watching') + ' portrait ' + slot +
                ' via ' + source + '.');
            session.result = lastStatus;
            return follow(watched, { automatic: true });
        }
        if (now < request.nextAt) return;
        if (request.attempts >= 2) {
            const reason = watched ? 'Another portrait is selected.' : 'No watched portrait detected.';
            status('Could not confirm portrait ' + slot + '. ' + reason + ' Stopping retries.');
            return follow(watched || request.target, { verified: !!watched, automatic: !watched });
        }

        // Each portrait owns a button with the same ID. Resolve it on the
        // selected ally again on every attempt, never on the whole top bar.
        stage = 'spectate button';
        const button = request.target.FindChild('SpectatePlayerButtonPanel');
        if (!button || !button.IsValid()) return status('Missing button on portrait ' + slot + '.');
        if (!exposed(button, mode)) {
            return status('Waiting for spectator mode.');
        }
        if (!buttonReady(button)) {
            return status('Button unavailable on portrait ' + slot + '.');
        }
        request.attempts++;
        request.clicked = true;
        request.nextAt = now + 1000;
        // Dispatch before writing click diagnostics. The watched card is the
        // pre-click snapshot, even if the game switches synchronously.
        let failed;
        try {
            $.DispatchEvent('Activated', button, 'mouse');
        } catch (error) {
            failed = failure('Activation failed', error);
        }
        if (!session.clicked) {
            session.clicked = true;
            log(session.entryAt === undefined ? 'First click attempt via visible button only.' :
                'First click attempt ' + (now - session.entryAt) + 'ms after first spectator HUD signal.');
        }
        const detail = 'portrait ' + slot + ' (attempt ' + request.attempts + '/2).';
        log('Before activation / ' + sinceDeath(now) + ' / ' +
            (watched ? 'Watching portrait ' + (cards.indexOf(watched) + 1) + '.' : 'No watched portrait detected.'));
        status('Activating ' + detail);
        session.result = (failed ? 'Activation failed on ' : 'Unconfirmed ') + detail;
        if (failed) log(failed + ' on ' + detail);
    }

    function missingPanel(name) {
        bar = null;
        lane = null;
        lastResult = '';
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
            lane = null;
            lastResult = '';
            session = null;
        }

        // Older versions owned the top bar. Running both loops would make
        // them compete for the camera even though the files no longer overlap.
        if (bar.__autoSpectate) {
            session = null;
            return status('Older Auto Spectate detected. Disable the older VPK.');
        }
        // Hideout can be ready before the roster. The first F7 line may have
        // scrolled away by then, so include the version on the transition.
        stage = 'player state';
        const paused = hudClass(excluded);
        if (paused) {
            lane = null;
            lastResult = '';
            session = null;
            return status('Paused during ' + paused + '.', hideout.includes(paused) ? loaded + ' ' : '');
        }
        // A death replay only suspends this death. Preserve the original
        // start time, camera choice and any attempts already spent.
        if (hudClass(['deathReplayActive'])) return pauseDeath('Paused during deathReplayActive.', true);
        stage = 'team portraits';
        const { cards, local, waiting } = readTeam();
        if (session && session.rosterDeadline && Date.now() >= session.rosterDeadline) session = null;
        if (waiting) return pauseDeath(waiting);
        stage = 'player state';
        if (session && session.local !== local) session = null;
        if (session && session.resumeStatus) {
            lastStatus = session.resumeStatus;
            session.resumeStatus = '';
            session.rosterDeadline = 0;
        }
        if (local.BHasClass('Disconnected')) {
            lane = null;
            lastResult = '';
            session = null;
            return status('Local player disconnected.');
        }
        stage = 'lane partner';
        const partner = lanePartner(cards, local);
        if (!local.BHasClass('Dead')) {
            if (session) {
                lastResult = 'Last death / ' + sinceDeath(Date.now()) + ' / ' + (hudError || session.result || lastStatus);
                log(lastResult);
                log('Local player respawned. Stopped spectating.');
            }
            session = null;
            return status('HUD ready. Local player alive. Team portraits ' + cards.length + '.');
        }
        update(cards, local, partner);
    }

    function active() {
        return root.IsValid() && root.__autoSpectate === instance;
    }

    // The XML-only label stays amber if this script never gets to the poll.
    let lastDisplay = '';
    const startedAt = Date.now();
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
        const clock = hudError ? '' : gameClock();
        title.text = 'AUTO SPECTATE   /   ' + version.toUpperCase() + '   /   RUNNING   /   ' +
            seconds + 's' + (clock ? '   /   ' + clock : '');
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
        if (session.resumeStatus || !pending || hudError) return 0.15;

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
        if (active() && !session) log(loaded + ' Status after 8s. ' + (hudError ? 'Waiting for HUD recovery.' : lastStatus));
    });
})();
