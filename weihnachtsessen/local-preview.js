// Read-only API adapter for a local backup. Activate with ?preview=<backup-file.json>.
(() => {
  const filename = new URLSearchParams(location.search).get('preview');
  if (!filename) return;

  document.documentElement.classList.add('local-preview');

  const fail = (status, message) => {
    const error = new Error(message);
    error.status = status;
    throw error;
  };
  const parse = (value, fallback = null) => {
    if (typeof value !== 'string') return value ?? fallback;
    try { return JSON.parse(value); } catch { return fallback; }
  };

  const ready = (async () => {
    if (location.protocol === 'file:') throw new Error('Bitte über einen lokalen HTTP-Server öffnen, nicht direkt als file://-Datei.');
    if (!/^[\w.-]+\.json$/i.test(filename)) throw new Error('Der Dateiname der Sicherung ist ungültig.');
    const [backupResponse, mainsResponse, dessertsResponse] = await Promise.all([
      fetch(filename),
      fetch('data/mains.json'),
      fetch('data/desserts.json'),
    ]);
    if (!backupResponse.ok) throw new Error(`Sicherung nicht gefunden (${backupResponse.status}). Lege sie neben die index.html.`);
    if (!mainsResponse.ok || !dessertsResponse.ok) throw new Error('Die lokalen Rezeptdaten konnten nicht geladen werden.');

    const [backup, mains, desserts] = await Promise.all([
      backupResponse.json(),
      mainsResponse.json(),
      dessertsResponse.json(),
    ]);
    if (!Array.isArray(backup.participants) || !Array.isArray(backup.settings)) {
      throw new Error('Die Datei ist keine gültige Weihnachtsessen-Sicherung.');
    }

    const participants = backup.participants;
    const participantsById = new Map(participants.map((p) => [p.id, p]));
    const settingsRows = Object.fromEntries(backup.settings.map((row) => [row.key, row.value]));
    const settings = {
      phase: settingsRows.phase || 'voting',
      title: settingsRows.title || 'Weihnachtsessen',
      persons: Number(settingsRows.persons) || 6,
      days: parse(settingsRows.days, ['24. Dez', '25. Dez', '26. Dez', '27. Dez', '28. Dez', '29. Dez', '30. Dez', '31. Dez', '1. Jan']),
      day_dates: parse(settingsRows.day_dates),
      deadline: settingsRows.deadline || '',
      final_menu: parse(settingsRows.final_menu),
    };
    const customDishes = (backup.custom_dishes || []).map((dish) => ({
      ...dish,
      colors: parse(dish.colors, ['#b4452f', '#e0a458']),
      ingredients: parse(dish.ingredients, []),
      steps: parse(dish.steps, []),
      vegetarian: !!dish.vegetarian,
      is_custom: true,
      added_by: participantsById.get(dish.added_by)?.name || null,
    }));
    const dishes = [...mains, ...desserts, ...customDishes].map((dish) => ({
      ...dish,
      is_custom: !!dish.is_custom,
      added_by: dish.added_by || null,
    }));

    return {
      participants,
      participantsById,
      settings,
      dishes,
      votes: backup.votes || [],
      comments: backup.comments || [],
      archive: (backup.archive || []).map((row) => ({ ...row, data: parse(row.data) })),
      proposals: backup.proposals || [],
      proposalLikes: backup.proposal_likes || [],
      proposalComments: backup.proposal_comments || [],
    };
  })();

  function userFrom(headers, data) {
    let name = headers?.['X-Name'] || headers?.['x-name'] || '';
    try { name = decodeURIComponent(name); } catch {}
    const user = data.participants.find((p) => p.name.toLowerCase() === name.trim().toLowerCase());
    if (!user) fail(401, 'Bitte einen Namen aus der Sicherungsdatei eingeben.');
    return user;
  }

  function normalizedSettings(settings) {
    return {
      ...settings,
      final_menu: settings.phase === 'closed' ? settings.final_menu : null,
    };
  }

  async function api(path, { method = 'GET', body, headers } = {}) {
    const data = await ready;
    const url = new URL(path, location.href);
    const endpoint = url.pathname.replace(/\/+$/, '');

    if (endpoint === '/api/ping' && method === 'GET') return { ok: true };
    if (endpoint === '/api/login' && method === 'POST') {
      const name = String(body?.name || '').trim();
      if (name.length < 2) fail(400, 'Name bitte mit mindestens 2 Zeichen');
      const user = data.participants.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (!user) fail(401, 'Dieser Name ist nicht in der Sicherungsdatei enthalten.');
      return { id: user.id, name: user.name, submitted: !!user.submitted, existed: true, admin: false };
    }
    if (endpoint === '/api/admin/check' && method === 'GET') return { admin: false };
    if (method !== 'GET') fail(405, 'Lokale Vorschau: Änderungen sind deaktiviert und wurden nicht gespeichert.');

    const user = userFrom(headers, data);
    if (endpoint === '/api/state') {
      const myVotes = new Map(data.votes.filter((vote) => vote.participant_id === user.id).map((vote) => [vote.dish_id, vote]));
      const commentCounts = new Map();
      for (const comment of data.comments) commentCounts.set(comment.dish_id, (commentCounts.get(comment.dish_id) || 0) + 1);
      return {
        me: { id: user.id, name: user.name, submitted: !!user.submitted, admin: false },
        settings: normalizedSettings(data.settings),
        dishes: data.dishes.map((dish) => {
          const vote = myVotes.get(dish.id);
          return {
            ...dish,
            my_score: vote?.score ?? null,
            my_day: vote?.day ?? null,
            comment_count: commentCounts.get(dish.id) || 0,
            locked: !!user.submitted && (!!vote || (dish.created_at && dish.created_at < user.submitted_at)),
          };
        }),
        progress: {
          submitted: data.participants.filter((participant) => !!participant.submitted).length,
          participants: data.participants.length,
        },
      };
    }
    if (endpoint === '/api/people') {
      return { people: data.participants.map((participant) => ({ name: participant.name, submitted: !!participant.submitted })) };
    }
    if (endpoint === '/api/overview') {
      if (data.settings.phase !== 'closed' && !user.submitted) fail(403, 'Die Übersicht wird erst nach deiner Abgabe freigeschaltet.');
      const stats = data.dishes.map((dish) => {
        const dishVotes = data.votes.filter((vote) => vote.dish_id === dish.id);
        const total = dishVotes.reduce((sum, vote) => sum + Number(vote.score || 0), 0);
        const days = {};
        for (const vote of dishVotes) if (vote.day) days[vote.day] = (days[vote.day] || 0) + 1;
        return {
          id: dish.id,
          n: dishVotes.length,
          total,
          loves: dishVotes.filter((vote) => Number(vote.score) === 3).length,
          vetos: dishVotes.filter((vote) => Number(vote.score) === -2).length,
          pos: dishVotes.filter((vote) => Number(vote.score) > 0).length,
          neg: dishVotes.filter((vote) => Number(vote.score) < 0).length,
          avg: dishVotes.length ? total / dishVotes.length : 0,
          days,
        };
      });
      return {
        stats,
        people: data.participants.map((participant) => ({ name: participant.name, submitted: !!participant.submitted })),
        votes: data.votes.flatMap((vote) => {
          const participant = data.participantsById.get(vote.participant_id);
          return participant ? [{ name: participant.name, dish_id: vote.dish_id, score: vote.score, day: vote.day }] : [];
        }),
      };
    }
    if (endpoint === '/api/comments') {
      const dishId = url.searchParams.get('dish_id');
      return {
        comments: data.comments.filter((comment) => comment.dish_id === dishId).map((comment) => ({
          id: comment.id,
          text: comment.text,
          created_at: comment.created_at,
          edited_at: comment.edited_at,
          name: data.participantsById.get(comment.participant_id)?.name || '',
        })),
      };
    }
    if (endpoint === '/api/archive') return { archive: data.archive };
    if (endpoint === '/api/proposals') {
      const locked = data.settings.phase === 'closed' && !!data.settings.final_menu;
      return {
        locked,
        proposals: data.proposals.map((proposal) => {
          const likedBy = data.proposalLikes
            .filter((like) => like.proposal_id === proposal.id)
            .map((like) => data.participantsById.get(like.participant_id)?.name)
            .filter(Boolean);
          return {
            id: proposal.id,
            title: proposal.title,
            note: proposal.note,
            author: data.participantsById.get(proposal.author_id)?.name || '(gelöscht)',
            mine: proposal.author_id === user.id,
            created_at: proposal.created_at,
            updated_at: proposal.updated_at,
            menu: parse(proposal.menu),
            liked_by: likedBy,
            liked: likedBy.includes(user.name),
            comment_count: data.proposalComments.filter((comment) => comment.proposal_id === proposal.id).length,
          };
        }),
      };
    }
    if (endpoint === '/api/proposal-comments') {
      const proposalId = Number(url.searchParams.get('proposal_id'));
      return {
        comments: data.proposalComments.filter((comment) => comment.proposal_id === proposalId).map((comment) => ({
          id: comment.id,
          text: comment.text,
          created_at: comment.created_at,
          edited_at: comment.edited_at,
          name: data.participantsById.get(comment.participant_id)?.name || '',
        })),
      };
    }
    fail(404, 'Dieser Endpunkt ist in der lokalen Vorschau nicht verfügbar.');
  }

  window.LocalPreview = { active: true, ready, api };
})();
