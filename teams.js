(() => {
  const lookup = document.getElementById('teamLookup');
  const importer = document.getElementById('teamImportForm');
  const status = document.getElementById('teamLookupStatus');
  const saved = document.getElementById('savedTeams');
  const storageKey = 'robocoach.openscoutTeams';
  const directory = 'https://openscout.ing/teams';
  let teams = [];
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(stored)) teams = stored;
  } catch {}

  function teamNumber() {
    return lookup.elements.number.value.trim().toUpperCase();
  }

  function validNumber(number) {
    return /^(?=.*[0-9])[A-Z0-9]{1,20}$/.test(number);
  }

  function profileUrl(number) {
    return directory + '/V5RC/' + encodeURIComponent(number);
  }

  function render() {
    saved.replaceChildren();
    if (!teams.length) {
      saved.textContent = 'No teams saved yet.';
      return;
    }
    for (const team of teams) {
      const card = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = [team.number, team.name].filter(Boolean).join(' · ');
      const stats = document.createElement('p');
      stats.style.whiteSpace = 'pre-wrap';
      stats.style.overflowWrap = 'anywhere';
      stats.textContent = team.stats;
      const source = document.createElement('a');
      source.href = profileUrl(team.number);
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      source.textContent = 'OpenScout profile';
      card.append(title, stats, source);
      saved.append(card);
    }
  }

  lookup.addEventListener('submit', event => {
    event.preventDefault();
    const number = teamNumber();
    const name = lookup.elements.name.value.trim();
    if ((!number && !name) || (number && !validNumber(number))) {
      status.textContent = 'Enter a team name or a valid team number.';
      return;
    }
    const url = number ? profileUrl(number) : directory + '?search=' + encodeURIComponent(name);
    window.open(url, '_blank', 'noopener,noreferrer');
    document.getElementById('teamImport').open = true;
    status.textContent = 'Copy the stats from the OpenScout profile to save them here.';
  });

  importer.addEventListener('submit', event => {
    event.preventDefault();
    const number = teamNumber();
    const stats = importer.elements.stats.value.trim();
    if (!validNumber(number) || !stats) {
      status.textContent = 'Enter the team number and paste its OpenScout stats.';
      return;
    }
    const team = { number, name: lookup.elements.name.value.trim(), stats };
    const updated = [team, ...teams.filter(existing => existing.number !== number)];
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {
      status.textContent = 'Could not save the stats. Check browser storage.';
      return;
    }
    teams = updated;
    importer.reset();
    render();
    saved.firstElementChild.open = true;
    status.textContent = 'Saved OpenScout stats for ' + number + ' in this browser.';
  });

  render();
})();
