(() => {
  const form = document.getElementById('compForm');
  const source = document.getElementById('compSource');
  const status = document.getElementById('compStatus');
  const rows = document.getElementById('compRows');
  const {event: eventField, teams, division, results} = form.elements;
  const schedules = new Map();
  const eventKey = () => eventField.value.trim().toUpperCase();
  const teamIds = text => [...new Set(text.toUpperCase().match(/\b[0-9]+[A-Z]+\b/g) || [])];

  function parseTable(lines) {
    let columns;
    const matches = [];
    for (const cells of lines) {
      const headers = cells.map(cell => cell.trim().toLowerCase());
      const match = headers.findIndex(cell => /^match\b/.test(cell));
      const red = headers.findIndex(cell => /^red alliance\b/.test(cell));
      const blue = headers.findIndex(cell => /^blue alliance\b/.test(cell));
      if (match >= 0 && red >= 0 && blue >= 0) {
        columns = {match, red, blue, score: headers.indexOf('score')};
        continue;
      }
      if (!columns) continue;
      const name = cells[columns.match]?.trim();
      const redTeams = teamIds(cells[columns.red] || '');
      const blueTeams = teamIds(cells[columns.blue] || '');
      if (!name || !redTeams.length || !blueTeams.length) continue;
      matches.push({
        name, redTeams, blueTeams,
        score: cells[columns.score]?.trim().replace(/\s+/g, ' ') || '—',
      });
    }
    return matches;
  }

  function qualificationNumber(match) {
    return Number(match.name.match(/^(?:Q|Qual(?:ification)?\s+)\s*(\d+)\b/i)?.[1] || 0);
  }

  function recordQualification(match, records) {
    if (!qualificationNumber(match) || match.name.includes('*')) return;
    const scores = match.score.match(/^(\d+)\s*(?:[-:–]\s*|\s+)(\d+)$/);
    if (!scores) return;
    const red = Number(scores[1]);
    const blue = Number(scores[2]);
    for (const [alliance, margin] of [[match.redTeams, red - blue], [match.blueTeams, blue - red]]) {
      for (const team of alliance) {
        const record = records.get(team) || {wins: 0, losses: 0, ties: 0};
        if (margin > 0) record.wins++;
        else if (margin < 0) record.losses++;
        else record.ties++;
        records.set(team, record);
      }
    }
  }

  function describeRecord(team, records) {
    const {wins, losses, ties} = records.get(team) || {wins: 0, losses: 0, ties: 0};
    return team + ' · ' + wins + '–' + losses + '–' + ties
      + ' W–L–T · ' + (2 * wins + ties) + ' result WP · AWP —';
  }

  function render() {
    rows.replaceChildren();
    const selected = new Set(teamIds(teams.value));
    const schedule = schedules.get(eventKey());
    if (selected.size < 2 || !schedule) {
      status.textContent = 'Enter at least two team numbers and import the event’s results.';
      return;
    }

    let total = 0;
    for (const [group, matches] of schedule) {
      const records = new Map();
      const ordered = [...matches.values()].sort((a, b) =>
        (qualificationNumber(a) || Infinity) - (qualificationNumber(b) || Infinity));
      for (const match of ordered) {
        const red = match.redTeams.filter(team => selected.has(team));
        const blue = match.blueTeams.filter(team => selected.has(team));
        const selectedTeams = [...new Set([...red, ...blue])];
        const before = selectedTeams.map(team => describeRecord(team, records));
        recordQualification(match, records);
        if (selectedTeams.length < 2) continue;
        const relationship = red.length && blue.length
          ? (red.length > 1 || blue.length > 1 ? 'Allies and opponents' : 'Opponents')
          : 'Allies';
        const row = rows.insertRow();
        for (const text of [
          group || '—', match.name, match.redTeams.join(', '), match.score,
          match.blueTeams.join(', '), relationship + ' · ' + [...red, ...blue].join(', '),
        ]) row.insertCell().textContent = text;
        const stats = row.insertCell();
        for (const line of before) {
          const item = document.createElement('div');
          item.textContent = line;
          stats.append(item);
        }
        total++;
      }
    }
    const imported = [...schedule.values()].reduce((sum, matches) => sum + matches.size, 0);
    status.textContent = total + ' shared matches out of ' + imported + ' imported matches. Records use imported qualification scores. Official WP, AWP, and team-level DQs are unavailable in this import.';
  }

  eventField.addEventListener('input', () => {
    const code = eventKey().match(/\b(?:VE|RE)-[A-Z0-9]+-\d{2}-\d+\b/)?.[0];
    source.href = 'https://openscout.ing/events' + (code ? '/' + code : '');
    render();
  });
  teams.addEventListener('input', render);

  let clipboardTable;
  results.addEventListener('input', () => { clipboardTable = undefined; });
  results.addEventListener('paste', event => {
    const html = event.clipboardData?.getData('text/html');
    if (!html) return;
    const template = document.createElement('template');
    template.innerHTML = html;
    const lines = [...template.content.querySelectorAll('tr')].map(row =>
      [...row.cells].map(cell => {
        if (cell.querySelector('th')) return cell.textContent;
        const links = [...cell.querySelectorAll('a')];
        const numbers = links.flatMap(link => teamIds(link.textContent));
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        const parts = [];
        while (walker.nextNode()) parts.push(walker.currentNode.nodeValue);
        return numbers.length ? numbers.join(' ') : parts.join(' ');
      })
    );
    if (!parseTable(lines).length) return;
    event.preventDefault();
    clipboardTable = lines;
    results.value = lines.map(line => line.join('\t')).join('\n');
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    const key = eventKey();
    if (!key || teamIds(teams.value).length < 2) {
      status.textContent = 'Enter a competition and at least two distinct team numbers.';
      return;
    }
    const lines = clipboardTable || results.value.split(/\r?\n/).map(line => line.split('\t'));
    const matches = parseTable(lines);
    if (!matches.length) {
      status.textContent = 'Copy the results table including its Match, Red Alliance, and Blue Alliance headers.';
      return;
    }
    const schedule = schedules.get(key) || new Map();
    const group = division.value.trim();
    const groupMatches = schedule.get(group) || new Map();
    for (const match of matches) groupMatches.set(match.name, match);
    schedule.set(group, groupMatches);
    schedules.set(key, schedule);
    results.value = '';
    clipboardTable = undefined;
    render();
  });

  render();
})();
